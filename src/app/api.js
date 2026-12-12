// Ticketing API. DEMO mode keeps everything in the browser (localStorage).
// For production set window.MILLIY_API = 'https://api.example.uz' and implement these endpoints:
//   GET  /matches/:id/sold            -> { sold: number[] }           seat indices already sold/held
//   POST /orders  {matchId, seats, buyer, method} -> { orderId, payUrl } payUrl = Payme/Click checkout
//   GET  /orders/:id                  -> { status: 'paid'|'pending'|'failed', tickets: [{seat, code}] }
const BASE = typeof window !== 'undefined' ? window.MILLIY_API : null;
const key = (m) => `milliy-sold-v2-${m}`; // v2: 54-sector layout

export const DEMO = !BASE;

export async function fetchSold(matchId) {
  if (BASE) { const r = await fetch(`${BASE}/matches/${matchId}/sold`); return (await r.json()).sold; }
  try { return JSON.parse(localStorage.getItem(key(matchId)) || '[]'); } catch { return []; }
}

export async function createOrder({ matchId, seats, buyer, method }) {
  if (BASE) {
    const r = await fetch(`${BASE}/orders`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ matchId, seats, buyer, method }) });
    return r.json();
  }
  await new Promise((r) => setTimeout(r, 1600));
  const sold = new Set(await fetchSold(matchId));
  for (const s of seats) {
    if (sold.has(s.index)) throw new Error('Seat already sold');
    sold.add(s.index);
  }
  localStorage.setItem(key(matchId), JSON.stringify([...sold]));
  const orderId = 'MS-' + Date.now().toString(36).toUpperCase();
  return {
    orderId, status: 'paid',
    tickets: seats.map((s, i) => ({ ...s, code: `${orderId}-${i + 1}-${(s.index * 2654435761 >>> 0).toString(36).toUpperCase()}` })),
  };
}
