export const PLATFORM_CURRENCY = 'MVR' as const;

export function getOrderAmountMvr(order: {
  totalAmountMvr?: number;
  totalAmountUsd?: number;
}): number {
  return Number(order.totalAmountMvr ?? order.totalAmountUsd ?? 0) || 0;
}

export function normalizeOrderCurrency<
  T extends { totalAmountMvr?: number; totalAmountUsd?: number; currency?: string },
>(order: T): T & { totalAmountMvr: number; currency: 'MVR' } {
  return {
    ...order,
    totalAmountMvr: Number(getOrderAmountMvr(order).toFixed(2)),
    currency: PLATFORM_CURRENCY,
  };
}

export function formatMvr(
  amount: number | string | null | undefined,
  decimals = 2
): string {
  const numeric = Number(amount) || 0;
  const formatted = Math.abs(numeric).toLocaleString('en-US', {
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
  });
  return numeric < 0 ? `-MVR ${formatted}` : `MVR ${formatted}`;
}
