export const freePrizeCap = 50;
export const freeHandBasis = 20;

export function blackjackPayout(bet, multiplier, free) {
  if (free && multiplier <= 1) return 0;
  const payout = Math.floor(bet * multiplier);
  return free ? Math.min(payout, freePrizeCap) : payout;
}
