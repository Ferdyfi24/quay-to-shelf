// What travels in containers through Tanjung Priok, and how it wants to be treated. HS headings are the real ones (four digits), weights
// are what such a 40-foot box usually holds. way: comes in, goes out, or both. to: which warehouse or factory handles it.
// frail: glass and screens. heavy: near the limit. cold: degrees it has to stay at. dry: water ruins it. slosh: liquid in one big bag.
// dg: dangerous goods, with UN number and class.
export const GOODS = {
  tv: { n: ['Televisions', 'Televisi'], hs: '8528', pack: 'ctn', t: [8, 12], q: [420, 640], way: 'imp', to: ['cakung', 'dc'], frail: 1, dry: 1 },
  phone: { n: ['Smartphones', 'Ponsel'], hs: '8517', pack: 'ctn', t: [6, 9], q: [700, 1100], way: 'imp', to: ['cakung'], frail: 1, dry: 1 },
  fridge: { n: ['Refrigerators', 'Kulkas'], hs: '8418', pack: 'ctn', t: [7, 10], q: [110, 170], way: 'imp', to: ['cakung', 'cilincing'], frail: 1 },
  washer: { n: ['Washing machines', 'Mesin cuci'], hs: '8450', pack: 'ctn', t: [9, 13], q: [150, 220], way: 'imp', to: ['cakung', 'dc'] },
  toys: { n: ['Toys', 'Mainan'], hs: '9503', pack: 'ctn', t: [5, 8], q: [900, 1400], way: 'imp', to: ['dc', 'cakung'], dry: 1 },
  fans: { n: ['Electric fans', 'Kipas angin'], hs: '8414', pack: 'ctn', t: [5, 8], q: [800, 1200], way: 'imp', to: ['dc', 'cakung'] },
  lamps: { n: ['LED lamps', 'Lampu LED'], hs: '8539', pack: 'ctn', t: [4, 7], q: [1100, 1700], way: 'imp', to: ['cakung', 'dc'], frail: 1, dry: 1 },
  milk: { n: ['Milk powder', 'Susu bubuk'], hs: '0402', pack: 'bag', t: [18, 24], q: [720, 960], way: 'imp', to: ['pulo', 'cilincing'], dry: 1 },
  beef: { n: ['Frozen beef', 'Daging sapi beku'], hs: '0202', pack: 'ctn', t: [22, 26], q: [880, 1100], way: 'imp', to: ['cilincing'], cold: -18 },
  apples: { n: ['Apples', 'Apel'], hs: '0808', pack: 'ctn', t: [18, 22], q: [980, 1180], way: 'imp', to: ['cakung', 'cilincing'], cold: 2 },
  resin: { n: ['Plastic pellets', 'Biji plastik'], hs: '3901', pack: 'bag', t: [24, 25.5], q: [960, 1020], way: 'imp', to: ['papanggo'], heavy: 1 },
  steel: { n: ['Steel coils', 'Baja gulungan'], hs: '7210', pack: 'coil', t: [24, 26], q: [3, 5], way: 'imp', to: ['pulo'], heavy: 1, dry: 1 },
  paint: { n: ['Paint', 'Cat'], hs: '3208', pack: 'drum', t: [16, 21], q: [80, 160], way: 'imp', to: ['cilincing'], dg: { un: 1263, cls: '3' } },
  battery: { n: ['Lithium batteries', 'Baterai litium'], hs: '8507', pack: 'ctn', t: [12, 18], q: [300, 520], way: 'imp', to: ['pulo'], frail: 1, dg: { un: 3480, cls: '9' } },
  tyres: { n: ['Tyres', 'Ban'], hs: '4011', pack: 'loose', t: [9, 14], q: [900, 1300], way: 'both', to: ['pulo', 'cakung'] },
  coffee: { n: ['Coffee beans', 'Biji kopi'], hs: '0901', pack: 'bag', t: [19, 21], q: [320, 350], way: 'exp', to: ['cilincing'], dry: 1 },
  palm: { n: ['Palm oil', 'Minyak sawit'], hs: '1511', pack: 'flexi', t: [20, 22], q: [1, 1], way: 'exp', to: ['cilincing'], slosh: 1, heavy: 1 },
  rubber: { n: ['Natural rubber', 'Karet alam'], hs: '4001', pack: 'pal', t: [20, 21], q: [16, 20], way: 'exp', to: ['cilincing'] },
  shrimp: { n: ['Frozen shrimp', 'Udang beku'], hs: '0306', pack: 'ctn', t: [22, 25], q: [1500, 1900], way: 'exp', to: ['cilincing'], cold: -18 },
  tuna: { n: ['Canned tuna', 'Tuna kaleng'], hs: '1604', pack: 'ctn', t: [20, 24], q: [1600, 1950], way: 'exp', to: ['papanggo'] },
  chairs: { n: ['Furniture', 'Mebel'], hs: '9403', pack: 'ctn', t: [6, 9], q: [180, 320], way: 'exp', to: ['papanggo'], frail: 1, dry: 1 },
  sneakers: { n: ['Sports shoes', 'Sepatu olahraga'], hs: '6404', pack: 'ctn', t: [6, 9], q: [750, 980], way: 'exp', to: ['papanggo'], dry: 1 },
  tees: { n: ['T-shirts', 'Kaus'], hs: '6109', pack: 'ctn', t: [8, 11], q: [620, 860], way: 'exp', to: ['papanggo'], dry: 1 },
  plywood: { n: ['Plywood', 'Kayu lapis'], hs: '4412', pack: 'crate', t: [22, 26], q: [16, 22], way: 'exp', to: ['cilincing'], heavy: 1, dry: 1 },
  paper: { n: ['Copy paper', 'Kertas HVS'], hs: '4802', pack: 'pal', t: [23, 25], q: [20, 22], way: 'exp', to: ['pulo'], heavy: 1, dry: 1 },
  bikes: { n: ['Motorcycles', 'Sepeda motor'], hs: '8711', pack: 'crate', t: [8, 12], q: [48, 72], way: 'exp', to: ['pulo'], frail: 1 },
  parts: { n: ['Car parts', 'Suku cadang mobil'], hs: '8708', pack: 'crate', t: [12, 18], q: [60, 140], way: 'exp', to: ['pulo'] },
  noodles: { n: ['Instant noodles', 'Mi instan'], hs: '1902', pack: 'ctn', t: [6, 9], q: [1500, 2100], way: 'exp', to: ['pulo'], dry: 1 },
  tiles: { n: ['Ceramic tiles', 'Keramik lantai'], hs: '6907', pack: 'pal', t: [25, 26.5], q: [22, 26], way: 'exp', to: ['pulo'], heavy: 1, frail: 1 },
  charcoal: { n: ['Coconut charcoal', 'Briket arang kelapa'], hs: '4402', pack: 'ctn', t: [17, 20], q: [1700, 2000], way: 'exp', to: ['cilincing', 'papanggo'], dg: { un: 1361, cls: '4.2' }, dry: 1 },
};
export const PACK = { ctn: ['cartons', 'karton'], bag: ['bags', 'karung'], pal: ['pallets', 'palet'], drum: ['drums', 'drum'], crate: ['crates', 'peti'], coil: ['coils', 'gulungan'], flexi: ['flexitank', 'flexitank'], loose: ['pieces', 'buah'] };
// its name in the middle of a sentence
export const low = (s) => (/^[A-Z][A-Z-]/.test(s) ? s : s[0].toLowerCase() + s.slice(1));
// one line for the driver, the most important thing first
const SAY = {
  dg: ['Dangerous goods, class {c}. Placards on all four sides, papers within reach', 'Barang berbahaya, kelas {c}. Plakat di empat sisi, dokumennya jangan jauh-jauh'],
  cold: ['Reefer at {c}°C. It only gets warmer if you are late', 'Reefer {c}°C. Makin telat, makin naik suhunya'],
  slosh: ['Liquid in one big bag. Brake early, or it pushes you on', 'Cairan dalam satu kantong besar. Ngerem dari jauh, kalau nggak dia ndorong'],
  both: ['Heavy and fragile. Slow over the bumps, long way to stop', 'Berat dan gampang pecah. Polisi tidur pelan, ngerem dari jauh'],
  heavy: ['Close to the limit. It needs a long way to stop', 'Hampir mentok batas berat. Ngeremnya butuh jarak'],
  frail: ['Fragile. Slow over the bumps and round the corners', 'Gampang pecah. Pelan di polisi tidur sama tikungan'],
  dry: ['Water ruins it. Check the doors and the roof', 'Nggak boleh kena air. Pintu sama atapnya dicek'],
  plain: ['Nothing special, just get it there in one piece', 'Nggak rewel, yang penting utuh sampai tujuan'],
};
export function advice(g, k) { const key = g.dg ? 'dg' : g.cold !== undefined ? 'cold' : g.slosh ? 'slosh' : g.heavy && g.frail ? 'both' : g.heavy ? 'heavy' : g.frail ? 'frail' : g.dry ? 'dry' : 'plain'; return SAY[key][k].replace('{c}', g.dg ? g.dg.cls : String(g.cold ?? '').replace('-', '−')); }
// How much worse a knock is for it, and how a full box drives: pull is what is left of the acceleration, halt of the brakes.
export const tender = (g) => (g ? (g.frail ? 1.6 : g.slosh ? 1.25 : g.heavy ? .8 : 1) : .6);
export const drives = (kg) => ({ pull: Math.max(.66, 1.3 - kg / 1000 * .024), halt: Math.max(.74, 1.14 - kg / 1000 * .015) });
// how long it takes to get it out or in, in minutes: by hand, by forklift or through a hose
export const minutes = (k, n) => Math.round({ ctn: 26 + n / 42, bag: 24 + n / 32, loose: 22 + n / 36, drum: 26 + n / 9, flexi: 48, coil: 34, pal: 30, crate: 28 }[GOODS[k].pack] + (GOODS[k].dg ? 8 : 0));

