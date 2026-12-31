// Where a box sits on the ship. Slot 0 leaves first, so slots are numbered from the top of the stacks down.
export const BAYS = 6;
const ORDER = [0, 3, 1, 4, 2, 5], FILL = [[1, 0], [0, 0], [2, 0], [1, 1], [0, 1], [2, 1]];   // [row, tier], bottom up
export const bayOf = (slot) => ORDER[slot % BAYS];
export function stow(slot, n) { const layers = Math.ceil(n / BAYS), l = Math.floor(slot / BAYS), [row, tier] = FILL[layers - 1 - l]; return { bay: bayOf(slot), row, tier }; }
