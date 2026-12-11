export const freePrizeCap = 50;
export const freeHandBasis = 20;
export const flatFreeHand = 'flat-50';

export function blackjackPayout(bet, multiplier, free, promotion) {
  if (free && multiplier <= 1) return 0;
  if (free && promotion === flatFreeHand) return freePrizeCap;
  const payout = Math.floor(bet * multiplier);
  return free ? Math.min(payout, freePrizeCap) : payout;
}
