import {scoreReels,symbols} from './slot-rules.mjs';
import {points,outcome} from './blackjack.mjs';

export function slotOdds() {
  const counts=new Map();
  let payout=0, bonus=0;
  for(const a of symbols) for(const b of symbols) for(const c of symbols) {
    const row=scoreReels([a,b,c]);
    const label=row.free?'Bonus spin':row.times+'× return';
    counts.set(label,(counts.get(label)??0)+1);
    payout+=row.times;
    if(row.free) bonus++;
  }
  const total=symbols.length**3;
  return [...counts].map(([name,count])=>name+' — '+count+'/'+total).join('\n')+
    '\nAverage gross return including bonus spins: '+(100*payout/(total-bonus)).toFixed(2)+'%.';
}

// Exact enumeration with independent ranks. Equivalent hand totals share a cache entry.
const ranks=[...'123456789abcd'];
export function optimalReturn() {
  const cache=new Map();
  function key(hand) {
    const low=hand.reduce((n,c)=>n+(c==='1'?1:Number(c)||10),0);
    return [low,points(hand)-low,Math.min(hand.length,3)].join('/');
  }
  function dealer(you,house) {
    const id='D'+key(you)+':'+key(house);
    if(!cache.has(id)) cache.set(id,points(house)>=17?outcome(you,house).times:
      ranks.reduce((sum,c)=>sum+dealer(you,[...house,c]),0)/13);
    return cache.get(id);
  }
  function player(you,up) {
    if(points(you)>21) return 0;
    const id='P'+key(you)+':'+up;
    if(!cache.has(id)){
      const stand=dealer(you,[up]);
      const hit=points(you)===21?0:ranks.reduce((sum,c)=>sum+player([...you,c],up),0)/13;
      cache.set(id,Math.max(stand,hit));
    }
    return cache.get(id);
  }
  let sum=0;
  for(const a of ranks) for(const b of ranks) for(const up of ranks) sum+=player([a,b],up);
  return sum/13**3;
}
export const blackjackOdds='With independent ranks, a natural occurs on '+(100*8/169).toFixed(2)+'% of deals. With optimal HIT/STAND play and even stakes, average gross return is '+(100*optimalReturn()).toFixed(2)+'%. A win returns 2×, a winning natural 2.5× rounded down, and a tie returns your stake.';

