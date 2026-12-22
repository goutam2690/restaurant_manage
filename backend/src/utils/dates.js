export const startOfDay = (d = new Date()) => { const x = new Date(d); x.setHours(0, 0, 0, 0); return x; };
export const endOfDay = (d = new Date()) => { const x = new Date(d); x.setHours(23, 59, 59, 999); return x; };
export const addDays = (d, n) => { const x = new Date(d); x.setDate(x.getDate() + n); return x; };

export const parseRange = (from, to, fallbackDays = 30) => {
  const end = to ? endOfDay(new Date(to)) : endOfDay();
  const start = from ? startOfDay(new Date(from)) : startOfDay(addDays(end, -(fallbackDays - 1)));
  if (Number.isNaN(start.getTime()) || Number.isNaN(end.getTime())) return parseRange(null, null, fallbackDays);
  return { start, end };
};

const pad = (n) => String(n).padStart(2, '0');
export const dayKey = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
export const monthKey = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}`;
export const weekKey = (d) => {
  const x = startOfDay(d);
  const day = (x.getDay() + 6) % 7; // Monday = 0
  x.setDate(x.getDate() - day);
  return dayKey(x);
};
