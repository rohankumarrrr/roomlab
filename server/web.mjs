import dns from 'node:dns/promises';
import net from 'node:net';

const PRIVATE = new net.BlockList(), MOST_HOPS = 5;
for (const [from, bits] of [['0.0.0.0', 8], ['10.0.0.0', 8], ['100.64.0.0', 10], ['127.0.0.0', 8], ['169.254.0.0', 16], ['172.16.0.0', 12], ['192.0.0.0', 24], ['192.168.0.0', 16], ['198.18.0.0', 15], ['224.0.0.0', 3]]) PRIVATE.addSubnet(from, bits, 'ipv4');
const PUBLIC_V6 = new net.BlockList(), TUNNELS_V6 = new net.BlockList();
PUBLIC_V6.addSubnet('2000::', 3, 'ipv6');
for (const [from, bits] of [['2001::', 32], ['2002::', 16], ['2001:db8::', 32]]) TUNNELS_V6.addSubnet(from, bits, 'ipv6');
export const isPublicAddress = ip => (net.isIPv4(ip) ? !PRIVATE.check(ip, 'ipv4') : net.isIPv6(ip) && PUBLIC_V6.check(ip, 'ipv6') && !TUNNELS_V6.check(ip, 'ipv6'));

export async function publicUrl(raw) {
  let u;
  try { u = new URL(raw); } catch (e) { throw new Error('That isn’t a link'); }
  if (u.protocol !== 'http:' && u.protocol !== 'https:') throw new Error('Only http and https links');
  const host = u.hostname.replace(/^\[|\]$/g, '');
  if (/^localhost\.?$|\.(local|internal|localhost)\.?$/i.test(host)) throw new Error('Not a public page');
  const addresses = net.isIP(host) ? [host] : (await dns.lookup(host, { all: true }).catch(() => { throw new Error(`Can’t find ${host}`); })).map(a => a.address);
  if (!addresses.length || !addresses.every(isPublicAddress)) throw new Error('Not a public page');
  return u;
}

export async function fetchPublic(raw, options = {}, get = fetch, check = publicUrl) {
  let u = await check(raw);
  for (let hop = 0; hop <= MOST_HOPS; hop++) {
    const answer = await get(u, { ...options, redirect: 'manual' }), next = answer.status >= 300 && answer.status < 400 && answer.headers.get('location');
    if (!next) return { answer, url: u.href };
    await answer.body?.cancel();
    u = await check(new URL(next, u).href);
  }
  throw new Error('That link goes round in circles');
}
