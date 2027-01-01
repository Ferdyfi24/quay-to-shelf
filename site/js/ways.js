// The ways between the chapters, and between the jobs when you play freely. Each one is a small scene: where, at what hour, who stands
// where, what is said. modes/bridge.js films it. Lines are [who, [English, Indonesian], options]; via means radio or phone.
import { PLACE, slot } from './modes/bridge.js';
import { receiver } from './modes/handover.js';
import { DEPOT, PORT, byId } from './city/map.js';
import { sfx } from './ui/sound.js';

// from a place in the city to the terminal, over the roofs, ending where the tower looks down from
const TOWER = { p2: [204, 176, -500], l2: [172, 0, -712], fov2: 30 };
const up = (b, sec = 5.5, rise = 60) => b.cut('world', { p: [...b.pos], l: [...b.look], fov: b.cam.fov, ...TOWER, sec, up: rise });
// a truck on its way, seen from the lane beside it
const along = (of, side = -1, o = {}) => ({ k: 'truck', of, p: [11, 7.5 * side, 2.1], l: [1.5, 0, 1.9], p2: [4, 9 * side, 3.4], l2: [0, 0, 1.8], sec: 14, fov: 40, ...o });
const shopkeeper = (id) => receiver(byId[id]);

export const WAYS = {
  // ---- the first morning -------------------------------------------------------------------------
  async c1(b) {
    await b.go('quay', { hour: 6.55 }, () => { b.put('ratna', 15, .55); b.put('you', 15.2, -.55); b.put('joko', -3.4, 3.4, { clip: 'cross', face: 'you' }); b.cut('free', { p: [-9.5, -1.4, .85], l: [6, .4, 2.6], p2: [-7.5, -1, 1.15], l2: [6, .2, 2], sec: 9, fov: 40 }); });
    b.title(); const there = Promise.all([b.walk('ratna', 0, 1.1, 1.3), b.walk('you', .1, -.2, 1.3)]); there.catch(() => {}); await b.sec(2.2);
    await b.say(['ratna', ['You are the new trainee? Good. Last month half our shops ran out of stock while the goods sat right here in the port.', 'Kamu anak magang yang baru? Bagus. Bulan lalu separuh toko kita kehabisan stok, padahal barangnya ada di pelabuhan ini.'], { cam: { k: 'track', keys: ['ratna', 'you'], az: .5, d: 3.6 } }]); await there;
    await b.say(['ratna', ['Before you fix anything, learn what the work feels like. Pak Joko has a crane for you.', 'Sebelum memperbaiki apa pun, rasakan dulu kerjanya. Pak Joko sudah siapkan crane buat kamu.'], { cam: { k: 'over', q: 'you' } }], ['joko', ['Slow hands. The box swings when you stop, not when you go.', 'Tangannya pelan. Kontainer itu goyang waktu kamu berhenti, bukan waktu jalan.'], { cam: { k: 'close' }, foot: 1 }]);
    b.cut('free', { p: [-2, -3, 1.5], l: [18, 5, 10], p2: [6, -2, 9], l2: [36, 8, 33], sec: 4.2, fov: 46 }); await b.sec(3.4);
  },
  // ---- along with the last box to the warehouse ----------------------------------------------------
  async c2(b) {
    if (b.link) {
      await b.go('gate', { hour: 8.7, z: 26 }, () => { b.truck('t', 'trailer', PLACE.gate(), { box: '#2f86b8' }); const k = b.ride('t', 'port', 'dc', { v: 7 }); b.ride('t', 'port', 'dc', { v: 7, s: Math.max(4, b.passing('t', 212, -640) - 5) }); k.stop = false; b.cut('free', { p: [20, 11, 1.1], l: [-2, 3.4, 2.6], p2: [19, 10.6, 1.2], l2: [12, 3, 2], sec: 6, fov: 44 }); });
      await b.say(['joko', ['That is your last box, on that trailer. Ride along. You should see where they go.', 'Itu kontainer terakhir kamu, di atas trailer itu. Ikut aja sekalian, biar tahu barangnya ke mana.'], { via: 'radio', cam: true }]); b.ride('t', 'port', 'dc', { v: 9, s: b.passing('t', 212, -600) + 60 }); b.V.get('t').stop = false; b.lapse(9.9, 14).catch(() => {});
      await b.say(['sari', ['You are the one from the crane? I am Sari, I run the shops. Come straight to the DC. Something is off here.', 'Kamu yang dari crane ya? Aku Sari, yang ngurus toko-toko. Langsung ke DC ya, ada yang aneh di sini.'], { via: 'phone', cam: along('t') }]); await b.sec(1.4);
    }
    await b.go('dc', { hour: 'noon' }, () => { b.truck('t', 'trailer', slot(DEPOT, 3, 'trailer'), { box: '#2f86b8' }); b.put('sari', 9.4, -1.3, { clip: 'tablet' }); b.put('ratna', 9.9, -2.8, { clip: 'cross' }); b.put('you', 9.4, 6.4); b.cut('free', { p: [21, -5.5, 2.2], l: [4, 3, 2.7], p2: [18.5, -5, 1.9], l2: [6, 1.6, 2], sec: 6, fov: 42 }); });
    b.title(); await b.walk('you', 8.2, -.6, 1.75);
    await b.say(['sari', ['The system says we have 40 cartons of shoes. The shelf says we have none. Guess who the customer believes.', 'Di sistem ada 40 karton sepatu. Di raknya kosong. Tebak pelanggan percaya yang mana.'], { cam: 'over' }], ['ratna', ['It is not lost, it is in the wrong slot. Take the forklift and put four pallets exactly where the label says.', 'Bukan hilang, cuma salah slot. Bawa forklift, taruh empat palet persis sesuai labelnya.'], { cam: 'over', foot: 1 }]);
    b.cut('free', { p: [14.4, -2.6, 1.7], l: [2, -.6, 1.5], p2: [11.4, -1.6, 1.65], l2: [-4, -.2, 1.6], sec: 4, fov: 40 }); b.walk('you', -1, -.4, 1.9).catch(() => {}); b.walk('sari', .4, -1.7, 1.7).catch(() => {}); await b.sec(2.6);
  },
  // ---- the next morning, same yard -----------------------------------------------------------------
  async c3(b) {
    if (b.link) { await b.go('dc', { hour: 16.6 }, () => { b.cut('free', { p: [62, 26, 21], l: [2, 0, 3], p2: [50, 24, 17], l2: [0, 0, 3], sec: 6, fov: 42 }); }); await b.lapse(7.1, 5.2); }
    await b.go('dc', { hour: 'morning', cut: b.link }, () => { b.truck('t', 'mpv', DEPOT.docks[2], b.mine); b.put('tono', 4.4, 1.25, { clip: 'cross' }); b.put('you', 5.6, 2.35); b.put('sari', 6.6, -7.5); b.cut('free', { p: [11, 7.5, 1.9], l: [2, 0, 1.4], p2: [9.6, 6.4, 1.7], l2: [3, .4, 1.3], sec: 5, fov: 40 }); });
    b.title(); await b.walk('sari', 5.3, .2, 2.9);
    await b.say(['sari', ['Kedai Rantang opens in ten minutes and has no coffee. A café. With no coffee.', 'Kedai Rantang buka sepuluh menit lagi dan kopinya habis. Kedai kopi. Tanpa kopi.'], { cam: 'over' }], ['tono', ['The street is narrow, so leave the big truck. Take the MPV, keep left, and stop inside the yellow bay.', 'Jalannya sempit, jangan bawa truk besar. Pakai MPV, jalan di kiri, berhenti di dalam kotak kuning.'], { cam: 'over', foot: 1 }]);
    await aboard(b);
  },
  // ---- from the café over the roofs to the tower -----------------------------------------------------
  async c4(b) {
    const who = shopkeeper('Kedai Rantang'), hi = [who, ['Coffee on the counter, door open. You saved the morning.', 'Kopinya udah di meja, pintunya udah buka. Pagi ini selamat.'], { key: 'shop' }], call = ['ratna', ['You have done the crane, the forklift and the van. Now run all of them at once from the tower.', 'Crane, forklift, van, semuanya sudah kamu coba. Sekarang jalankan semuanya sekaligus dari menara.'], { via: 'phone' }];
    await b.go(PLACE.shop('Kedai Rantang'), { hour: 8.2 }, () => { b.truck('t', 'mpv', byId['Kedai Rantang'].bay, b.mine); beside(b, who); }); b.title(); await b.sec(.8); if (b.link) await b.say(hi); await b.say([...call.slice(0, 2), { ...call[2], cam: { k: 'close', s: 'you' } }]);
    up(b, 6.5, 70); await b.say(['ratna', ['Do not make every station busy. Find the one place that holds everyone up, and help that one.', 'Jangan bikin semua stasiun sibuk. Cari satu tempat yang bikin semua orang menunggu, lalu bantu yang itu.'], { via: 'phone', cam: true, foot: 1 }]); await b.land();
  },
  // ---- a night, and somebody who reads boxes ---------------------------------------------------------
  async c5(b) {
    if (b.link) { await b.go('quay', { hour: 17.1 }, () => { b.cut('world', { p: [330, 46, -930], l: [180, 8, -760], p2: [300, 40, -945], l2: [180, 10, -760], sec: 12, fov: 40 }); }); await b.say(['ratna', ['Go home. Tomorrow you meet somebody who does not lift boxes. He reads them.', 'Pulang dulu. Besok ada yang mau ketemu kamu. Dia nggak angkat kontainer, dia baca isinya.'], { via: 'radio', cam: true }]); await b.lapse(7.4, 5); }
    await scanner(b, 9.6, '#a03a2c'); b.title(); await b.sec(1.2);
    await b.say(['dimas', ['I trained a model to read the X-ray. It is fast and it is right most of the time.', 'Aku melatih model buat baca gambar X-ray. Cepat, dan kebanyakan benar.'], { cam: 'over' }], ['ratna', ['Most of the time.', 'Kebanyakan.'], { cam: 'close' }], ['dimas', ['So you set the line. Below it, the box comes to you. Set it too high and you will drown, too low and something gets past us.', 'Makanya kamu yang tentukan batasnya. Di bawah itu, kontainernya ke kamu. Ketinggian, kamu kewalahan. Kerendahan, ada yang lolos.'], { cam: 'over', foot: 1 }]); up(b, 4, 26); await b.land();
  },
  // ---- before the mall opens --------------------------------------------------------------------------
  async c6(b) {
    if (b.link) { await b.go('dc', { hour: 18.4 }, () => { b.truck('t', 'cdd', DEPOT.docks[2], b.mine); b.cut('free', { p: [34, -16, 7], l: [0, 0, 3], p2: [22, -11, 4.6], l2: [2, 0, 2.4], sec: 6, fov: 42 }); }); await b.lapse(5.1, 5); }
    await b.go('dc', { hour: 'dawn', cut: b.link }, () => { b.truck('t', 'cdd', DEPOT.docks[2], b.mine); b.put('tono', 6, 1.2, { clip: 'cross' }); b.put('you', 7.2, 2.2, { face: 'tono' }); b.cut('free', { p: [13.5, 7.5, 1.9], l: [3, 0, 1.7], p2: [12, 6.6, 1.7], l2: [4, .4, 1.5], sec: 5, fov: 40 }); });
    b.title(); await b.sec(1); await b.say(['sari', ['City Mall only takes trucks before opening. Miss the window and they send you home with the shoes.', 'City Mall cuma terima truk sebelum buka. Telat, kamu disuruh pulang bawa sepatunya.'], { via: 'phone', cam: { k: 'close', s: 'you' } }], ['tono', ['Two drops, one CDD, nine tenths full. That is a good morning. Mind the height bar.', 'Dua tujuan, satu CDD, terisi sembilan puluh persen. Itu baru pagi yang bagus. Awas portal tingginya.'], { cam: 'over', foot: 1 }]);
    await aboard(b);
  },
  // ---- on the way back the radio crackles --------------------------------------------------------------
  async c7(b) {
    if (b.link) {
      const F = PLACE.shop('Segar Fresh'); await b.go(F, { hour: 8.6 }, () => { b.truck('t', 'cdd', byId['Segar Fresh'].bay, b.mine); const k = b.ride('t', 'Segar Fresh', 'port', { v: 8, s: 30, start: byId['Segar Fresh'].bay }); k.stop = false; b.cut('truck', along('t')); });
      await b.say(['dimas', ['Bad news. E-scooters. My model has never heard of them. It says electronics, or tyres, or on a good day motorbikes.', 'Kabar buruk. Skuter listrik. Modelku belum pernah lihat. Dia bilang itu elektronik, atau ban, atau kalau lagi beruntung, motor.'], { via: 'radio', cam: true }]); await b.sec(1.6);
    }
    await scanner(b, 9.4, '#2c6e49', true); b.title(); if (!b.link) { await b.sec(1); await b.say(['dimas', ['Bad news. E-scooters. My model has never heard of them. It says electronics, or tyres, or on a good day motorbikes.', 'Kabar buruk. Skuter listrik. Modelku belum pernah lihat. Dia bilang itu elektronik, atau ban, atau kalau lagi beruntung, motor.'], { cam: 'over' }]); } else await b.walk('you', 13.2, -4.1, 2.9);
    await b.say(['dimas', ['It is not broken. The world changed and nobody told it. Label three for me and I can fix it during the shift.', 'Dia nggak rusak. Dunianya berubah dan nggak ada yang kasih tahu. Labeli tiga buat aku, nanti aku benerin di tengah shift.'], { cam: 'over', foot: 1 }]); up(b, 4, 26); await b.land();
  },
  // ---- the wind gets up ----------------------------------------------------------------------------------
  async c8(b) {
    if (b.link) { await b.go('quay', { hour: 12.4 }, () => { b.cut('world', { p: [120, 70, -560], l: [190, 6, -790], p2: [150, 34, -640], l2: [196, 14, -830], sec: 8, fov: 42 }); }); b.storm(5); await b.say(['joko', ['Leave the screens for a moment. Look outside.', 'Tinggalin dulu layarnya. Lihat ke luar.'], { via: 'radio', cam: true }]); await b.sec(2.4); }
    await b.go('quay', { hour: 13.2, rain: 1 }, () => { b.put('joko', 1, 1.2, { face: 'you', clip: 'cross' }); b.put('you', b.link ? 9 : 2.3, .1); b.cut('free', { p: [-7, -2.4, 1.4], l: [5, 1, 2.6], p2: [-5.4, -2, 1.5], l2: [5, .8, 2], sec: 6, fov: 42 }); }); b.title(); await b.walk('you', 2.3, .1, 2);
    await b.say(['joko', ['Fourteen knots and rising. The ship leaves tonight, wind or no wind.', 'Anginnya empat belas knot dan naik. Kapalnya berangkat malam ini, ada angin atau tidak.'], { cam: 'over' }], ['joko', ['Do not fight the swing. Wait for it to come to you.', 'Jangan lawan ayunannya. Tunggu dia datang ke kamu.'], { cam: 'close', foot: 1 }]);
    b.cut('free', { p: [-2, -3, 1.5], l: [18, 5, 10], p2: [6, -2, 9], l2: [36, 8, 33], sec: 4.2, fov: 46 }); await b.sec(3.2);
  },
  // ---- no train tonight ------------------------------------------------------------------------------------
  async c9(b) {
    if (b.link) { await b.go('gate', { hour: 14.6, rain: 1 }, () => { b.cut('world', { p: [262, 30, -575], l: [200, 6, -660], p2: [250, 24, -585], l2: [200, 6, -660], sec: 8, fov: 42 }); }); b.storm(4, 0); await b.lapse(17, 4.6); }
    await b.go(PLACE.port(1), { hour: 'dusk' }, () => { b.truck('t', 'trailer', PORT.docks[1], { ...b.mine, box: '#176a78' }); b.put('tono', 5.2, 1.4, { clip: 'cross' }); b.put('ratna', 6.6, .4); b.put('you', 6.4, 2.6); b.cut('free', { p: [14, 7, 1.8], l: [2, 0, 1.9], p2: [12.4, 6.2, 1.7], l2: [3, .4, 1.7], sec: 6, fov: 40 }); });
    b.title(); await b.sec(1.2); await b.say(['ratna', ['The line to the dry port is closed for repairs tonight. The container still has to be at the DC.', 'Jalur kereta ke pelabuhan kering ditutup malam ini. Kontainernya tetap harus sampai di DC.'], { cam: 'over' }], ['tono', ['It bends in the middle. Turn late, turn wide, and never brake in the corner.', 'Badannya nekuk di tengah. Beloknya telat, beloknya lebar, dan jangan pernah ngerem di tikungan.'], { cam: 'over', foot: 1 }]);
    await aboard(b);
  },
  // ---- the evening before, and everybody on the quay -------------------------------------------------------
  async c10(b) {
    if (b.link) { await b.go('dc', { hour: 19.2 }, () => { b.truck('t', 'trailer', slot(DEPOT, 2, 'trailer'), { ...b.mine, box: '#176a78' }); b.put('tono', 10.6, .6); b.put('you', 11.6, -.7); b.cut('group', { az: .7 }); }); await b.say(['tono', ['Go home, sleep. Two ships are out there, waiting for the morning.', 'Pulang, tidur. Di luar sana ada dua kapal, nunggu pagi.'], { cam: 'over' }]); await b.go('quay', { hour: 20 }, () => { b.cut('world', { p: [360, 38, -960], l: [180, 8, -800], p2: [330, 30, -950], l2: [185, 10, -800], sec: 7, fov: 42 }); }); await b.lapse(5.7, 5); }
    await b.go('quay', { hour: 6.05, cut: b.link }, () => { crew(b); b.cut('free', { p: [-10, -2, 1.2], l: [4, .6, 2.6], p2: [-8, -1.6, 1.3], l2: [4, .4, 2], sec: 7, fov: 42 }); }); b.title(); await b.sec(1.6);
    await b.say(['ratna', ['Two ships. The same morning. In the biggest sale of the year.', 'Dua kapal. Di pagi yang sama. Pas promo terbesar tahun ini.'], { cam: 'over' }], ['sari', ['If the shelves are full tonight, I am telling everyone it was you.', 'Kalau malam ini raknya penuh, aku bakal bilang ke semua orang itu kerjaan kamu.'], { cam: 'close' }], ['ratna', ['You know every job on this quay. That is why I am giving you the tower.', 'Kamu kenal semua kerjaan di dermaga ini. Makanya menaranya aku kasih ke kamu.'], { cam: 'over', foot: 1 }]); up(b, 5, 40); await b.land();
  },
  // ---- the last evening ---------------------------------------------------------------------------------------
  async end(b) {
    await b.go('quay', { hour: 17.35 }, () => { crew(b); b.cut('free', { p: [11, -2, 1.3], l: [0, .3, 1.9], p2: [9, -1.6, 1.4], l2: [0, .2, 1.6], sec: 7, fov: 42 }); }); await b.sec(1.6);
    await b.say(['ratna', ['Full shelves in every shop. The company wants a head of operations excellence. I gave them your name.', 'Rak penuh di semua toko. Perusahaan cari kepala operations excellence. Aku kasih nama kamu.'], { cam: 'over' }], ['joko', ['Twenty-four years I have waited for somebody who asks why the box is late, not who was slow.', 'Dua puluh empat tahun aku nunggu orang yang nanyanya kenapa telat, bukan siapa yang lambat.'], { cam: 'close' }]);
    b.speaker = null; for (const k of ['ratna', 'joko', 'sari', 'dimas', 'tono']) { const a = b.A.get(k); a.clip = 'wave'; a.face = 'cam'; } b.cut('free', { p: [7.5, -1.4, 1.5], l: [0, .2, 1.6], p2: [-16, -70, 47], l2: [-64, 12, 9], sec: 10, fov: 44 }); b.title(); await b.land();
  },

  // ---- playing freely: one job leads to the next. The hour and the weather stay as they are ------------------------------
  // from the crane to the road
  async box(b) {
    await b.go(PLACE.port(1), {}, () => { b.truck('t', 'trailer', PORT.docks[1], b.mine); b.put('tono', 5.2, 1.4, { clip: 'cross' }); b.put('you', 7.6, 3.4); b.cut('free', { p: [14, 7, 1.8], l: [2, 0, 1.9], p2: [12.4, 6.2, 1.7], l2: [3, .4, 1.7], sec: 6, fov: 40 }); }); await b.walk('you', 6.4, 2.5, 1.6);
    await b.say(['tono', ['Your boxes are out. This one goes to the DC. Want to drive it yourself?', 'Kontainermu udah turun. Yang ini ke DC. Mau bawa sendiri?'], { cam: 'over', pick: [{ say: ['I drive', 'Aku yang nyetir'] }, { say: ['You drive, I come along', 'Pak Tono aja, aku ikut'] }] }]); if (b.talk.chose !== 1) return aboard(b);
    b.onto = 'fork'; await b.go('gate', { z: 60 }, () => { b.truck('t', 'trailer', PLACE.gate(), b.mine); b.ride('t', 'port', 'dc', { v: 9 }); b.ride('t', 'port', 'dc', { v: 9, s: b.passing('t', 212, -600) + 60 }); b.V.get('t').stop = false; b.cut('truck', along('t')); }); b.lapse((b.app.engine.weather.hour + .7) % 24, 9).catch(() => {});
    await b.say(['tono', ['Forty minutes on a good day. On a bad day you learn all the songs on the radio.', 'Kalau lancar empat puluh menit. Kalau macet, hafal semua lagu di radio.'], { cam: true }]); await b.sec(1.4); await arrive(b);
  },
  // the trailer has reached the warehouse
  async shelf(b) { await arrive(b); },
  // from the racks to the shops
  async shops(b) {
    await b.go('dc', {}, () => { b.truck('t', 'cde', DEPOT.docks[2], b.mine); b.put('sari', 6.8, .9, { clip: 'tablet' }); b.put('you', -.5, 4.6); b.cut('free', { p: [15, 7, 2], l: [2, 1, 1.9], p2: [13.4, 6.4, 1.8], l2: [3, 1, 1.7], sec: 6, fov: 40 }); }); await b.walk('you', 5.9, 2.3, 1.9);
    await b.say(['sari', ['Everything in its place. Now the shops are waiting. Pick a truck, I get the goods ready.', 'Semua udah di tempatnya. Sekarang toko-toko yang nunggu. Pilih truknya, aku siapin barangnya.'], { cam: 'over' }]);
  },
  // from the road up to the tower
  async desk(b) {
    await b.go('gate', { z: 60 }, () => { b.truck('t', 'cde', PLACE.gate(), b.mine); const k = b.ride('t', 'dc', 'port', { v: 9 }); k.s = Math.max(20, b.passing('t', 212, -600) - 190); k.stop = false; b.cut('truck', along('t')); });
    await b.say(['dimas', ['All your PODs are in. If you have a moment, come up to the tower. The phones never stop here.', 'POD-nya udah masuk semua. Kalau sempat, naik ke menara ya. Di sini telepon bunyi terus.'], { via: 'radio', cam: true }]); up(b, 5.5, 40); await b.land();
  },
  // from the tower down to the quay
  async ship(b) {
    await b.go('quay', {}, () => { b.put('joko', 1, 1.2, { face: 'you', clip: 'cross' }); b.put('you', 9, .1); b.cut('free', { p: [-7, -2.4, 1.4], l: [5, 1, 2.6], p2: [-5.4, -2, 1.5], l2: [5, .8, 2], sec: 6, fov: 42 }); }); await b.walk('you', 2.3, .1, 2.1);
    await b.say(['joko', ['The next ship is in, and I am one operator short. Hands still steady?', 'Kapal berikutnya udah sandar, operatorku kurang satu. Tanganmu masih stabil?'], { cam: 'over' }]); b.cut('free', { p: [-2, -3, 1.5], l: [18, 5, 10], p2: [6, -2, 9], l2: [36, 8, 33], sec: 4, fov: 46 }); await b.sec(3);
  },
};
// at the warehouse: the trailer at its dock, and somebody who is short of hands
async function arrive(b) {
  await b.go('dc', {}, () => { b.truck('t', 'trailer', slot(DEPOT, 3, 'trailer'), b.mine); b.put('sari', 9.4, -1.3, { clip: 'tablet' }); b.put('you', 9.4, 6.4); b.cut('free', { p: [21, -5.5, 2.2], l: [4, 3, 2.7], p2: [18.5, -5, 1.9], l2: [6, 1.6, 2], sec: 6, fov: 42 }); }); await b.walk('you', 8.2, -.2, 1.9);
  await b.say(['sari', ['Right on time. Six pallets, and one forklift driver short. Give us a hand?', 'Pas banget. Enam palet, tapi orang forklift kurang satu. Bantuin ya?'], { cam: 'over' }]); b.cut('free', { p: [14.4, -2.6, 1.7], l: [2, -.6, 1.5], p2: [11.4, -1.6, 1.65], l2: [-4, -.2, 1.6], sec: 4, fov: 40 }); b.walk('you', -1, -.4, 1.9).catch(() => {}); b.walk('sari', .4, -1.7, 1.7).catch(() => {}); await b.sec(2.6);
}
// round the front of the truck to the driver's door, on the right. The drive takes the picture over from here.
async function aboard(b) {
  const k = b.V.get('t'), h = k.f.len / 2, far = k.tow ? 3.4 : k.f.len > 6 ? 1.6 : 0, w = k.tow ? -1 : 1; b.speaker = null; for (const q of [...b.A.keys()]) if (q !== 'you') b.A.delete(q); Object.assign(b.A.get('you'), { x: b.P(h + 1.3, .9)[0], z: b.P(h + 1.3, .9)[1], new: true }); b.cut('truck', { of: 't', p: [h + 5.4 + far, 3.9 * w, 1.45], l: [h * .3, .1, 1.2 + far * .12], p2: [h + 4.7 + far, 3.7 * w, 1.55], l2: [h * .25, .1, 1.2 + far * .12], sec: 3.4, fov: 40 });
  await b.walk('you', h + .8, -k.f.wide / 2 - .3, 1.7); await b.walk('you', h - 1, -k.f.wide / 2 - .45, 1.7); b.A.delete('you'); sfx.clunk(); k.on = true; await b.sec(.8); b.match = { p: [...b.pos], l: [...b.look], fov: b.cam.fov };
}
// you and somebody from the shop beside the truck
function beside(b, who) { const k = b.V.get('t'), F = b.F, u = byId['Kedai Rantang'], s = (u.x - F.x) * F.fz - (u.z - F.z) * F.fx > 0 ? 1 : -1; b.put('you', .9, s * (k.f.wide / 2 + 1.1)); b.put('shop', -.3, s * (k.f.wide / 2 + 1.5), { who, body: who.body }); b.side = -s; b.cut('group', { s: 'you', az: .8, d: 4.4 }); }
// Dimas at the X-ray portal, with a box on its way through
async function scanner(b, hour, box, late) { await b.go('scan', { hour }, () => { b.truck('t', 'trailer', { x: 276, z: -676, ry: 0 }, { box }); b.put('dimas', 14.6, -4.6, { clip: 'tablet' }); if (!late) b.put('ratna', 15.4, -5.9, { clip: 'cross' }); b.put('you', late && b.link ? 21 : 13.2, late && b.link ? -7 : -5.7); b.cut('free', { p: [24, -9, 1.7], l: [8, -3, 2.6], p2: [21.5, -8.4, 1.6], l2: [9, -3.4, 2.2], sec: 6, fov: 42 }); }); }
// everybody, in a half circle around you
function crew(b) { b.put('you', 1.4, 0); b.put('ratna', 0, .5, { clip: 'cross' }); b.put('sari', .1, -.65); b.put('joko', -.8, 1.5, { clip: 'cross' }); b.put('dimas', -.7, -1.7, { clip: 'tablet' }); b.put('tono', -1.5, -.4); }
