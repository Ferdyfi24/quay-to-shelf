// Where the sun and the moon stand over Tanjung Priok on any day, at any hour. Plain numbers, so the tests can check them
// against the almanac. Angles in degrees: az runs like the map (0 = east, 90 = south, 180 = west), el is height above the horizon.
const D = Math.PI / 180;
export const PLACE = { lat: -6.135, lon: 106.89, zone: 7 };                                                            // the same point the map is drawn from
export const dayOf = (d = new Date()) => Math.round((Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()) - Date.UTC(d.getFullYear(), 0, 0)) / 864e5);
export function sun(day, hour, { lat, lon, zone } = PLACE) {
  const g = 2 * Math.PI / 365.24 * (day - 1 + (hour - 12) / 24), eq = 229.18 * (.000075 + .001868 * Math.cos(g) - .032077 * Math.sin(g) - .014615 * Math.cos(2 * g) - .040849 * Math.sin(2 * g));
  const dec = .006918 - .399912 * Math.cos(g) + .070257 * Math.sin(g) - .006758 * Math.cos(2 * g) + .000907 * Math.sin(2 * g) - .002697 * Math.cos(3 * g) + .00148 * Math.sin(3 * g);
  const h = ((hour * 60 + eq + 4 * lon - 60 * zone) / 4 - 180) * D, f = lat * D, s = Math.sin(f) * Math.sin(dec) + Math.cos(f) * Math.cos(dec) * Math.cos(h);
  return { el: Math.asin(Math.max(-1, Math.min(1, s))) / D, az: (Math.atan2(Math.sin(h), Math.cos(h) * Math.sin(f) - Math.tan(dec) * Math.cos(f)) / D + 90 + 720) % 360, up: Math.sin(h) < 0 };
}
// Sunrise and sunset as the almanac counts them: the upper edge touches the horizon, bent light included.
export function riseSet(day) { const find = (a, b) => { const up = sun(day, a).el < -.833; for (let i = 0; i < 30; i++) { const m = (a + b) / 2; (sun(day, m).el < -.833) === up ? (a = m) : (b = m); } return (a + b) / 2; }; return [find(3, 8), find(15, 21)]; }
// How much of the moon is lit: 0 new, .5 full, 1 new again. Counted from the new moon of 6 January 2000.
export const moonAge = (d = new Date()) => { const x = ((d.getTime() / 864e5 + 2440587.5 - 2451550.1) / 29.530588853) % 1; return x < 0 ? x + 1 : x; };
export const hhmm = (h) => { const m = Math.floor(((h % 24) + 24) % 24 * 60 + .001); return String(Math.floor(m / 60)).padStart(2, '0') + ':' + String(m % 60).padStart(2, '0'); };
