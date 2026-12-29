'use strict';
// Zapisane mapy: całe województwo w telefonie, na jazdę bez zasięgu. Na razie Dolny Śląsk, bo tylko dla niego są drogi.
// Kafelki leżą w osobnej pamięci, której sw.js nie sprząta; klucz kafelka jest bez daty wydania mapy, tak samo jak w sw.js.
const WOJ = 'gruntowki-woj-dolnoslaskie', WOJ_STAN = 'gruntowki-woj', WOJ_MB = 420;
let wojStan = wczytaj(WOJ_STAN, {}), wojTrwa = false;      // {gotowe, z, ile, kiedy, wydanie}
if (!wojStan || typeof wojStan !== 'object') wojStan = {};
const BEZ_DATY = /^(https:\/\/tiles\.openfreemap\.org\/planet)\/([^/]+)(\/\d+\/\d+\/\d+\.pbf)$/;
// wszystkie kafelki, które dotykają obszarów z drogami: podkład do 14, rzeźba do 12
async function listaWoj(wzor) {
  const w = new Set(), r = new Set(), n = [...await wezSpis()];
  for (const k of n) {
    const [i, j] = k.split('_').map(Number), a = i * KX, b = j * KY;
    for (let z = 6; z <= 14; z++) { const [, x0, y1] = kafelM(a, b, z).split('/').map(Number), [, x1, y0] = kafelM(a + KX - 1e-6, b + KY - 1e-6, z).split('/').map(Number); for (let x = x0; x <= x1; x++) for (let y = y0; y <= y1; y++) { w.add(z + '/' + x + '/' + y); if (z > 7 && z < 13) r.add(z + '/' + x + '/' + y); } }
  }
  const url = (u, k) => { const [z, x, y] = k.split('/'); return u.replace('{z}', z).replace('{x}', x).replace('{y}', y); };
  // najpierw ogólne kafelki, potem szczegóły, żeby przerwane pobieranie też się do czegoś nadawało
  const poz = l => [...l].sort((p, q) => parseInt(p) - parseInt(q));
  return {mapa: [...poz(r).map(k => url(RZEZBA, k)), ...poz(w).map(k => url(wzor, k))], drogi: n.flatMap(k => [DANE + k + '.json', DANE + 'a_' + k + '.json'])};
}
const wzorKafla = () => { const src = mapa && Object.entries(mapa.getStyle()?.sources || {}).find(([, s]) => s.type === 'vector')?.[0]; return src && mapa.getSource(src)?.tiles?.[0]; };
async function pobierzWoj() {
  if (wojTrwa) { wojTrwa = false; pokazMapy(); return; }
  const wzor = wzorKafla(); if (!wzor || !window.caches) { $('mapyStan').textContent = 'Potrzebny jest zasięg. Otwórz mapę z internetem i spróbuj jeszcze raz.'; return; }
  wojTrwa = true; pokazMapy(); navigator.storage?.persist?.().catch(() => {}); trzymajEkran();
  let zle = 0;
  try {
    const wolne = await navigator.storage?.estimate?.().catch(() => null); if (wolne?.quota && wolne.quota - wolne.usage < 5e8) throw new Error('miejsce');
    const c = await caches.open(WOJ), jest = new Set((await c.keys()).map(q => q.url)), {mapa: l, drogi} = await listaWoj(wzor), klucz = u => { const m = u.match(BEZ_DATY); return m ? m[1] + m[3] : u; }, wydanie = u => u.match(BEZ_DATY)?.[2] || '';
    const brak = l.filter(u => !jest.has(klucz(u))); let zrobione = l.length - brak.length; const razem = l.length + drogi.length;
    const postep = () => { wojStan = {...wojStan, gotowe: false, z: razem, ile: zrobione}; if (zrobione % 40 === 0) { zachowaj(WOJ_STAN, wojStan); pokazMapy(); } };
    const robotnik = async (lista, f) => { while (lista.length && wojTrwa && zle < 25) { const u = lista.shift(); try { await f(u); zrobione++; } catch (e) { if (e?.name === 'QuotaExceededError') throw e; zle++; lista.push(u); await new Promise(r => setTimeout(r, 1500)); } postep(); } };
    const kafel = async u => { const o = await fetch(u, {cache: 'no-store'}); if (!o.ok && o.status !== 404 && o.status !== 204) throw 0; const b = o.ok ? await o.arrayBuffer() : new ArrayBuffer(0); await c.put(klucz(u), new Response(b, {headers: {'content-type': o.headers.get('content-type') || '', 'x-wydanie': wydanie(u)}})); };
    // drogi i adresy trafiają do pamięci danych, tak jak przy zwykłym oglądaniu mapy; nie każdy obszar ma adresy
    await Promise.all([1, 2, 3].map(() => robotnik(drogi, async u => { const o = await fetch(u); if (!o.ok && o.status !== 404) throw 0; await o.arrayBuffer(); })));
    await Promise.all([1, 2, 3, 4, 5, 6].map(() => robotnik(brak, kafel)));
    if (wojTrwa && !brak.length && !drogi.length) { wojStan = {gotowe: true, z: razem, ile: razem, kiedy: Date.now()}; podpisz('Dolny Śląsk zapisany w telefonie', 4000); }
    $('mapyStan').textContent = zle >= 25 ? 'Zasięg jest za słaby. Reszta pobierze się, gdy dotkniesz „Pobierz dalej”.' : '';
  } catch (e) { $('mapyStan').textContent = e?.message === 'miejsce' || e?.name === 'QuotaExceededError' ? 'W telefonie jest za mało wolnego miejsca. Potrzeba około 500 MB.' : 'Nie udało się pobrać mapy. Sprawdź zasięg i spróbuj jeszcze raz.'; }
  wojTrwa = false; zachowaj(WOJ_STAN, wojStan); pokazMapy();
}
function pokazMapy() {
  const s = wojStan, ma = s.gotowe, czesc = !ma && s.ile > 0, proc = s.z ? Math.min(99, Math.floor(s.ile / s.z * 100)) : 0;
  $('startMapy').lastChild.textContent = ma ? 'Mapa zapisana' : wojTrwa ? `Zapisuję ${proc}%` : 'Zapisane mapy';
  $('mapyOpis').textContent = ma ? `Zapisany ${new Date(s.kiedy).toLocaleDateString('pl-PL')}. Mapa, drogi, adresy i cieniowanie działają bez zasięgu.` : wojTrwa ? `Pobieram, gotowe ${proc}%. Nie zamykaj apki i nie gaś ekranu.` : czesc ? `Pobrane w ${proc}%. Resztę możesz dokończyć w dowolnej chwili.` : `Około ${WOJ_MB} MB. Najlepiej pobierać przez Wi-Fi.`;
  $('mapyPasek').hidden = !wojTrwa && !czesc; $('mapyPasek').firstElementChild.style.width = proc + '%';
  $('mapyPobierz').hidden = ma; $('mapyPobierz').textContent = wojTrwa ? 'Zatrzymaj' : czesc ? 'Pobierz dalej' : 'Pobierz Dolny Śląsk'; $('mapyUsun').hidden = wojTrwa || !ma && !czesc;
}
$('mapyPobierz').onclick = pobierzWoj;
$('mapyUsun').onclick = async () => { if (!confirm('Usunąć zapisaną mapę Dolnego Śląska z telefonu?')) return; try { await caches.delete(WOJ); } catch {} wojStan = {}; zachowaj(WOJ_STAN, wojStan); $('mapyStan').textContent = 'Usunięta.'; pokazMapy(); };
const otworzMapy = () => { $('mapyStan').textContent = ''; pokazMapy(); $('mapyOkno').showModal(); };
$('startMapy').onclick = otworzMapy; $('mapyMenu').onclick = () => { menu(false); otworzMapy(); };
