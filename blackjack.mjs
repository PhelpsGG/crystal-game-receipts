// Blackjack dealt from the hashes of Midnight blocks. Every move gets a block of its own, made after the player asked for
// it: if one block dealt the whole hand, a player could read the next cards in it. A hash is read from its end. Each
// character is a card, and 0, e and f are skipped, so all thirteen cards come up equally often.
// The rules: hit or stand only, the dealer stops at 17, a blackjack pays 3 to 2 and a tie returns the bet. Against perfect
// play the casino keeps 2.4% of what is bet.
const ranks = {1: 'A', a: '10', b: 'J', c: 'Q', d: 'K'};
for (let number = 2; number <= 9; number++) ranks[number] = String(number);
export const topWin = 2.5; // The most a hand can pay, as a multiple of the bet.

// The characters of a hash that are cards, in the order they are dealt.
export function cardsIn(hash) {
  const text = String(hash).replace(/^0x/, '').toLowerCase();
  if (!/^[0-9a-f]{64}$/.test(text)) throw new Error('Not a block hash');
  return [...text].reverse().filter(character => ranks[character]);
}
export const cardName = character => ranks[character];

export function points(cards) {
  const sum = cards.reduce((total, card) => total + (card === '1' ? 1 : Number(card) || 10), 0);
  return cards.includes('1') && sum + 10 <= 21 ? sum + 10 : sum;
}
const natural = cards => cards.length === 2 && points(cards) === 21;

// How a finished hand ends: what it pays as a multiple of the bet, and what to call it.
export function outcome(you, dealer) {
  const [mine, theirs] = [points(you), points(dealer)];
  if (mine > 21) return {times: 0, title: 'BUST! YOU WENT OVER 21'};
  if (natural(you)) return natural(dealer) ? {times: 1, title: 'TIE! YOU BOTH HAVE BLACKJACK'} : {times: topWin, title: 'BLACKJACK!'};
  if (natural(dealer)) return {times: 0, title: 'THE DEALER HAS BLACKJACK'};
  if (theirs > 21) return {times: 2, title: 'THE DEALER BUSTS, YOU WIN!'};
  return mine > theirs ? {times: 2, title: 'YOU WIN!'} : mine < theirs ? {times: 0, title: 'THE DEALER WINS'} : {times: 1, title: 'IT\'S A TIE'};
}

// Plays one move with one block's cards. A move is {kind: 'deal' | 'hit' | 'stand', to, once}: `to` keeps hitting until
// the player has that many points, `once` takes one card and then stands. Either way the hand is finished in that block,
// which is fair because nothing is left to choose.
export function playMove({you = [], dealer = []}, {kind, to, once}, hash) {
  let deck = cardsIn(hash);
  const drawn = [];
  const draw = hand => {
    // No hand comes close to using up a hash. If one did, it would start on the hash again.
    if (!deck.length) deck = cardsIn(hash);
    if (!deck.length) throw new Error('A block without cards');
    drawn.push(deck[0]);
    hand.push(deck.shift());
  };
  [you, dealer] = [[...you], [...dealer]];
  if (kind === 'deal') { draw(you); draw(you); draw(dealer); }
  const blackjack = kind === 'deal' && natural(you);
  if (kind === 'hit' && !to) draw(you);
  if (to && !blackjack) while (points(you) < to) draw(you);
  const over = blackjack || points(you) >= 21 || kind === 'stand' || Boolean(to || once);
  if (over && points(you) <= 21) while (points(dealer) < 17) draw(dealer);
  return {you, dealer, over, drawn: drawn.join(''), ...(over && outcome(you, dealer))};
}

// What a player with a hand in front of it wants: a move, or null when it has not said.
export function readLiveMove(text) {
  const said = String(text ?? '').replace(/[’‘]/g, "'");
  const clauses = said.match(/[^.!?;\n]+[.!?;]?/g) ?? [];
  const known = readMove(said);
  if (known?.to || known?.once) return null;

  const choices = [];
  for (const clause of clauses) {
    if (clause.trimEnd().endsWith('?')) continue;
    for (const part of clause.replace(/[.!;]$/, '').split(/,|\s+[—–]\s+/u)) {
      const command = part.trim().match(/^(?:(?:please|okay|ok|yes|sure|dealer|so)\s+)*(?:(?:i(?:'ll| will| want to| choose to| am going to|'m going to)|i think i'll|let me)\s+)?(hit(?: me)?|stand(?: on \d{1,2})?)(?:\s+(?:please|thanks|thank you|now))*$/i);
      if (command) choices.push(command[1].toLowerCase().startsWith('hit') ? 'hit' : 'stand');
    }
  }
  if (choices.length !== 1) return null;
  // A second action or a qualifier can change the meaning of an otherwise clear command.
  const actions = said.match(/\b(?:hit|stand)\b/gi) ?? [];
  if (actions.length !== 1 || /\b(?:then|until|till|twice|unless|if)\b|\b(?:draw|take)\s+(?:two|three|[2-9])\b/i.test(said)) return null;
  return {kind: choices[0]};
}

// Historical receipt format also supported multiple actions in a single move.
export function readMove(text) {
  const said = String(text ?? '');
  if (/\b(?:should|can|could|would|do|may) (?:i|you)\b[^.!]*\?|\bhit or stand\b/i.test(said)) return null;
  const to = Number(said.match(/\b(?:hit\w*|draw\w*|keep \w+|go)\b[^.!?\d]{0,30}\b(?:to|until|till)\b[^.!?\d]{0,20}(\d{1,2})\b/i)?.[1]);
  if (to >= 12 && to <= 21) return {kind: 'hit', to};
  const refusesHit = /\b(?:don.?t|do not|won.?t|not|no|without)\b[^.!?]{0,15}\b(?:hit\w*|cards?|draw\w*)\b|\bno more\b/i.test(said);
  const refusesStand = /\b(?:don.?t|do not|won.?t|not|can.?t)\b[^.!?]{0,15}\b(?:stand\w*|stay\w*|stick)\b/i.test(said);
  const hits = !refusesHit && /\b(?:hit|hit me|another|one more|draw)\b/i.test(said);
  const stands = !refusesStand && /\b(?:stand|standing|stay|staying|stick|sticking|hold)\b/i.test(said) || refusesHit;
  if (hits && stands) {
    if (/\b(?:hit|another|one more|draw)\b[^.!?]*\b(?:then|and)\b[^.!?]*\b(?:stand|stay|stick|hold)\b/i.test(said)) return {kind: 'hit', once: true};
    const [loudHit, loudStand] = [/\bHIT\b/.test(said), /\bSTAND\b/.test(said)];
    return loudHit === loudStand ? null : {kind: loudHit ? 'hit' : 'stand'};
  }
  return hits ? {kind: 'hit'} : stands ? {kind: 'stand'} : null;
}
