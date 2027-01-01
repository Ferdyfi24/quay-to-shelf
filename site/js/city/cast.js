// The people of the story as they walk through the city: dressed like their portraits.
import { dress } from './folk.js';
import { hash } from '../sim/rng.js';

export const BODY = { ratna: dress(12, 'hijab', '#0f7580', '#12818c'), joko: dress(44, 'worker', '#e5472a', '#ffffff'), sari: dress(7, 'office', '#f2b51d'), dimas: dress(31, 'shirt', '#25456b'), tono: dress(52, 'elder', '#2f8f58') };
// You: always the same person, in red.
export const me = (id) => dress(hash('me' + id) % 9973, 'tee', '#d63c1f');
