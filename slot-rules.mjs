export const topPrize = 50;
export const symbols = ['💎', '🌙', '👑', '🔔', '🪙', '🍒', '🍋', '🍇'];
const [gem, moon] = symbols;
const fruit = symbols.slice(5);

export const reelsOf = code => [...code].map(character => symbols[parseInt(character, 16) >> 1]);

// What one spin pays, as a multiple of the bet.
export function scoreReels(reels) {
  const different = new Set(reels).size;
  if (different === 1) {
    return reels[0] === gem ? {times: topPrize, name: 'JACKPOT! Three diamonds pay'} : reels[0] === moon ? {times: 25, name: 'Three moons pay'}
      : {times: 10, name: 'Three of a kind pays'};
  }
  if (different === 2) {
    return reels.filter(symbol => symbol === moon).length === 2 ? {times: 0, free: true} : {times: 2, name: 'A pair pays'};
  }
  return reels.every(symbol => fruit.includes(symbol)) ? {times: 5, name: 'Mixed fruit pays'} : {times: 0};
}

// Plays a bet. Spin 1 is the last three characters of the hash, spin 2 the three before, and so on. A free spin comes
// straight after the spin that won it.
export function playSpins(hash, spins, bet) {
  const text = String(hash).replace(/^0x/, '').toLowerCase();
  if (!/^[0-9a-f]{64}$/.test(text)) throw new Error('Not a block hash');
  const rows = [];
  let paid = spins;
  let free = 0;
  for (let end = text.length; (free || paid) && end >= 3; end -= 3) {
    const code = text.slice(end - 3, end);
    if (free) free--; else paid--;
    const reels = reelsOf(code);
    const score = scoreReels(reels);
    if (score.free) free++;
    rows.push({code, reels, ...score});
  }
  return {rows, won: rows.reduce((sum, row) => sum + row.times * bet, 0)};
}

