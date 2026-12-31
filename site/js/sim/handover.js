// What happens at the shop door, as plain rules: what the delivery note says, what can be wrong with a delivery, and what each way of
// settling it costs. The receiver compares three numbers per line: ordered, on the note, received. No drawing here, so tests can run it.
import { Rng, hash } from './rng.js';

export const LINES = {
  drinks: [['Mineral water 600 ml', 'Air mineral 600 ml'], ['Bottled tea 350 ml', 'Teh botol 350 ml'], ['Orange juice 1 L', 'Jus jeruk 1 L'], ['UHT milk 250 ml', 'Susu UHT 250 ml']],
  snacks: [['Potato crisps 68 g', 'Keripik kentang 68 g'], ['Cassava chips 120 g', 'Keripik singkong 120 g'], ['Wafers, pack of 10', 'Wafer isi 10'], ['Chocolate bars 45 g', 'Cokelat batang 45 g']],
  household: [['Detergent 800 g', 'Deterjen 800 g'], ['Dish soap 650 ml', 'Sabun cuci piring 650 ml'], ['Tissues, 250 sheets', 'Tisu 250 lembar'], ['Floor cleaner 1 L', 'Pembersih lantai 1 L']],
  noodles: [['Instant noodles, curry', 'Mi instan rasa kari'], ['Fried noodles, original', 'Mi goreng original'], ['Cup noodles 65 g', 'Mi cup 65 g']],
  frozen: [['Chicken nuggets 500 g', 'Nugget ayam 500 g'], ['Fish balls 400 g', 'Bakso ikan 400 g'], ['French fries 1 kg', 'Kentang beku 1 kg'], ['Mackerel fillets', 'Fillet tenggiri']],
  vegetables: [['Spinach, crate', 'Bayam, krat'], ['Carrots 10 kg', 'Wortel 10 kg'], ['Cabbage 10 kg', 'Kol 10 kg'], ['Chillies 5 kg', 'Cabai 5 kg']],
  coffee: [['House blend 1 kg', 'Kopi house blend 1 kg'], ['Robusta beans 1 kg', 'Biji robusta 1 kg'], ['Palm sugar syrup 1 L', 'Gula aren cair 1 L']],
  apparel: [['T-shirts, mixed sizes', 'Kaus, ukuran campur'], ['Jackets', 'Jaket'], ['Chinos', 'Celana chino']],
  shoes: [['Running shoes', 'Sepatu lari'], ['Sandals', 'Sandal'], ['Kids\' sneakers', 'Sneakers anak']],
  toys: [['Building blocks', 'Balok susun'], ['Plush toys', 'Boneka'], ['Toy trucks', 'Truk mainan']],
  electronics: [['Blenders', 'Blender'], ['LED lamps', 'Lampu LED'], ['Fans 16 inch', 'Kipas angin 16 inci'], ['Rice cookers', 'Rice cooker']],
};
const FRESH = { drinks: 1, snacks: 1, noodles: 1, frozen: 1, coffee: 1 }, two = (n) => String(n).padStart(2, '0');
export const worth = (o) => Math.max(1, o.pay / Math.max(1, o.cartons) * 1.5);                                        // what one carton is worth to us, in game money

// The paper that travels with the goods. day: a Date. i: which stop of the trip
export function noteFor(o, seed, i, day) {
  const r = new Rng(hash(`${seed}/${o.outlet}/${i}`)), A = LINES[o.goods] || LINES.household, d = `${two(day.getFullYear() % 100)}${two(day.getMonth() + 1)}${two(day.getDate())}`, k = 1000 + Math.floor(r.next() * 9000), n = { no: `SJ/${d}/${two(i + 1)}${k % 100 < 10 ? '0' : ''}${k % 100}`, rwb: `RWB ${d}-${k}`, po: `PO-${String(o.outlet).toUpperCase()}-${1000 + Math.floor(r.next() * 9000)}` };
  if (o.outlet === 'dc') { n.box = r.int(100000, 999999); n.seal = 'QTS' + r.int(100000, 999999); n.kg = o.kg; n.rows = []; return n; }
  const m = o.cartons < 30 ? 2 : Math.min(A.length, r.int(2, 3)), pick = r.shuffle(A).slice(0, m); let left = o.cartons; n.rows = pick.map((name, j) => { const c = j === m - 1 ? left : Math.max(2, Math.round(left * r.range(.3, .55))); left -= c; return { name, order: c, note: c, got: c }; }); return n;
}
// What the receiver will find. care: condition of the load in percent. calm: nothing but what the driver did himself.
export function trouble(n, o, { care = 100, seed = 1, i = 0, calm = false, next = null } = {}) {
  const r = new Rng(hash(`x${seed}/${o.outlet}/${i}`)), few = (row, a, b) => Math.max(1, Math.min(row.order - 1, r.int(a, b))); if (o.outlet === 'dc') return !calm && r.chance(.3) ? { k: 'seal', a: n.seal, b: 'BC' + r.int(100000, 999999), n: 0 } : null;
  const hurt = care < 92 ? Math.max(1, Math.round(o.cartons * (92 - care) / 100 * .5)) : 0; if (hurt) { const row = n.rows.reduce((a, b) => (b.order > a.order ? b : a)), c = Math.min(row.order - 1, hurt); row.got -= c; return { k: 'dent', row, n: c }; }
  if (calm || !r.chance(.42)) return null; const row = r.pick(n.rows), L = ['short', 'short', 'over']; if (FRESH[o.goods]) L.push('date'); if (next && next !== o.goods) L.push('swap', 'swap'); const k = r.pick(L), c = few(row, 2, Math.max(3, Math.round(row.order * .12)));
  if (k === 'over') row.got += c; else row.got -= c; return k === 'swap' ? { k, row, n: c, other: r.pick(LINES[next] || LINES.household) } : { k, row, n: c };
}
// how: 'write' it on the note, call the 'tower', or have it 'sign'ed as it is. cut: off the bill now. claim: comes back later. sec: time lost on the day
export function settle(q, how, unit) {
  const v = Math.round((q.n || 0) * unit); if (how === 'sign') return { cut: 0, claim: q.k === 'seal' ? 90 : Math.round(v * 2.5) + 6, sec: 0 };
  if (q.k === 'seal') return { cut: 0, claim: 0, sec: how === 'write' ? 30 : 12 }; if (q.k === 'over') return { cut: how === 'write' ? 0 : -Math.round(v * .4), claim: 0, sec: how === 'write' ? 4 : 14 };
  return { cut: how === 'write' ? v : Math.round(v * (q.k === 'dent' ? .5 : .3)), claim: 0, sec: how === 'write' ? 4 : 14 };
}
// Would this receiver sign something that is not right? Mostly not.
export const lenient = (seed, i) => new Rng(hash(`y${seed}/${i}`)).chance(.4);
