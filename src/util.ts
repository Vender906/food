export const uid = () => Math.random().toString(36).slice(2, 10) + Date.now().toString(36);

export const norm = (s: string) => s.trim().toLowerCase().replace(/\s+/g, ' ');

export function fmtQty(q: number): string {
  const r = Math.round(q * 100) / 100;
  return String(r).replace('.', ',');
}
