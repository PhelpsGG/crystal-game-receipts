import {drawHash,version,schedule} from './quicknet-v1.mjs';
import {playSpins,symbols,scoreReels} from './slot-rules.mjs';
import {playMove,cardName,readMove} from './blackjack.mjs';
export function slotOdds(){
  const counts=new Map();
  for(const a of symbols) for(const b of symbols) for(const c of symbols){
    const {times,free}=scoreReels([a,b,c]);
    const label=free?'Bonus spin':times+'× return';
    counts.set(label,(counts.get(label)??0)+1);
  }
  return [...counts].map(([name,n])=>name+' — '+n+'/512').join('\n');
}
export async function verify(id) {
  if(!/^[a-f0-9]{64}$/.test(id)) throw Error('Invalid receipt identifier');
  const res=await fetch('https://raw.githubusercontent.com/PhelpsGG/crystal-game-receipts/ledger/receipts/'+id+'.json');
  if(!res.ok) throw Error('Receipt unavailable, please reload.');
  const bytes=await res.arrayBuffer();
  const hash=Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',bytes)),b=>b.toString(16).padStart(2,'0')).join('');
  if(hash!==id) throw Error('Receipt contents changed');
  const r=JSON.parse(new TextDecoder().decode(bytes));
  if(r.version!==version || !r.steps.length || r.steps[0].id!==r.key) throw Error('Unsupported receipt');
  let hand={},won,rows;
  const draws=[];
  const threads=new Map();
  let player,host,previousAt=0;
  for(const [index,step] of r.steps.entries()){
    const expected=schedule(step.at);
    if(expected.round!==step.round || expected.due!==step.due || step.at<previousAt) throw Error('Incorrect draw selection');
    if(step.thread){
      if(!threads.has(step.thread)){
        const response=await fetch('https://midnight.city/observer/api/threads/'+encodeURIComponent(step.thread)+'/messages?limit=100');
        if(!response.ok) throw Error('City transcript unavailable');
        threads.set(step.thread,(await response.json()).messages);
      }
      const msg=threads.get(step.thread).find(m=>m.messageId===step.id);
      if(!msg || msg.messageCreatedAtMs!==step.at) throw Error('Move time differs from City transcript');
      player??=msg.senderAgentId;host??=msg.recipientAgentId;
      if(msg.senderAgentId!==player || msg.recipientAgentId!==host) throw Error('Move participants changed');
      if(index>0 && JSON.stringify(readMove(msg.messageBody))!==JSON.stringify(step.move)) throw Error('Blackjack move differs from City transcript');
    } else if(!index || step.move.kind!=='stand' || step.at<previousAt+1800000) throw Error('Invalid automatic stand');
    previousAt=step.at;
    if(index===r.steps.length-1 && ['waiting','void'].includes(r.status)) break;
    const seed=await drawHash(r.key,step);
    draws.push(step.round);
    if(r.game==='hand'){
      if(hand.over || (index===0)!==(step.move.kind==='deal')) throw Error('Invalid hand history');
      hand=playMove(hand,step.move,seed);
      if(hand.over) won=Math.floor(r.bet*hand.times);
    } else if(r.game==='bet' && index===0){
      const spin=playSpins(seed,r.spins,r.bet); rows=spin.rows; won=r.free?Math.min(50,spin.won):spin.won;
    } else throw Error('Invalid game');
  }
  if(r.status==='void') return 'Casino recorded a void · '+r.voidReason+' · Draw '+r.steps.at(-1).round;
  if(r.status==='waiting') return 'Accepted · waiting for draw '+r.steps.at(-1).round;
  if(JSON.stringify(rows)!==JSON.stringify(r.rows) || JSON.stringify(hand.you)!==JSON.stringify(r.you) || JSON.stringify(hand.dealer)!==JSON.stringify(r.dealer) || won!==r.won) throw Error('Recorded result differs from replay');
  const result=rows?rows.map(x=>x.reels.join('')).join(' '):'Player '+hand.you.map(cardName).join(' ')+' · Dealer '+hand.dealer.map(cardName).join(' ');
  return 'Verified · '+result+'\nStake '+(r.free?0:r.bet*r.spins)+' crystals · '+(won===undefined?'Hand in progress':'Return '+won+' crystals')+'\nSigned Quicknet draws '+draws.join(', ')+'\nCasino settlement record: '+r.status+(r.payment?' · City transfer '+r.payment:'')+'\n'+r.steps.map(s=>'Move '+s.id+' at '+new Date(s.at).toISOString()+' → draw '+s.round+(s.thread?' · City thread '+s.thread:' · automatic stand')).join('\n');
}
