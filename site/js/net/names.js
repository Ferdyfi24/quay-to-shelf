// Names other people will see: letters, digits and a few marks, sixteen at most, nothing rude.
// The rude words are kept as hashes, so nobody has to read them here.
import { hash } from '../sim/rng.js';
import { RUDE } from './rude.js';

const plain = (s) => s.toLowerCase().replace(/0/g, 'o').replace(/[1!|]/g, 'i').replace(/3/g, 'e').replace(/[4@]/g, 'a').replace(/[5$]/g, 's').replace(/7/g, 't').replace(/(.)\1{2,}/g, '$1');
export function rude(name) {
  const s = plain(name), words = s.split(/[^a-z]+/).filter(Boolean), all = s.replace(/[^a-z]/g, ''); if ([...words, all].some((w) => RUDE.has(hash(w)))) return true;
  for (let i = 0; i < all.length; i++) for (let n = 5; n <= 9 && i + n <= all.length; n++) if (RUDE.has(hash(all.slice(i, i + n)))) return true; return false;              // longer ones also inside other words
}
export function clean(name) { const s = String(name ?? '').normalize('NFC').replace(/[^\p{L}\p{N} ._-]/gu, '').replace(/\s+/g, ' ').trim().slice(0, 16).trim(); return s && !rude(s) ? s : ''; }
export const nick = (name, id) => clean(name) || 'Player ' + String(id).slice(0, 2).toUpperCase();

// Two people may pick the same name, so four characters made from the player's id stand behind it.
// Codes and tags leave out the letters and digits that look alike.
const ABC = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789', spell = (n, len) => { let s = ''; for (let i = 0; i < len; i++) { s += ABC[n % ABC.length]; n = Math.floor(n / ABC.length); } return s; };
export const tag = (id) => spell(hash('tag/' + id) >>> 0, 4);
// The first letter says which game: R for the race, P for the port.
export const newCode = (kind, r = Math.random) => (kind === 'port' ? 'P' : 'R') + spell(Math.floor(r() * ABC.length ** 4), 4);
export function readCode(s) { const c = String(s ?? '').toUpperCase().replace(/[^A-Z0-9]/g, ''); return c.length === 5 && 'RP'.includes(c[0]) && [...c].every((x) => ABC.includes(x)) ? c : ''; }
