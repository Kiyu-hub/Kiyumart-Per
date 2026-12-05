-- Records whether Paystack pays each order's seller through the split (see shared/schema.ts orders.paystackSplit)
ALTER TABLE "orders" ADD COLUMN IF NOT EXISTS "paystack_split" jsonb;
