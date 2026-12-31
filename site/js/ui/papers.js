// The papers of the trade, drawn as paper: delivery note and road waybill, with signatures, a stamp and handwriting; and the phone that
// sends the proof of delivery. Everything on them is made up for the game.
import { getLang } from '../i18n.js';
import { esc, icon } from './dom.js';
import { Rng, hash } from '../sim/rng.js';

export const pick = (p) => p[getLang() === 'id' ? 1 : 0], fill = (s, o = {}) => s.replace(/\{(\w+)\}/g, (m, k) => (o[k] ?? m));
const T = {
  sj: ['Delivery note', 'Surat jalan'], rwb: ['Road waybill', 'Road waybill (RWB)'], from: ['From', 'Dari'], to: ['To', 'Kepada'], car: ['Truck', 'Kendaraan'], drv: ['Driver', 'Sopir'], po: ['Order', 'No. pesanan'], goods: ['Goods', 'Barang'], a: ['Ordered', 'Pesanan'], b: ['On the note', 'Di surat'], c: ['Received', 'Diterima'], ctn: ['cartons', 'karton'],
  rem: ['Remarks', 'Catatan'], s1: ['Warehouse', 'Gudang'], s2: ['Driver', 'Sopir'], s3: ['Receiver', 'Penerima'], copy: ['White copy goes back to the sender', 'Lembar putih kembali ke pengirim'], three: ['The three numbers have to agree.', 'Tiga angka ini harus sama.'], box: ['Container', 'Kontainer'], seal: ['Seal', 'Segel'], kg: ['Weight', 'Berat'], cond: ['Condition', 'Kondisi'], paper: ['On the paper', 'Di surat'], seen: ['At the door', 'Di pintu'], fine: ['no dents, floor dry', 'mulus, lantai kering'], same: ['Paper and container have to agree.', 'Surat dan kontainernya harus sama.'],
  pod: ['Proof of delivery', 'POD digital'], send: ['Send POD', 'Kirim POD'], sending: ['Sending', 'Mengirim'], sent: ['In at the control tower, {t}', 'Masuk ke control tower, {t}'], rcv: ['Received by', 'Diterima oleh'], ok: ['RECEIVED', 'DITERIMA'], rem1: ['with remarks', 'dengan catatan'],
};
export const word = (k, o) => fill(pick(T[k]), o);
// A signature: loops that get smaller, and a stroke underneath. The same number always signs the same way.
export function scribble(seed) {
  const r = new Rng(hash('s' + seed)), n = r.int(5, 8), w = r.range(9, 12.5), P = []; for (let i = 0; i <= n * 14; i++) { const t = i / 14, k = 1 - t / n * .62; P.push([8 + t * w + Math.sin(t * 6.28 + r.next() * .06) * 5.4 * k, 27 - Math.cos(t * 6.28) * 14 * k * (Math.floor(t) % 3 === 1 ? .55 : 1) + Math.sin(t * 2.1) * 2.4]); }
  const y = r.range(37, 41); return `<svg class="ink" viewBox="0 0 110 48" aria-hidden="true"><path pathLength="1" d="M${P.map(([x, z]) => x.toFixed(1) + ' ' + z.toFixed(1)).join('L')}"/><path pathLength="1" class="u" d="M12 ${y.toFixed(1)}q${r.range(30, 44).toFixed(1)} ${r.range(-7, -3).toFixed(1)} ${r.range(74, 88).toFixed(1)} ${r.range(-4, 2).toFixed(1)}"/></svg>`;
}
const MARK = '<svg viewBox="0 0 40 40" width="30" height="30" aria-hidden="true"><rect width="40" height="40" rx="8" fill="#0b5963"/><path d="M9 28V16l11-6 11 6v12M9 21h22M20 10v18" fill="none" stroke="#fff" stroke-width="3" stroke-linejoin="round"/></svg>';
// d: { note, date, from, to, street, plate, driver, who }
export function doc(d) {
  const n = d.note, box = !!n.box, head = `<header>${MARK}<div><b>QTS Logistik</b><small>${esc(n.rwb)}</small></div><h3>${word(box ? 'rwb' : 'sj')}<small>${esc(box ? n.rwb : n.no)}</small></h3></header>`, meta = [['from', d.from], ['to', d.to], ['car', d.plate], ['drv', d.driver], box ? ['box', 'QTSU ' + n.box] : ['po', n.po], ['', d.date]].map(([k, v]) => `<div><dt>${k ? word(k) : pick(['Date', 'Tanggal'])}</dt><dd>${esc(v)}</dd></div>`).join('');
  const rows = box ? `<table><thead><tr><th></th><th>${word('paper')}</th><th>${word('seen')}</th></tr></thead><tbody>${[['box', 'QTSU ' + n.box, 'QTSU ' + n.box], ['seal', n.seal, d.seal || n.seal], ['kg', (n.kg / 1000).toFixed(1) + ' t', (n.kg / 1000).toFixed(1) + ' t'], ['cond', word('fine'), word('fine')]].map(([k, a, b]) => `<tr data-ok="${a === b ? 1 : 0}"><td>${word(k)}</td><td>${esc(a)}</td><td class="g"><i>${esc(b)}</i></td></tr>`).join('')}</tbody></table>` : `<table><thead><tr><th>${word('goods')}</th><th>${word('a')}</th><th>${word('b')}</th><th>${word('c')}</th></tr></thead><tbody>${n.rows.map((r) => `<tr data-ok="${r.got === r.note ? 1 : 0}"><td>${esc(pick(r.name))}</td><td>${r.order}</td><td>${r.note}</td><td class="g"><i>${r.got}</i></td></tr>`).join('')}</tbody></table>`;
  return `<section class="doc">${head}<dl>${meta}</dl>${rows}<p class="tip">${word(box ? 'same' : 'three')}</p><div class="rem"><span>${word('rem')}</span><em></em></div><footer><div><span>${word('s1')}</span>${scribble('gudang')}</div><div><span>${word('s2')}</span>${scribble(d.driver)}</div><div class="r"><span>${word('s3')}</span><b></b></div></footer><small class="copy">${word('copy')}</small></section>`;
}
export const stamp = (d, rem) => `<div class="stamp">${word('ok')}${rem ? `<small>${word('rem1')}</small>` : ''}<small>${esc(d.date)}</small><small>${esc(d.to)}</small></div>`;
export const phone = (d, rem) => `<section class="phone"><header><b>${word('pod')}</b><span>${icon('phone')}</span></header><canvas width="560" height="380"></canvas><dl><div><dt>${esc(d.note.box ? d.note.rwb : d.note.no)}</dt><dd>${esc(d.to)}</dd></div><div><dt>${word('rcv')}</dt><dd>${esc(d.who)}</dd></div><div><dt>${esc(d.street)}</dt><dd>${esc(d.geo)}</dd></div>${rem ? `<div class="n"><dt>${word('rem')}</dt><dd>${esc(rem)}</dd></div>` : ''}</dl><button class="btn t w" data-p="send">${word('send')}</button></section>`;
