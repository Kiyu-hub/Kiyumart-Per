import { storage } from '../storage';
import {
  calculateSellerPayoutTransferAmounts,
  normalizeSellerPayoutType,
} from '@shared/payoutTransfer';
import { resolvePaystackSecret } from "../paystackKeys";
import {
  isValidGhanaMobileMoneyNumber,
  normalizeGhanaMobileMoneyNumber,
  normalizeGhanaMobileMoneyProvider,
  paystackService,
  resolveGhanaMobileMoneyBankCode,
} from '../paystack';
import { notifySellerSettlementSuccess } from '../payments';

const POLL_INTERVAL = parseInt(process.env.PAYOUT_WORKER_INTERVAL_MS || '15000', 10); // 15s

let running = false;
let batchRunning = false;
let intervalHandle: NodeJS.Timeout | null = null;

export async function runPayoutWorker(io?: any) {
  if (running) return;
  running = true;
  console.log('[PAYOUT-WORKER] Starting payout worker, interval', POLL_INTERVAL);

  async function processBatch() {
    if (batchRunning) {
      console.warn('[PAYOUT-WORKER] Previous batch is still running; skipping overlap tick');
      return;
    }

    batchRunning = true;
    try {
      // Advance pending payouts to processing/completed for sellers who have since verified their setup
      const pendingPayouts = await storage.getPayoutsByStatus('pending');
      for (const pendingPayout of pendingPayouts || []) {
        try {
          // Normalize commissionIds — DB may return a plain UUID string if the column
          // was stored before the text[] type migration was applied.
          let commissionIds: string[];
          if (Array.isArray(pendingPayout.commissionIds)) {
            commissionIds = pendingPayout.commissionIds.filter(Boolean);
          } else if (typeof pendingPayout.commissionIds === 'string' && pendingPayout.commissionIds) {
            const raw = String(pendingPayout.commissionIds).replace(/[{}"]/g, '').trim();
            commissionIds = raw ? raw.split(',').map(s => s.trim()).filter(Boolean) : [];
          } else {
            commissionIds = [];
          }
          for (const commissionId of commissionIds) {
            await storage.ensureAutomaticSellerPayoutForCommission(commissionId);
          }
        } catch (advanceErr: any) {
          console.warn('[PAYOUT-WORKER] Could not advance pending payout', pendingPayout.id, advanceErr?.message || advanceErr);
        }
      }

      const payouts = await storage.getPayoutsByStatus('processing');
      if (!payouts || payouts.length === 0) return;

      for (const payout of payouts) {
        try {
          const payoutBankDetails = ((payout as any).bankDetails || {}) as Record<string, any>;
          const settlementMode = String(payoutBankDetails.settlementMode || '').toLowerCase().trim();

          if (settlementMode === 'split') {
            const completedPayout = await storage.updatePayoutStatus(payout.id, 'completed', 'system');
            if (completedPayout) {
              const splitStore = await storage.getStoreByPrimarySeller(payout.sellerId);
              const destinationLabel = splitStore?.payoutDetails?.accountNumber
                ? `bank account ${splitStore.payoutDetails.accountNumber}`
                : 'configured payout account';
              await notifySellerSettlementSuccess(storage, io, {
                sellerId: payout.sellerId,
                payoutId: payout.id,
                sellerAmount: String(payoutBankDetails.amountSent || payout.amount),
                sellerShare: String(payoutBankDetails.sellerShare || payout.amount),
                transferFee: String(payoutBankDetails.transferFee || payoutBankDetails.transferFeeDeducted || "0.00"),
                orderId: 'seller-payout',
                destinationLabel,
              });
            }
            continue;
          }

          // Last check before any money moves: if Paystack's split already paid
          // this seller for the order (recorded on the order at checkout), the
          // guard marks the payout completed and no transfer is sent.
          if (!String(payoutBankDetails.transferReference || '').trim()) {
            let paidBySplitNow = false;
            const ids = Array.isArray((payout as any).commissionIds)
              ? ((payout as any).commissionIds as string[]).filter(Boolean)
              : String((payout as any).commissionIds || '').replace(/[{}"]/g, '').split(',').map((v) => v.trim()).filter(Boolean);
            for (const commissionId of ids) {
              const checked = await storage.ensureAutomaticSellerPayoutForCommission(commissionId);
              if (checked && checked.id === payout.id && checked.status === 'completed') paidBySplitNow = true;
            }
            if (paidBySplitNow) {
              console.log(`[PAYOUT-WORKER] Payout ${payout.id} was already paid by the Paystack split; no transfer sent`);
              continue;
            }
          }

          // Sellers are paid by Paystack's free settlement (the split), not by
          // transfer (owner decision, 5 Dec 2026). A share that missed the split
          // (e.g. Paystack refused it) is held for the owner to pay by hand; no
          // automatic transfer is sent unless AUTO_TRANSFER_PAYOUTS=true.
          if (
            String(process.env.AUTO_TRANSFER_PAYOUTS || '').toLowerCase() !== 'true' &&
            !String(payoutBankDetails.transferReference || '').trim()
          ) {
            if (payoutBankDetails.heldForOwner !== true) {
              await storage.updateSellerPayoutDetails(payout.id, {
                heldForOwner: true,
                heldReason: 'Not paid by the Paystack split. Pay this seller by hand from Paystack, then mark it paid.',
              });
              console.warn(`[PAYOUT-WORKER] Payout ${payout.id} missed the split; held for the owner (no automatic transfer)`);
            }
            continue;
          }

          // Fetch store for payout details
          const store = await storage.getStoreByPrimarySeller(payout.sellerId);
          if (!store) {
            await storage.updatePayoutStatus(payout.id, 'failed', 'system');
            continue;
          }

          const secret = resolvePaystackSecret(await storage.getPlatformSettings());
          if (!secret) {
            console.warn('[PAYOUT-WORKER] PAYSTACK secret missing; cannot process payouts');
            continue;
          }

          const transferReference = String(payoutBankDetails.transferReference || payout.reference || '').trim();
          if (transferReference) {
            try {
              const verification = await paystackService.verifyTransfer(transferReference, secret);
              const verifiedStatus = String(verification?.data?.status || '').toLowerCase().trim();

              if (verifiedStatus) {
                await storage.updateSellerPayoutDetails(payout.id, {
                  transferReference,
                  transferCode: verification?.data?.transfer_code || payoutBankDetails.transferCode,
                  transferStatus: verifiedStatus,
                  recipientCode: verification?.data?.recipient || payoutBankDetails.recipientCode,
                });

                if (['success', 'successful', 'completed'].includes(verifiedStatus)) {
                  await storage.updatePayoutStatus(payout.id, 'completed', 'system');

                  const destinationLabel = store.payoutType === 'mobile_money'
                    ? `mobile money ${store.payoutDetails?.mobileNumber || ''}`.trim()
                    : store.payoutDetails?.accountNumber
                      ? `bank account ${store.payoutDetails.accountNumber}`
                      : 'configured payout account';
                  await notifySellerSettlementSuccess(storage, io, {
                    sellerId: payout.sellerId,
                    payoutId: payout.id,
                    sellerAmount: String(payout.amount),
                    orderId: 'seller-payout',
                    destinationLabel,
                  });
                  continue;
                }

                if (['failed', 'reversed', 'abandoned', 'rejected', 'cancelled'].includes(verifiedStatus)) {
                  await storage.updatePayoutStatus(payout.id, 'failed', 'system');
                  continue;
                }

                // The transfer already exists and is still processing. Do not initiate another one.
                continue;
              }
            } catch (verifyErr: any) {
              if (verifyErr?.code !== 'TRANSFER_NOT_FOUND') {
                throw verifyErr;
              }
            }
          }

          // Build recipient
          let recipientCode: string | undefined;
          if (store.payoutType === 'bank_account') {
            const recipientRes = await paystackService.createTransferRecipient({
              type: 'nuban',
              name: store.payoutDetails?.accountName || store.name,
              account_number: store.payoutDetails?.accountNumber,
              bank_code: store.payoutDetails?.bankCode,
              currency: 'GHS',
            }, secret);
            recipientCode = recipientRes.data?.recipient_code || recipientRes.data?.transfer_recipient_code || recipientRes.data?.recipient?.recipient_code;
          } else if (store.payoutType === 'mobile_money') {
            const normalizedProvider = normalizeGhanaMobileMoneyProvider(store.payoutDetails?.provider);
            const normalizedMobileNumber = normalizeGhanaMobileMoneyNumber(store.payoutDetails?.mobileNumber);
            const bankCode = resolveGhanaMobileMoneyBankCode(normalizedProvider);

            if (!normalizedProvider || !normalizedMobileNumber || !bankCode || !isValidGhanaMobileMoneyNumber(normalizedMobileNumber, normalizedProvider)) {
              console.warn('[PAYOUT-WORKER] Invalid mobile money setup for payout', payout.id, {
                sellerId: payout.sellerId,
                provider: store.payoutDetails?.provider,
                mobileNumber: store.payoutDetails?.mobileNumber,
              });
              await storage.updatePayoutStatus(payout.id, 'pending', 'system');
              await storage.updateSellerPayoutDetails(payout.id, {
                needsAudit: true,
                setupRequired: true,
                auditReason: 'Payout setup is incomplete or the saved mobile money number does not match the selected provider',
                provider: normalizedProvider,
                mobileNumber: normalizedMobileNumber,
              } as any);
              try {
                await storage.createNotification({
                  userId: payout.sellerId,
                  type: 'payout',
                  title: 'Set up your payment details',
                  message: `We couldn't send you ${payout.amount} because your Mobile Money details are missing or wrong. Update them on Payment Setup.`,
                  metadata: {
                    link: '/seller/payment-setup',
                    payoutId: payout.id,
                    sellerId: payout.sellerId,
                    setupRequired: true,
                    reason: 'invalid_mobile_money_setup',
                  },
                } as any);
              } catch (notifyError: any) {
                console.error('[PAYOUT-WORKER] Could not notify seller about invalid payout setup', payout.id, notifyError?.message || notifyError);
              }
              continue;
            }

            const recipientRes = await paystackService.createTransferRecipient({
              type: 'mobile_money',
              name: store.payoutDetails?.fullName || store.name,
              account_number: normalizedMobileNumber,
              bank_code: bankCode,
              currency: 'GHS',
            }, secret);
            recipientCode = recipientRes.data?.recipient_code || recipientRes.data?.transfer_recipient_code || recipientRes.data?.recipient?.recipient_code;
          }

          if (!recipientCode) {
            console.warn('[PAYOUT-WORKER] Could not determine recipient code for payout', payout.id);
            await storage.updatePayoutStatus(payout.id, 'failed', 'system');
            continue;
          }

          const payoutType = normalizeSellerPayoutType(store.payoutType);
          if (!payoutType) {
            console.warn(`[PAYOUT-WORKER] Payout ${payout.id} has an unsupported payout type; holding it`);
            continue;
          }
          let transferAmounts: ReturnType<typeof calculateSellerPayoutTransferAmounts>;
          try {
            transferAmounts = calculateSellerPayoutTransferAmounts(
              payout.amount,
              payoutType,
              payoutBankDetails.transferFee,
            );
          } catch (error: any) {
            console.warn(`[PAYOUT-WORKER] Payout ${payout.id} cannot cover the transfer fee:`, error?.message || error);
            continue;
          }
          const transferRes = await paystackService.initiateTransfer({
            amountKobo: transferAmounts.amountKobo,
            recipient: recipientCode,
            reason: payout.notes || 'Seller payout',
            reference: transferReference || payout.reference || undefined,
          }, secret);
          const transferStatus = String(transferRes?.data?.status || '').toLowerCase().trim();

          await storage.updateSellerPayoutDetails(payout.id, {
            transferReference: transferReference || payout.reference,
            sellerShare: transferAmounts.shareGhs,
            transferFee: transferAmounts.feeGhs,
            transferFeeDeducted: transferAmounts.feeGhs,
            amountSent: transferAmounts.amountSentGhs,
            transferCode: transferRes?.data?.transfer_code,
            transferStatus: transferStatus || 'requested',
            recipientCode,
          });

          if (['success', 'successful', 'completed'].includes(transferStatus)) {
            await storage.updatePayoutStatus(payout.id, 'completed', 'system');

            const destinationLabel = store.payoutType === 'mobile_money'
              ? `mobile money ${store.payoutDetails?.mobileNumber || ''}`.trim()
              : store.payoutDetails?.accountNumber
                ? `bank account ${store.payoutDetails.accountNumber}`
                : 'configured payout account';
            await notifySellerSettlementSuccess(storage, io, {
              sellerId: payout.sellerId,
              payoutId: payout.id,
              sellerAmount: transferAmounts.amountSentGhs,
              sellerShare: transferAmounts.shareGhs,
              transferFee: transferAmounts.feeGhs,
              orderId: 'seller-payout',
              destinationLabel,
            });
          } else if (['failed', 'reversed', 'abandoned', 'rejected', 'cancelled'].includes(transferStatus)) {
            await storage.updatePayoutStatus(payout.id, 'failed', 'system');
          }
        } catch (err: any) {
          console.error('[PAYOUT-WORKER] Error processing payout', payout.id, err?.message || err);
          try { await storage.updatePayoutStatus(payout.id, 'failed', 'system'); } catch {}
        }
      }
    } catch (e: any) {
      console.error('[PAYOUT-WORKER] Batch error', e?.message || e);
    } finally {
      batchRunning = false;
    }
  }

  // Polling loop
  if (intervalHandle) return;

  intervalHandle = setInterval(async () => {
    await processBatch();
  }, POLL_INTERVAL);
}
