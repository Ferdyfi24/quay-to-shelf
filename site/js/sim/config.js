// Every number that shapes the operation lives here.
// One tick is a tenth of a second at normal speed and 0.3 minutes on the shift clock.
export const TPS = 10, MIN_PER_TICK = .3, SHIFT = 1600;           // 1600 ticks = 160 s = 8 hours
export const S = (seconds) => Math.round(seconds * TPS);

// The seven places that need people. The scanner is automatic and the scan desk is the player.
export const STATIONS = ['quay', 'yard', 'dry', 'check', 'inbound', 'pick', 'van'];
export const ST = Object.fromEntries(STATIONS.map((s, i) => [s, i]));

export const BASE = {
  time: { quay: S(7), yard: S(6), scan: S(2.6), dry: S(4), check: S(10), inbound: S(8), pick: S(6) }, // one crew, one box
  max: [3, 4, 3, 2, 3, 4, 4],        // equipment: cranes, yard cranes, reach stackers, bays, docks, aisles, vans
  walk: S(3),                        // a crew changing stations
  yardCap: 16, crowded: .65, reshuffle: 1.4,   // over 65% full, every pick from the yard needs an extra move
  lane: 2, portals: 1, hold: 6,
  trains: 2, wagons: 5, ride: S(8), back: S(7), load: S(1.5),   // two sets shuttle, each on its own track
  dryCap: 12, truck: S(2.5), drive: S(4),
  rackCap: 20, stageCap: 8,
  drop: [S(4), S(5), S(6), S(7)],    // one way, by store
  unloadVan: S(1), vanLoad: 1,
  seq: 'fifo', fusion: false, model: 'v1',
  coldLimit: S(70),                  // off power, from ship to cold room
  labels: 3, retrain: S(14),
};

// Money, in dollars. Rough but in proportion, enough to make trade-offs bite.
export const MONEY = { onTime: 620, late: 300, spoiled: -350, fine: 900, seized: 180, crewHour: 32, train: 260, van: 28, check: 60, reshuffle: 18, overstay: 9 };

// Goods go to the shop that sells them.
export const STORES = ['grocer', 'fashion', 'home', 'garage'];
export const STORE_OF = { bottles: 0, frozen: 0, apparel: 1, shoes: 1, electronics: 2, furniture: 2, tyres: 3, motorbikes: 3, escooters: 3 };

// One improvement per shift. `kind` says what sort of change it is, `fn` edits the config.
export const UPGRADES = {
  due:    { kind: 'lean',  fn: (c) => { c.seq = 'due'; } },
  xtrain: { kind: 'people', fn: (c) => { c.walk = S(1.2); } },
  smed:   { kind: 'lean',  fn: (c) => { c.time.quay = Math.round(c.time.quay * .8); } },
  asc:    { kind: 'automation', fn: (c) => { c.time.yard = Math.round(c.time.yard * .65); c.reshuffle = 1; } },
  scan2:  { kind: 'capacity', fn: (c) => { c.portals = 2; c.lane = 3; } },
  fusion: { kind: 'ai', fn: (c) => { c.fusion = true; } },
  v2:     { kind: 'ai', fn: (c) => { c.model = 'v2'; } },
  docks:  { kind: 'lean',  fn: (c) => { c.time.inbound = Math.round(c.time.inbound * .7); } },
  slot:   { kind: 'lean',  fn: (c) => { c.time.pick = Math.round(c.time.pick * .65); } },
  milk:   { kind: 'ai', fn: (c) => { c.vanLoad = 2; } },
  long:   { kind: 'capacity', fn: (c) => { c.wagons = 8; } },
};

export function configure(upgrades = [], mods = {}) {
  const c = structuredClone(BASE);
  for (const u of upgrades) UPGRADES[u]?.fn(c);
  for (const k of Object.keys(mods)) if (k in c) c[k] = mods[k];
  return c;
}
