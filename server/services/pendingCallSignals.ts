import { sql } from "drizzle-orm";
import { db } from "../../db";
import { CALL_RING_TIMEOUT_MS } from "@shared/callTiming";

export const PENDING_CALL_MS = CALL_RING_TIMEOUT_MS;

export interface PendingCallSignal {
  callerId: string;
  offer: Record<string, unknown>;
  at: number;
  candidates: unknown[];
}

let tableReady: Promise<void> | null = null;

async function ensureTable() {
  if (!tableReady) {
    tableReady = db.execute(sql`
      CREATE TABLE IF NOT EXISTS pending_call_signals (
        target_user_id VARCHAR PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
        caller_id VARCHAR NOT NULL REFERENCES users(id) ON DELETE CASCADE,
        offer JSONB NOT NULL,
        candidates JSONB NOT NULL DEFAULT '[]'::jsonb,
        created_at TIMESTAMP NOT NULL DEFAULT NOW()
      )
    `).then(() => undefined).catch((error: unknown) => {
      tableReady = null;
      throw error;
    });
  }
  await tableReady;
}

export async function savePendingCallSignal(targetUserId: string, signal: PendingCallSignal) {
  await ensureTable();
  await db.execute(sql`
    INSERT INTO pending_call_signals (target_user_id, caller_id, offer, candidates, created_at)
    VALUES (${targetUserId}, ${signal.callerId}, ${JSON.stringify(signal.offer)}::jsonb,
      ${JSON.stringify(signal.candidates)}::jsonb, NOW())
    ON CONFLICT (target_user_id) DO UPDATE SET
      caller_id = EXCLUDED.caller_id,
      offer = EXCLUDED.offer,
      candidates = EXCLUDED.candidates,
      created_at = NOW()
  `);
}

export async function getPendingCallSignal(targetUserId: string): Promise<PendingCallSignal | null> {
  await ensureTable();
  const result: any = await db.execute(sql`
    SELECT caller_id AS "callerId", offer, candidates, created_at AS "createdAt"
    FROM pending_call_signals
    WHERE target_user_id = ${targetUserId}
      AND created_at >= NOW() - ${CALL_RING_TIMEOUT_MS} * INTERVAL '1 millisecond'
    LIMIT 1
  `);
  const row = (result?.rows ?? result)?.[0];
  if (!row) {
    await db.execute(sql`
      DELETE FROM pending_call_signals
      WHERE target_user_id = ${targetUserId}
        AND created_at < NOW() - ${CALL_RING_TIMEOUT_MS} * INTERVAL '1 millisecond'
    `);
    return null;
  }
  return {
    callerId: String(row.callerId),
    offer: typeof row.offer === "string" ? JSON.parse(row.offer) : row.offer,
    candidates: typeof row.candidates === "string" ? JSON.parse(row.candidates) : row.candidates,
    at: new Date(row.createdAt).getTime(),
  };
}

export async function appendPendingCallCandidate(targetUserId: string, callerId: string, candidate: unknown) {
  await ensureTable();
  await db.execute(sql`
    UPDATE pending_call_signals
    SET candidates = CASE
      WHEN jsonb_array_length(candidates) < 60
        THEN candidates || jsonb_build_array(${JSON.stringify(candidate)}::jsonb)
      ELSE candidates
    END
    WHERE target_user_id = ${targetUserId} AND caller_id = ${callerId}
      AND created_at >= NOW() - ${CALL_RING_TIMEOUT_MS} * INTERVAL '1 millisecond'
  `);
}

export async function deletePendingCallSignal(targetUserId: string, callerId?: string) {
  await ensureTable();
  if (callerId) {
    await db.execute(sql`
      DELETE FROM pending_call_signals
      WHERE target_user_id = ${targetUserId} AND caller_id = ${callerId}
    `);
    return;
  }
  await db.execute(sql`DELETE FROM pending_call_signals WHERE target_user_id = ${targetUserId}`);
}