// ---- the same goods on a crane's hook and on a pallet --------------------------------------------------------------------------
// What a ship hands to one crane: always something fragile, something heavy, something cold and something that burns, and no kind twice while there are others left.
export function manifest(r, n = 6) {
  const all = Object.keys(GOODS).filter((k) => GOODS[k].way !== 'exp'), is = (f) => r.pick(all.filter((k) => f(GOODS[k]) && !L.includes(k))), L = []; L.push(is((g) => g.frail && !g.dg)); if (n > 1) L.push(is((g) => g.heavy)); if (n > 3) L.push(is((g) => g.cold !== undefined)); if (n > 4) L.push(is((g) => g.dg));
  while (L.length < n) { const rest = all.filter((k) => !L.includes(k)); L.push(r.pick(rest.length ? rest : all)); } return r.shuffle(L).map((k) => { const g = GOODS[k]; return { g: k, kg: Math.round(r.range(...g.t) * 10) * 100, n: r.int(...g.q) }; });
}
// A full box of steel goes up slower and gets going slower than one with lamps in it. tare: the box itself, 3.9 t
export const hoist = (kg) => ({ up: Math.max(.74, 1.16 - (kg + 3900) / 1000 * .0145), go: Math.max(.72, 1.14 - (kg + 3900) / 1000 * .014) });
const HOOK = {
  dg: ['Class {c}. Not one knock on this one', 'Kelas {c}. Yang ini jangan sampai kebentur'],
  cold: ['Reefer at {c}°C. It is off its plug, so do not take all day', 'Reefer {c}°C. Lagi nggak nyolok listrik, jadi jangan kelamaan'],
  heavy: ['Heavy. It goes up slower, and it stops later', 'Berat. Naiknya lebih pelan, berhentinya lebih jauh'],
  frail: ['Fragile. Let it hang still before you set it down', 'Gampang pecah. Tunggu ayunannya tenang, baru taruh'],
  dry: ['Water ruins it, so no holes, please', 'Nggak boleh kena air, jadi jangan sampai bolong'],
  plain: ['Nothing special about it. Just set it down softly', 'Nggak rewel. Yang penting taruhnya pelan'],
};
export function hookLine(k, l) { const g = GOODS[k], a = g.dg ? 'dg' : g.cold !== undefined ? 'cold' : g.heavy ? 'heavy' : g.frail ? 'frail' : g.dry ? 'dry' : 'plain'; return HOOK[a][l].replace('{c}', g.dg ? g.dg.cls : String(g.cold ?? '').replace('-', '−')); }
// What stands on the pallets in the warehouse, in the order of the cargo kinds the scanner knows (ai/cargo.js): weight of one pallet, and what it does not like.
export const PALLET = [null, { n: ['T-shirts', 'Kaus'], kg: 210 }, { n: ['Sports shoes', 'Sepatu olahraga'], kg: 240 }, { n: ['Bottled drinks', 'Minuman botol'], kg: 940, heavy: 1 }, { n: ['Tyres', 'Ban'], kg: 620, heavy: 1 }, { n: ['Televisions', 'Televisi'], kg: 320, frail: 1 }, { n: ['Motorcycles', 'Sepeda motor'], kg: 460, frail: 1, heavy: 1 }, { n: ['Furniture', 'Mebel'], kg: 280, frail: 1 }, { n: ['Frozen food', 'Makanan beku'], kg: 700, heavy: 1, cold: -18 }, { n: ['Electric scooters', 'Skuter listrik'], kg: 520, frail: 1 }];
const FORK = { cold: ['Frozen. It thaws out here, so straight to its slot', 'Barang beku. Di luar sini dia cair, jadi langsung ke slotnya'], both: ['Heavy and fragile. Lift it slowly, turn even more slowly', 'Berat dan gampang pecah. Angkat pelan, belok lebih pelan lagi'], heavy: ['Heavy. The forks go up more slowly', 'Berat. Garpunya naik lebih pelan'], frail: ['Fragile. A knock costs half as much again', 'Gampang pecah. Sekali kebentur, ruginya satu setengah kali'], plain: ['Nothing special. Straight to its slot', 'Nggak rewel. Langsung ke slotnya aja'] };
export const forkLine = (c, l) => { const p = PALLET[c]; return FORK[p.cold !== undefined ? 'cold' : p.heavy && p.frail ? 'both' : p.heavy ? 'heavy' : p.frail ? 'frail' : 'plain'][l]; };
