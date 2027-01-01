// At the shop door, or at the gate when it is a container. The receiver walks over, holds the paper against the goods, counts, and signs
// or does not. Then the driver sends the proof from the phone. The rules are in sim/handover.js and sim/haul.js; this is the scene, the
// talk and the paper.
import * as THREE from '../vendor/three.js';
import { getLang } from '../i18n.js';
import { $, $$ } from '../ui/dom.js';
import { sfx } from '../ui/sound.js';
import { Talk } from '../ui/talk.js';
import { doc, stamp, phone, scribble, word, pick, fill } from '../ui/papers.js';
import { noteFor, trouble, settle, worth, lenient } from '../sim/handover.js';
import { paperFor, rowsFor, snag, settleHaul, wrong } from '../sim/haul.js';
import { GOODS, PACK, low } from '../sim/goods.js';
import { containerNo } from '../sim/levels.js';
import { HAUL } from './haultalk.js';
import { Works } from './works.js';
import { Rng, hash } from '../sim/rng.js';
import { Solid } from '../gfx/solid.js';
import { G } from '../gfx/shared.js';
import { look, blink } from '../city/folk.js';
import { me } from '../city/cast.js';
import { nearest } from '../city/net.js';
import { touch } from '../city/physics.js';
import { hhmm } from '../gfx/sun.js';
import { smooth, lerp } from '../world/path.js';

