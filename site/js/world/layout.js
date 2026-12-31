// Where everything stands. One unit is about 2.5 metres, x runs inland, z runs towards the viewer.
// The chain makes a loop: ship on the left, rail along the back, dry port and warehouse on the right, shops in front.
import { stow } from '../sim/stow.js';

const H = Math.PI / 2;
export const LAND = { x0: -42, x1: 64, z0: -46, z1: 32, sea0: -62.5 };
export const SHIP = { x: -49.6, z: -1, deck: 1.75 };
export const CRANE = { x: -37.2, bay: 3, park: [-14, -1, 12] };
export const TRACK = [-25, -28.2], WAGON = 3, PORT_X = -1, DRY_X = 43;       // first wagon at the port and at the dry port
export const LANE_Z = 4.6, SCAN = { x: -9, z: -5.4 };
export const STREET = 17.4, SHOPS = [14.5, 8, 1.5, -5];

export const shipSlot = (slot, n) => { const s = stow(slot, n); return { x: SHIP.x + (s.row - 1) * 1.16, y: SHIP.deck + s.tier * 1.03, z: SHIP.z + (s.bay - 2.5) * CRANE.bay, ry: H }; };
export const bayZ = (slot, n) => shipSlot(slot, n).z;
export const yardSlot = (i) => ({ x: (i % 2 ? -20 : -27) + ((i >> 1) % 2 ? -.35 : -1.6), y: 0, z: -9.6 + (i >> 2) * 3.05, ry: H });
export const yardLane = (i) => (i % 2 ? -20 : -27) + 1.35;
export const scanLane = (i) => ({ x: SCAN.x + (i === 1 ? 1.5 : -1.5), y: .52, z: i === 2 ? 3 : -.4, ry: H });
export const holdSlot = (i) => ({ x: SCAN.x + (i % 2 ? 1.5 : -1.5), y: .52, z: -10.6 - (i >> 1) * 3.1, ry: H });
export const drySlot = (i) => ({ x: 25.6 + (i % 6) * 3.15, y: 0, z: i < 6 ? -16.6 : -13.9, ry: 0 });
export const checkBay = (i) => ({ x: 50.4, y: 0, z: -17 + i * 4.6, ry: 0 });
export const seizedSpot = (i) => ({ x: 58.4 + (i % 2) * 1.3, y: Math.floor(i / 4) * 1.02, z: -17.5 + ((i >> 1) % 2) * 2.7, ry: H });
export const dockSlot = (i) => ({ x: 29.5 + i * 5, y: .52, z: -6.3, ry: H });
export const rackSlot = (i) => ({ x: 33 + (i % 5) * 3.3 + (Math.floor(i / 5) % 2 ? 0 : 0), y: Math.floor(i / 5) % 2 ? 1.72 : .12, z: i < 10 ? 3.4 : 8.6 });
export const stageSlot = (i) => ({ x: i % 2 ? 28.6 : 26.6, y: .02, z: 5.6 + (i >> 1) * 2.5 });
export const vanDock = (i) => ({ x: 20.6, z: 5.4 + i * 2.9 });
export const wagonX = (i) => -i * WAGON;

// Where a name tag points, and where the camera looks when you pick a station.
export const TAGS = { quay: [-40, 13.5, 4], yard: [-23.5, 6.5, -4], scan: [-9, 6.2, -5.4], rail: [12, 3.2, -26.5], dry: [33, 5, -18], check: [51, 6.2, -14.6], inbound: [34.5, 6.6, -4.6], pick: [40, 4.2, 9], van: [20.6, 3.6, 10], shops: [4, 7, 12] };
export const FOCUS = { quay: [-42, -2, 46], yard: [-23, -4, 40], scan: [-9, -6, 36], rail: [12, -24, 60], dry: [34, -17, 42], check: [50, -14, 36], inbound: [35, -3, 40], pick: [38, 8, 40], van: [16, 11, 46], shops: [5, 14, 42] };
// Where idle crew stand around, per station.
export const HOME = { quay: [-33.4, -7.5], yard: [-16, -9], dry: [30, -20.6], check: [45.6, -15], inbound: [32, -2.4], pick: [36, 13], van: [23.2, 3.4] };
