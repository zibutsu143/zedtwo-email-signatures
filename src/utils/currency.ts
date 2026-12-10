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

/** Formats a single or ranged licensed seat allocation cleanly (avoids "1–1 seats"). */
export function formatSeatRange(
  minSeats: number | null | undefined,
  maxSeats: number | null | undefined,
  includeUnit = true
): string {
  const min = Math.max(1, Number(minSeats) || 1);
  const max = Math.max(min, Number(maxSeats) || min);
  const range = min === max ? min.toLocaleString('en-US') : `${min.toLocaleString('en-US')}–${max.toLocaleString('en-US')}`;
  if (!includeUnit) return range;
  return `${range} ${max === 1 ? 'seat' : 'seats'}`;
}