const S = {
  hi: [['Morning', 'Pagi'], ['Afternoon', 'Siang'], ['Evening', 'Sore'], ['Evening', 'Malam']],
  mini: ['{hi}. From the DC? Let me see the delivery note first.', '{hi}, Mas. Dari DC ya? Surat jalannya saya lihat dulu.'], resto: ['There you are. Where is the note? I check it against our order.', 'Nah, ini yang ditunggu. Suratnya mana? Saya cocokin sama pesanan.'], mall: ['{hi}. Mall receiving. Delivery note and order number, please.', '{hi}. Penerimaan mall. Surat jalan sama nomor pesanannya, Pak.'], super: ['Leave it here for now. I count first, then I sign.', 'Taruh di sini dulu. Saya hitung, baru tanda tangan.'], hyper: ['Leave it here for now. I count first, then I sign.', 'Taruh di sini dulu. Saya hitung, baru tanda tangan.'],
  dc: ['One container from the port? Waybill please, I check the seal first.', 'Satu kontainer dari pelabuhan? RWB-nya mana, saya cek segelnya dulu.'], late: ['You are late, we have been waiting. The delivery note, please.', 'Telat ini, Mas. Udah ditungguin dari tadi. Mana surat jalannya.'],
  ok: [['All of it matches. I will sign.', 'Cocok semua. Saya tanda tangan ya.'], ['Spot on, and not a dent. Thank you.', 'Pas, nggak ada yang penyok. Makasih, Mas.'], ['Order, note, goods. All the same. Good.', 'Pesanan, surat, barang. Sama semua. Sip.']], okbox: ['Number, seal, weight, all the same. You can drop it at dock three.', 'Nomor, segel, berat, sama semua. Turunin di dok tiga ya.'],
  short: ['{x}: {n} cartons short. The note says {a}, I count {b}.', '{x} kurang {n} karton. Di surat {a}, yang turun {b}.'], over: ['{x}: {n} too many. I ordered {a}, there are {b}.', '{x} kelebihan {n} karton. Pesanan saya {a}, yang turun {b}.'], swap: ['{n} cartons here are {y}. I never ordered those.', '{n} karton ini isinya {y}. Saya nggak pesan itu.'], date: ['{n} cartons of {x} expire in three weeks. Our rule is three months.', '{n} karton {x} ini kedaluwarsanya tinggal tiga minggu. Aturan toko minimal tiga bulan.'], dent: ['{n} cartons are crushed, and so is what is in them. Driving fast, were we?', '{n} karton penyok, isinya ikut rusak. Ngebut ya, Mas?'], seal: ['The seal is not the same. The waybill says {a}, the door says {b}.', 'Segelnya beda. Di RWB {a}, di pintu {b}.'],
  w: { short: ['Write it on the note: {n} short', 'Tulis di surat jalan: kurang {n}'], over: ['Write {n} extra, I take them back', 'Tulis lebih {n}, saya bawa balik'], swap: ['Reject those {n}, I take them back', 'Tolak yang {n} itu, saya bawa balik'], date: ['Reject those {n}, I take them back', 'Tolak yang {n} itu, saya bawa balik'], dent: ['Write {n} damaged, I take them back', 'Tulis rusak {n}, saya bawa balik'], seal: ['Open it with a witness, file a report', 'Buka bareng saksi, bikin berita acara'] },
  call: ['Call the control tower', 'Telepon control tower'], just: ['Just sign, I will sort it out later', 'Tanda tangan aja, nanti saya urus'], justbox: ['Probably a typo, just open it', 'Paling salah ketik, buka aja'],
  no: ['No. I am the one they will ask. Write it down first.', 'Nggak bisa, Mas. Nanti saya yang ditanya. Tulis dulu.'], yes: ['Fine. But if this comes back, it is on you.', 'Ya udah. Tapi kalau ada apa-apa, itu urusan Mas ya.'],
  t: { short: ['Right, {n} cartons stayed behind at the DC. I am sending them on, they get there this afternoon.', 'Betul, {n} karton ketinggalan di DC. Aku bikin kiriman susulan, sore ini sampai.'], over: ['They want to keep them. I am changing the order right now.', 'Tokonya mau ambil sekalian. Pesanannya aku revisi sekarang.'], swap: ['Mixed up with another shop on your route. Keep them on the truck, they go off at the next stop.', 'Ketuker sama toko lain di rute kamu. Taruh lagi di truk, turunin di tujuan berikutnya.'], date: ['Offer them a third off, they sell it on the promo shelf. Put that on the note.', 'Kasih potongan sepertiga, mereka jual di rak promo. Tulis itu di suratnya.'], dent: ['Take a photo first. The insurance covers half of it.', 'Foto dulu. Asuransi nutup separuhnya.'], seal: ['Customs put a new seal on after the red lane check. {b} is on the release letter, it matches.', 'Itu segel baru dari Bea Cukai, habis diperiksa di jalur merah. {b} ada di SPPB, cocok.'] },
  rw: { short: ['{n} ctn {x} short', 'Kurang {n} karton {x}'], over: ['{n} ctn {x} extra, returned', 'Lebih {n} karton {x}, dibawa balik'], swap: ['{n} ctn wrong goods, returned', '{n} karton salah barang, dibawa balik'], date: ['{n} ctn {x} short dated, returned', '{n} karton {x} hampir kedaluwarsa, retur'], dent: ['{n} ctn {x} damaged, returned', '{n} karton {x} rusak, retur'], seal: ['Seal differs, opened with witness', 'Segel beda, dibuka dengan saksi'] },
  rt: { short: ['{n} ctn {x} short, follow-up today', 'Kurang {n} karton {x}, susulan hari ini'], over: ['{n} ctn {x} extra, order revised', 'Lebih {n} karton {x}, pesanan direvisi'], swap: ['{n} ctn swapped, goes to next stop', '{n} karton ketuker, ikut tujuan berikut'], date: ['{n} ctn {x} accepted, 30% off', '{n} karton {x} diterima, potong 30%'], dent: ['{n} ctn {x} damaged, claim filed', '{n} karton {x} rusak, klaim asuransi'], seal: ['New customs seal {b}, see SPPB', 'Segel baru Bea Cukai {b}, lihat SPPB'] },
  back: ['{n} sheets, all there, and they match the PODs. The invoices go out today.', '{n} lembar, lengkap, cocok sama POD-nya. Tagihannya jalan hari ini.'], back1: ['One sheet, and it matches the POD. The invoice goes out today.', 'Satu lembar, cocok sama POD-nya. Tagihannya jalan hari ini.'], angry: ['{x} just called. Something was wrong and your note says nothing. That one is on us.', '{x} barusan nelepon. Ada yang nggak beres, tapi suratnya bersih. Yang ini kita yang nanggung.'], give: ['The signed notes, please. All of them.', 'Surat jalan yang udah ditandatangani, Mas. Semuanya ya.'],
};
const WOMEN = ['Bu Wati', 'Mbak Rini', 'Bu Yuni', 'Mbak Tari', 'Bu Lilis', 'Mbak Dewi'], MEN = ['Pak Hadi', 'Mas Bagus', 'Pak Slamet', 'Mas Rio', 'Pak Agus', 'Pak Yanto'], ROLE = { mini: ['Runs the shop', 'Kepala toko'], super: ['Receiving', 'Staf penerimaan'], hyper: ['Receiving', 'Staf penerimaan'], mall: ['Dock office', 'Admin dok mall'], resto: ['Owner', 'Pemilik'], dc: ['Receiving, DC', 'Penerimaan DC'], back: ['Fleet office', 'Admin pool'], wh: ['Warehouse office', 'Admin gudang'], port: ['Gate clerk', 'Petugas gate'] };
const comma = (v) => (v === undefined || getLang() !== 'id' ? v : String(v).replace(/(\d)\.(\d)/g, '$1,$2')), css = (c) => '#' + new THREE.Color(...c).getHexString(), hyp = Math.hypot;
// The same shop always has the same person at the door.
export function receiver(u, back) {
  const r = new Rng(hash('who' + (back ? 'pool' : u.id))), dc = (u.kind === 'dc' || u.kind === 'wh' || u.kind === 'port') && !back, f = back || (!dc && r.chance(.55)), kit = dc ? 'worker' : f ? (r.chance(.65) || back ? 'hijab' : 'girl') : r.pick(['shirt', 'tee', 'elder']), body = look(r.int(1, 9999), kit), s = body.skin;
  return { body, name: back ? 'Mbak Nia' : r.pick(f ? WOMEN : MEN), role: ROLE[back ? 'back' : u.kind] || ROLE.super, skin: s < .82 ? '#b97f50' : s < .9 ? '#c98f60' : '#e0ab7e', top: css(body.top), hair: '#241a18', scarf: kit === 'hijab' ? css(body.extra) : false, helmet: dc ? css(body.extra) : false, voice: f ? { f: r.range(196, 238), r: 1.12 } : { f: r.range(100, 138), r: .95 } };
}
export class Handover {
  constructor(D, s) {
    Object.assign(this, { D, s, t: 0, k: 0, end: 0, shot: 'wide', since: 0, waits: [], say: 0 }); const app = D.app, tr = D.truck, u = s.u, b = u.bay, W = tr.f.wide / 2, L = tr.f.len / 2, i = D.stops.indexOf(s), seed = D.seed, next = D.stops[i + 1]; this.late = D.time > s.due; this.i = i;
    const rx = -tr.fz, rz = tr.fx, side = (u.x - b.x) * rx + (u.z - b.z) * rz > 0 ? 1 : -1, n = this.n = [rx * side, rz * side], at = this.at = (a, c) => [tr.x + tr.fx * a + n[0] * c, tr.z + tr.fz * a + n[1] * c], a0 = Math.min(L * .42 + .1, 1.9);
    this.who = receiver(u, s.back); this.me = me(app.p.id); this.you = at(a0 + .62, W + 1.62); this.they = at(a0 - .62, W + 1.7); this.M = { p: at(L * .82, W + .5), ph: 0, to: this.you }; const away = [[0, 5.4], [-2.4, 4.8], [2.4, 4.8], [-4, 2.6], [4, 2.6], [0, 2.4]].map(([f, c]) => at(a0 - .62 + f, W + 1.7 + c)).find(([x, z]) => this.free(x, z, .5)) || at(a0 - 3, W + 1.7); this.P = { p: away.slice(), ph: 0, to: this.they, home: away };
    this.dir = [tr.fx, tr.fz]; const g = nearest(b.x, b.z).e, day = new Date(); const H = this.H = D.haul; this.note = s.back ? null : H ? paperFor(H, s, i, day) : noteFor(s, seed, i, day); this.q = s.back ? null : H ? snag(H, s, i, { care: tr.care, calm: !app.p.seen.box, late: Math.max(0, D.time - s.due) }) : trouble(this.note, s, { care: tr.care, seed, i, calm: !!D.story || !app.p.seen.hand, next: next && !next.back ? next.goods : null }); app.p.seen[H ? 'box' : 'hand'] = 1; if (this.q?.k === 'seal') this.q.a = this.note.seal;
    const id = getLang() === 'id', la = 6.105 + (b.z + 666) * 5 / 110574, lo = 106.885 + (b.x - 215) * 5 / 110650; this.d = { note: this.note, date: day.toLocaleDateString(id ? 'id-ID' : 'en-GB', { day: '2-digit', month: 'short', year: 'numeric' }), from: H && s.task === 'stuff' ? u.name : H && i ? D.stops[i - 1].u.name : i && D.start?.id !== 'port' ? 'DC Tanjung' : D.start?.name || 'DC Tanjung', to: H && s.task === 'stuff' ? D.start.name : u.name, street: g?.name || u.name, plate: `B 9${100 + hash(app.p.id || 'x') % 900} QTS`, driver: app.p.name || pick(['You', 'Kamu']), who: this.who.name, geo: `${la.toFixed(4)}° ${id ? 'LS' : 'S'}, ${lo.toFixed(4)}° ${id ? 'BT' : 'E'}`, seal: this.q?.k === 'seal' ? this.q.b : null }; this.lines();
    this.props(a0, W, L); app.hud.classList.add('off'); this.talk = new Talk(app, { on: (l) => { this.say = l.who === 'you' ? 'you' : l.who === this.who ? 'they' : 'far'; } }); sfx.psst(.5); (H && !s.back ? this.gateway() : this.run()).catch((e) => { console.error(e); this.close(); });
  }
  // what the paper of a container says, and which line is the wrong one
  lines() { if (!this.H || !this.note) return; const q = this.q && this.q.k !== 'hole' ? this.q : null, w = (v) => comma(Array.isArray(v) ? pick(v) : v); this.d.rows = rowsFor(this.note, q).map(([k, a, b]) => ({ k, a: w(a), b: w(b), ok: !q || wrong[q.k] !== k })); }
  free(x, z, r) { for (const o of this.D.ground.near(x, z)) if (touch(o, x, z, r)) return false; return true; }
  // a pallet beside the truck, and somebody carrying boxes in
  props(a0, W, L) {
    const C = this.D.city, s = this.s, k = new Solid(1600), g = this.g = new THREE.Group(), r = new Rng(hash('p' + s.outlet + this.i)); if (!s.back && !this.note.box) { const [x, z] = this.at(a0 - 2.75, W + 2.1), ry = -Math.atan2(this.dir[1], this.dir[0]); k.at(x, z, ry); for (const e of [-.42, 0, .42]) k.box(1.2, .1, .1, 'wood:#a5764a', 0, .02, e); k.box(1.2, .035, 1, 'wood:#b08254', 0, .12, 0); const h = Math.max(1, Math.min(4, Math.ceil(s.cartons / 45))), dent = this.q?.k === 'dent'; for (let y = 0; y < h; y++) for (let a = 0; a < 3; a++) for (let b = 0; b < 3; b++) { if (y === h - 1 && r.chance(.3)) continue; const bad = dent && y === h - 1 && b === 2; k.box(.38, bad ? .22 : .3, .31, 'carton:#fff', -.4 + a * .4, .155 + y * .302, -.33 + b * .33, bad ? r.range(-.3, .3) : r.range(-.03, .03)); } if (dent) k.box(.38, .24, .31, 'carton:#e8d8c0', .1, .02, .95, .5); g.add(k.mesh(C.mat)); }
    if (!s.back && !this.note.box) { const b = new Solid(60); b.box(.4, .3, .32, 'carton:#fff', 0, 0, 0); this.box = b.mesh(C.mat); g.add(this.box); this.C = { p: this.at(-L - .8, W * .2), ph: 0, on: true, A: this.at(-L - .8, W * .2), B: this.P.home.slice(), body: look(this.D.seed % 811 + 40, 'worker') }; } C.scene.add(g);
  }
  wait(sec) { return new Promise((ok) => this.waits.push([this.t + sec, ok])); }
  cut(shot) { this.shot = shot; this.since = 0; }
  hush() { this.talk.close(); this.say = 0; }
  hey() { const h = this.D.app.engine.weather.hour; return pick(S.hi[h < 11 ? 0 : h < 15 ? 1 : h < 18.5 ? 2 : 3]); }
  line(p, o) { return p.map((s) => { const x = fill(s, o); return x[0].toUpperCase() + x.slice(1); }); }
  async run() {
    const { D, s, who, q, talk } = this, T = (...l) => talk.run(l); await this.wait(1.3); for (let i = 0; i < 22 && hyp(this.P.p[0] - this.they[0], this.P.p[1] - this.they[1]) > .8; i++) await this.wait(.1); if (this.gone) return; this.cut('face'); if (s.back) return this.pool();
    const n = this.note, vars = q ? { n: q.n, x: q.row && pick(q.row.name).toLowerCase(), y: q.other && pick(q.other).toLowerCase(), a: q.a ?? q.row?.note, b: q.b ?? q.row?.got } : {}, V = (p) => p && this.line(p, { ...vars, hi: this.hey() });
    if (!(await T({ who, say: V(this.late && !n.box ? S.late : S[s.u.kind] || S.super) }))) return this.skip(); this.hush(); this.cut('read'); this.paper(); await this.wait(.6);
    await this.tick(); if (this.gone) return;
    let how = null, rem = ''; if (!q) { if (!(await T({ who, say: n.box ? S.okbox : new Rng(hash('ok' + D.seed + this.i)).pick(S.ok) }))) return this.skip(); }
    else {
      const w = { say: V(S.w[q.k]) }, c = { say: S.call }, j = { say: q.k === 'seal' ? S.justbox : S.just }; if (!(await T({ who, say: V(S[q.k]), pick: [w, c, j] }))) return this.skip(); how = ['write', 'tower', 'sign'][talk.chose];
      if (how === 'sign') { if (lenient(D.seed, this.i)) { if (!(await T({ who, say: S.yes }))) return this.skip(); } else { if (!(await T({ who, say: S.no, pick: [w, c] }))) return this.skip(); how = ['write', 'tower'][talk.chose]; } }
      if (how === 'tower') { this.cut('you'); if (!(await T({ who: 'dimas', via: 'radio', say: V(S.t[q.k]) }))) return this.skip('tower'); this.cut('read'); } if (how !== 'sign') rem = pick(V((how === 'write' ? S.rw : S.rt)[q.k]));
    }
    this.hush(); this.how = how; if (rem) await this.scrawl(rem); await this.ink(rem); if (this.gone) return; await this.pod(rem);
  }
  // line by line: a tick, or a mark where the two sides differ
  async tick() { for (const tr of $$('tbody tr', this.el)) { tr.classList.add('on'); const ok = tr.dataset.ok === '1'; tr.classList.add(ok ? 'y' : 'n'); ok ? sfx.pen(.12) : sfx.clunk(); await this.wait(ok ? .42 : .8); if (this.gone) return; } }
  // ---- a container: full to a warehouse, empty to a factory, or back into the terminal ----
  async gateway() {
    const { D, s, who, q, talk, H } = this, n = this.note, g = GOODS[s.good], X = HAUL, T = (...l) => talk.run(l), vars = { hi: this.hey(), g: g && low(pick(g.n)), p: g && pick(PACK[g.pack]), n: comma(q?.n), a: comma(q?.a), b: comma(q?.b), c: comma(g?.dg?.cls) }, V = (p) => p && this.line(p, vars);
    await this.wait(1.3); for (let i = 0; i < 22 && hyp(this.P.p[0] - this.they[0], this.P.p[1] - this.they[1]) > .8; i++) await this.wait(.1); if (this.gone) return; this.cut('face'); if (!(await T({ who, say: V(this.late && X.late[n.kind] || X.hello[n.kind]) }))) return this.skip(); let rem = '';
    // three ways out; whoever checks does not always let the third one pass
    const argue = async () => {
      const [w, c, j] = X.ways[q.k].map((p) => ({ say: V(p) })); if (!(await T({ who, say: V(X.say[q.k]), pick: j ? [w, c, j] : [w, c] }))) { this.skip(); return; } let how = ['write', 'tower', 'sign'][talk.chose];
      if (how === 'sign') { if (q.k === 'vgm' || q.k === 'placard' || q.k === 'hole' || lenient(D.seed, this.i)) { if (!(await T({ who, say: X.yes }))) return void this.skip(how); } else { if (!(await T({ who, say: X.no, pick: [w, c] }))) return void this.skip(); how = ['write', 'tower'][talk.chose]; } }
      if (how === 'tower') { this.cut('you'); if (!(await T({ who: 'dimas', via: 'radio', say: V(X.tower[q.k]) }))) return void this.skip('tower'); this.cut('read'); } this.how = how; if (how !== 'sign') rem = pick(V((how === 'write' ? X.note : X.note2)[q.k])); return true;
    };
    if (n.kind === 'stuff') { if (q?.k === 'hole') { if (!(await argue())) return; if (this.how !== 'sign') { n.box = H.box = containerNo(H.owner, 100000 + hash(H.seed + 'new') % 899999); this.lines(); } } if (!(await this.works(true))) return; if (!(await T({ who, say: V(X.loaded) }))) return this.skip(this.how); }
    this.hush(); this.cut('read'); this.paper(); await this.wait(.6); await this.tick(); if (this.gone) return; if (!q || q.k === 'hole') { if (!(await T({ who, say: V(X.ok[n.kind]) }))) return this.skip(this.how); } else if (!(await argue())) return;
    this.hush(); if (rem) await this.scrawl(rem); await this.ink(rem); if (this.gone) return; await this.pod(rem, n.kind === 'strip'); if (this.gone) return; if (n.kind === 'strip' && !(await this.works(false))) return; this.close();
  }
  // most of an hour in six seconds, in the yard behind the fence
  async works(full) { const app = this.D.app; this.hush(); this.el?.remove(); this.el = null; await app.dip(true, 240); if (this.gone) return false; const W = this.W = new Works(this, this.s, full); await this.wait(.1); await app.dip(false, 320); await W.done; if (this.gone) return false; await app.dip(true, 260); W.leave(); this.W = null; this.cut('face'); app.dip(false, 320); await this.wait(.35); return !this.gone; }
  // the note on the table, with a way past all of it
  paper() { this.el?.remove(); const e = this.el = document.createElement('div'); e.className = 'desk'; e.innerHTML = doc(this.d) + `<button class="skip" data-p="skip">${pick(['Skip', 'Lewati'])}</button>`; document.body.append(e); e.addEventListener('click', (x) => { const b = x.target.closest('[data-p]'); if (!b) return; if (b.dataset.p === 'skip') this.skip(this.how); else if (b.dataset.p === 'send') this.send?.(); }); sfx.paper(); }
  async scrawl(text) { const e = $('.rem em', this.el); if (!e) return; for (let i = 0; i < text.length && !this.gone; i += 2) { e.textContent = text.slice(0, i + 2); if (i % 6 === 0) sfx.pen(.07); await this.wait(.034); } }
  async ink(rem) { const r = $('footer .r', this.el); if (!r) return; r.insertAdjacentHTML('beforeend', scribble(this.who.name)); $('b', r).textContent = this.who.name; sfx.pen(.5); await this.wait(.75); if (this.gone) return; $('.doc', this.el).insertAdjacentHTML('beforeend', stamp(this.d, rem)); await this.wait(.12); sfx.stamp(); await this.wait(.85); }
  // a photo of what stands there now, then one tap sends it
  async pod(rem, more = false) {
    this.cut('photo'); this.el.classList.add('two'); await this.wait(.15); this.el.insertAdjacentHTML('beforeend', phone(this.d, rem)); this.snap = 3; await new Promise((ok) => { this.taken = ok; this.waits.push([this.t + 1.5, ok]); }); if (this.gone) return; sfx.shutter(); $('.phone canvas', this.el)?.animate?.([{ filter: 'brightness(3.4)' }, { filter: 'none' }], { duration: 420 });
    await new Promise((ok) => { this.send = ok; this.key = (e) => { if ((e.code === 'Space' || e.code === 'Enter') && !e.repeat) { e.preventDefault(); e.stopPropagation(); ok(); } }; addEventListener('keydown', this.key, true); }); this.unkey(); if (this.gone) return; const b = $('.phone [data-p=send]', this.el); this.send = null; sfx.tap(); if (b) { b.disabled = true; b.innerHTML = `<i></i><span>${word('sending')}</span>`; } for (let k = 0; k <= 10 && !this.gone; k++) { b?.style.setProperty('--p', k * 10 + '%'); await this.wait(.07); } if (this.gone) return;
    if (b) { b.classList.add('ok'); b.innerHTML = `<span>${word('sent', { t: hhmm(this.D.app.engine.weather.hour) })}</span>`; } sfx.ok(); await this.wait(1.15); if (!more) this.close();
  }
  unkey() { if (this.key) removeEventListener('keydown', this.key, true); this.key = null; }
  // back at the yard: the signed papers go in, and what was swept under the carpet comes out
  async pool() {
    const { D, who, talk } = this, L = D.stops.filter((s) => !s.back), bad = L.find((s) => s.claim > 0); if (!(await talk.run([{ who, say: S.give }, { who, say: this.line(bad ? S.angry : L.length > 1 ? S.back : S.back1, { n: L.length, x: bad?.u.name }) }]))) return this.skip(); this.close();
  }
  skip(how) { if (this.gone) return; this.how = this.q ? how || 'write' : null; this.close(); }
  close() {
    if (this.gone) return; this.gone = true; const { D, s, q, how } = this; this.tidy(); const c = q ? (this.H ? settleHaul(q, how || 'write') : settle(q, how || 'write', worth(s))) : { cut: 0, claim: 0, sec: 0 }; if (c.lied) { this.H.lied = c.lied; this.H.over = q.n; } Object.assign(s, { q, how: q ? how || 'write' : null, care: D.truck.care, cut: c.cut, claim: c.claim, pod: !s.back, at: D.time, done: s.back ? 'ok' : this.late ? 'late' : 'ok' }); D.time += c.sec; if (!s.back) { this.late ? sfx.bad() : sfx.coin(); } D.handed(s);
  }
  tidy() { if (this.W) { this.W.leave(); this.W = null; this.D.app.dip(false, 200); } this.unkey(); this.talk.cut(); this.D.app.closeSheet(); this.el?.remove(); this.el = null; this.D.app.hud.classList.remove('off'); this.D.app.engine.stage.focus = null; }
  leave() { if (!this.gone) { this.gone = true; this.tidy(); } if (this.g) { this.D.city.scene.remove(this.g); this.g.traverse((o) => o.geometry?.dispose()); this.g = null; } }
  // ---- the scene ----
  step(dt, real) { this.W?.step(Math.min(real, .05)); this.t += real; this.since += real; for (const w of this.waits.splice(0)) if (this.t >= w[0]) w[1](); else this.waits.push(w); if (this.gone) this.end += real; }
  walk(M, to, v, dt) { const dx = to[0] - M.p[0], dz = to[1] - M.p[1], d = hyp(dx, dz); if (d < .06) return false; const s = Math.min(d, v * dt); M.p[0] += dx / d * s; M.p[1] += dz / d * s; M.ph += s / 1.45; M.ry = Math.atan2(-dz, dx); return true; }
  draw(now, dt) {
    if (this.W) return this.W.draw(now);
    const K = this.D.city.folk, P = this.D.city.life.people, you = this.you, they = this.they, y = .05, turn = (a, b) => Math.atan2(-(b[1] - a[1]), b[0] - a[0]); if (!K || (this.gone && this.end > .5)) return; const say = this.say, more = P.more ??= [];
    const mw = this.walk(this.M, this.gone ? this.at(this.D.truck.f.len * .41, this.D.truck.f.wide / 2 + .5) : you, 1.7, dt), pw = this.walk(this.P, this.gone ? this.P.home : they, 1.75, dt), me = this.M, pe = this.P;
    K.put(this.me, me.p[0], y, me.p[1], mw ? me.ry : turn(me.p, pe.p), mw ? 'walk' : this.shot === 'you' ? 'radio' : this.shot === 'photo' ? 'phone' : say === 'you' ? 'talk' : 'idle', mw ? me.ph : now * .3, { face: [0, blink(now, this.me.seed)] }); K.put(this.who.body, pe.p[0], y, pe.p[1], pw ? pe.ry : turn(pe.p, me.p), pw ? 'walk' : this.shot === 'read' || this.shot === 'photo' ? 'tablet' : say === 'they' ? 'talk' : 'idle', pw ? pe.ph : now * .24 + .4, { face: [say === 'they' ? this.talk.jaw() : 0, blink(now, this.who.body.seed)] });
    for (const p of [me.p, pe.p]) more.push({ x: p[0], z: p[1], fx: 1, fz: 0, v: 0, len: .6, wid: .7 }); const C = this.C; if (C) { const to = C.on ? C.B : C.A; if (!this.walk(C, to, C.on ? 1.05 : 1.4, dt)) C.on = !C.on; const c = Math.cos(C.ry || 0), s = -Math.sin(C.ry || 0); K.put(C.body, C.p[0], y, C.p[1], C.ry || 0, C.on ? 'carry' : 'walk', C.ph); this.box.visible = C.on; this.box.position.set(C.p[0] + c * .42, y + .86, C.p[1] + s * .42); this.box.rotation.y = C.ry || 0; more.push({ x: C.p[0], z: C.p[1], fx: c, fz: s, v: 1, len: .6, wid: .7 }); }
  }
  // where the camera stands for each shot: [forward, sideways, up] from a point, what it looks at, the lens, and how far off centre
  frame(shot) {
    const f = this.dir, n = this.n, mid = [(this.you[0] + this.they[0]) / 2, (this.you[1] + this.they[1]) / 2], go = (p, a, c, y) => [p[0] + f[0] * a + n[0] * c, y, p[1] + f[1] * a + n[1] * c], T = this.they, Y = this.you, u = Math.min(1, this.since * .05); let p, l, fov, off = 0;
    if (shot === 'wide') { p = [5.8 - u, 3, 2.4]; l = go(mid, -.7, .3, 1.05); fov = 40; p = this.stand(mid, l, p); } else if (shot === 'face') { p = this.stand(Y, l = go(T, 0, .04, 1.44), [1.32 - u * .2, .66, 1.6]); fov = 27; } else if (shot === 'read') { p = this.stand(T, l = go(T, 0, 0, 1.2), [1.6 - u * .2, 1, 1.5]); fov = 32; off = .3; } else if (shot === 'you') { p = this.stand(Y, l = go(Y, 0, .04, 1.46), [-1.7 + u * .15, .8, 1.6]); fov = 32; off = .3; } else { p = this.stand(T, l = go(T, -.75, -.3, .95), [1.15, 2.7, 1.62]); fov = 46; }
    return { p, l, fov, off };
  }
  // the nearest free spot to where the camera would like to be
  stand(o, l, [a, c, y]) { const f = this.dir, n = this.n; for (const k of [1, .75, .5, .3, .12]) for (const j of [1, .7, 1.3]) { const x = o[0] + f[0] * a * j + n[0] * c * k, z = o[1] + f[1] * a * j + n[1] * c * k; if (!this.free(x, z, .3)) continue; let ok = true; for (let i = 1; i < 6 && ok; i++) ok = this.free(lerp(l[0], x, i / 6), lerp(l[2], z, i / 6), .12); if (ok) return [x, y, z]; } return [o[0] + f[0] * a, y + .3, o[1] + f[1] * a]; }
  eye(c, dt) {
    if (this.W) return this.W.eye(c);
    const app = this.D.app, tall = c.aspect < .8; this.k = Math.max(0, Math.min(1, this.k + (this.gone ? -dt / .5 : dt / .75))); if (!this.k) return; const F = this.frame(this.shot), q = this.cam ??= new THREE.PerspectiveCamera(); q.position.set(...F.p); q.lookAt(...F.l); const d = hyp(F.p[0] - F.l[0], F.p[1] - F.l[1], F.p[2] - F.l[2]), wide = app.view.w > 900, e = q.matrix.compose(q.position, q.quaternion, q.scale).elements, o = wide && !tall ? -F.off * d * .62 : 0; if (o) q.lookAt(F.l[0] + e[0] * o, F.l[1], F.l[2] + e[2] * o); if (tall && F.off) q.lookAt(F.l[0], F.l[1] - .5, F.l[2]);
    const u = smooth(this.k); c.position.lerp(q.position, u); c.quaternion.slerp(q.quaternion, u); c.fov = lerp(c.fov, F.fov * (tall ? 1.5 : 1), u); c.near = .08; c.updateProjectionMatrix(); const M = app.engine.weather.M; if (M?.exp) app.engine.stage.r.toneMappingExposure = M.exp * lerp(1, 1 + G.uLamp.value * .5 + (this.s.u.kind === 'port' ? .22 : 0), u);               // the eye gets used to shade and to the night if (app.engine.hi) app.engine.stage.focus = this.shot === 'wide' || this.shot === 'photo' || this.gone ? null : { d, room: .5, k: .8 * u };
  }
  // right after the picture is drawn, while it is still there to copy
  after() { if (!this.snap || --this.snap) return; const c = $('.phone canvas', this.el), a = this.D.app.canvas; if (c) { const x = c.getContext('2d'), k = c.width / c.height, w = Math.min(a.width, a.height * k), h = w / k; x.drawImage(a, (a.width - w) / 2, (a.height - h) / 2, w, h, 0, 0, c.width, c.height); x.fillStyle = 'rgba(12,24,28,.62)'; x.fillRect(0, c.height - 58, c.width, 58); x.fillStyle = '#fff'; x.font = '600 24px Barlow, Arial'; x.fillText(`${this.d.date} ${hhmm(this.D.app.engine.weather.hour)}`, 14, c.height - 32); x.font = '500 19px Barlow, Arial'; x.fillText(`${this.d.street}  ${this.d.geo}`, 14, c.height - 10, c.width - 28); } this.taken?.(); }
}
