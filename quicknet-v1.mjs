import {HttpCachingChain, HttpChainClient, fetchBeacon} from 'drand-client';
export const version = 'quicknet-v1';
const genesis = 1692803367000;
const period = 3000;
export function schedule(at) {
  if (!Number.isSafeInteger(at) || at < genesis) throw Error('Invalid move time');
  const round = Math.floor((at + 1000 - genesis) / period) + 2;
  return {round, due: genesis + (round - 1) * period};
}
const chainHash = '52db9ba70e0cc0f6eaf7803dd07447a1f5477735fd3f661792ba94600c84e971';
const publicKey = '83cf0f2896adee7eb8b5f01fcad3912212c437e0073e911fb90022d3e760183c8c4b450b6a0a6c3ac6a5776a2d1064510d1fec758c921cc22b0e17e63aaf4bcb5ed66304de9cf809bd274ca73bab4af5a6e9c76a4bc09e76eae8991ef5ece45a';
const options = {disableBeaconVerification:false, chainVerificationParams:{chainHash, publicKey}};
const clients = ['https://api.drand.sh','https://api2.drand.sh'].map(host =>
  new HttpChainClient(new HttpCachingChain(host+'/'+chainHash, options), options));
export async function drawHash(key, step) {
  const {round,due} = schedule(step.at);
  if (step.round !== round || step.due !== due) throw Error('Incorrect scheduled round');
  let last;
  for (const client of clients) {
    try {
      const beacon = await fetchBeacon(client, round);
      const bytes = new TextEncoder().encode(JSON.stringify([version,key,step.id,step.move.kind,round,beacon.randomness]));
      const hash = await crypto.subtle.digest('SHA-256', bytes);
      return Array.from(new Uint8Array(hash), b=>b.toString(16).padStart(2,'0')).join('');
    } catch(error) { last=error; }
  }
  throw last;
}
