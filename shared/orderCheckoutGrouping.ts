export interface CheckoutOrderGroup<T> {
  key: string;
  checkoutSessionId: string | null;
  orders: T[];
}

export function groupOrdersByCheckoutSession<T extends { id: string; checkoutSessionId?: string | null }>(
  orders: readonly T[],
): CheckoutOrderGroup<T>[] {
  const groups = new Map<string, CheckoutOrderGroup<T>>();
  const seenOrderIds = new Set<string>();

  for (const order of orders) {
    if (seenOrderIds.has(order.id)) continue;
    seenOrderIds.add(order.id);

    const checkoutSessionId = String(order.checkoutSessionId || "").trim() || null;
    const key = checkoutSessionId ? `checkout:${checkoutSessionId}` : `order:${order.id}`;
    let group = groups.get(key);
    if (!group) {
      group = { key, checkoutSessionId, orders: [] };
      groups.set(key, group);
    }
    group.orders.push(order);
  }

  return Array.from(groups.values());
}
