// All money arithmetic is done in integer paise to avoid floating point drift.
export const toPaise = (v) => Math.round(Number(v || 0) * 100);
export const fromPaise = (p) => Math.round(p) / 100;
export const percentOf = (paise, percent) => Math.round((paise * Number(percent || 0)) / 100);
