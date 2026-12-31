// The seven shifts and the daily one, ready to play without a browser.
import { LEVELS, dailyLevel, makeScenario, attachScans } from '../../site/js/sim/levels.js';
import { loadModel, scan } from '../../site/js/ai/model.js';
import v1 from '../../site/js/ai/model-v1.js';
import v2 from '../../site/js/ai/model-v2.js';

export const models = { v1: loadModel(v1), v2: loadModel(v2) };
const level = (id) => (/^\d/.test(id) ? dailyLevel(id) : LEVELS.find((l) => l.id === id));
export function shift(id) { const L = level(id), i = LEVELS.indexOf(L), upgrades = L.upgrades || LEVELS.slice(0, Math.max(0, i)).map((l) => l.offer[0]); return { level: L, scn: attachScans(makeScenario(L, upgrades), models, scan) }; }
