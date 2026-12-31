// What a box can carry. The order is the order of the model's output classes, so do not reshuffle.
// tpc = tonnes per scan column (a column is 1/16 of the box), used for the weighbridge.
export const CARGO = [
  { id: 'empty',       tpc: 0 },
  { id: 'apparel',     tpc: 0.46 },
  { id: 'shoes',       tpc: 0.58 },
  { id: 'bottles',     tpc: 1.46 },
  { id: 'tyres',       tpc: 0.82 },
  { id: 'electronics', tpc: 0.66 },
  { id: 'motorbikes',  tpc: 0.72 },
  { id: 'furniture',   tpc: 0.40 },
  { id: 'frozen',      tpc: 1.52, cold: true },
  { id: 'escooters',   tpc: 0.98 },
];
export const C = Object.fromEntries(CARGO.map((c, i) => [c.id, i]));
export const TARE = 2.3; // tonnes, an empty 20 ft box
