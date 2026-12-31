'use strict';
// Zapisane mapy: całe województwa w telefonie, na jazdę bez zasięgu. Wybiera się je na mapce.
// Kafelki leżą w osobnych pamięciach, po jednej na województwo, których sw.js nie sprząta; klucz kafelka jest bez daty wydania mapy, tak samo jak w sw.js.
const WOJ = 'gruntowki-woj-', WOJ_STAN = 'gruntowki-woj', WOJ_PAMIEC = {ds: 'dolnoslaskie', op: 'opolskie', lb: 'lubuskie', wk: 'wielkopolskie', sl: 'slaskie', ld: 'lodzkie', mp: 'malopolskie'}, WOJ_MB = {ds: 420, op: 210, lb: 300, wk: 600, sl: 310, ld: 320, mp: 350};
// kształty do mapki: granice z OpenStreetMap, uproszczone; dwie liczby to miejsce na napis
const WOJ_KSZTALT = {
  ds: ['M125 210 122 212 123 213 122 219 117 219 115 223 114 229 110 228 106 233 112 241 113 246 112 247 111 245 105 248 99 255 94 252 93 246 85 239 84 235 80 236 77 232 82 226 84 227 88 221 83 215 78 215 76 218 73 215 69 220 68 219 69 218 68 214 62 214 60 209 55 210 44 205 41 207 40 203 37 199 36 193 32 193 32 190 30 192 27 191 23 192 25 194 24 201 17 201 24 183 26 172 23 166 25 164 33 159 39 163 42 154 46 154 51 160 56 155 55 152 60 151 61 144 62 141 67 139 67 135 76 138 75 141 78 141 80 145 86 136 92 136 98 141 96 145 102 146 103 150 110 153 121 151 123 146 133 147 137 151 134 156 136 162 145 163 143 166 145 169 144 174 147 178 141 180 139 178 136 181 137 186 135 187 136 192 131 194 131 198 128 197 129 200 126 204 127 206 123 208 125 210Z', 80, 184],
  op: ['M132 243 127 243 127 239 124 239 121 235 108 230 110 228 114 229 117 219 123 218 123 213 122 212 125 210 123 208 127 206 126 204 129 200 128 197 131 198 131 194 136 192 135 187 137 186 136 181 138 178 141 180 148 178 147 182 151 184 163 179 176 183 177 185 180 181 181 186 185 187 186 190 182 195 184 197 183 202 178 206 181 209 177 212 178 218 181 219 183 222 180 224 175 223 176 228 177 230 172 228 172 232 174 244 171 244 166 247 167 248 158 250 159 254 156 258 158 262 156 261 152 264 150 264 146 261 144 255 138 251 145 247 145 241 142 239 139 243 132 243Z', 147, 221],
  lb: ['M61 143 63 141 67 139 67 135 76 138 75 141 78 141 80 145 86 136 84 129 72 128 74 121 69 122 67 120 68 117 61 113 63 110 62 103 64 94 60 90 64 89 58 76 59 71 66 69 65 64 63 63 67 60 66 47 67 42 63 42 59 46 60 47 58 51 52 52 48 49 40 54 37 53 39 57 37 59 28 62 20 58 21 61 19 61 13 75 8 74 5 77 9 80 7 83 8 86 4 93 6 100 12 104 10 113 14 116 11 128 6 134 14 145 13 154 22 158 23 166 33 159 39 163 42 154 46 154 51 160 56 155 55 152 60 151 61 143Z', 36, 104],
  wk: ['M62 105 63 110 61 113 68 117 67 120 69 122 74 121 72 128 84 129 85 136 96 139 98 142 96 145 102 146 104 151 111 153 121 151 121 147 126 146 135 149 137 153 134 156 136 162 145 162 143 166 145 169 145 176 149 178 148 183 153 184 163 178 163 172 160 173 159 167 164 164 165 159 170 162 172 158 171 145 174 142 175 133 178 131 186 133 189 126 187 123 187 116 196 115 196 107 203 107 204 104 204 102 201 102 201 97 196 93 196 95 189 97 186 91 179 86 173 88 171 83 167 87 163 85 160 84 160 82 155 83 155 80 152 80 150 76 145 76 145 75 142 78 139 71 132 73 133 69 130 67 130 65 134 65 135 55 125 51 129 40 127 39 126 35 130 34 131 31 123 24 129 16 124 12 112 14 107 4 101 6 100 13 97 16 88 16 87 18 89 23 99 29 96 32 96 35 93 34 90 39 86 39 82 48 74 49 66 47 67 59 63 63 65 64 66 69 59 71 58 76 64 89 60 90 64 93 62 105Z', 118, 100],
  sl: ['M183 282 181 274 182 272 181 271 181 268 177 269 174 266 170 266 171 267 170 268 168 265 165 264 165 262 162 263 161 262 160 259 157 257 159 254 158 250 167 248 166 247 171 244 174 244 173 243 173 239 171 237 173 235 172 232 172 228 177 230 175 224 180 224 183 222 181 219 178 218 179 215 177 214 177 212 181 209 178 205 180 205 180 203 183 202 184 197 182 195 185 194 184 191 186 190 185 187 193 186 195 187 196 184 200 187 202 190 203 189 205 191 206 191 208 193 211 191 210 189 214 188 214 191 215 192 217 191 218 194 220 199 225 198 229 202 231 202 232 201 235 202 235 205 234 204 234 207 232 209 232 208 230 208 231 211 235 211 235 212 238 213 236 216 240 217 239 219 237 218 234 223 239 224 242 228 239 229 236 231 230 230 228 233 222 233 221 236 219 236 221 239 218 239 218 241 215 244 214 244 219 246 218 248 214 249 215 249 215 251 211 252 212 254 210 253 209 257 210 257 207 258 205 259 205 265 203 265 206 266 208 265 208 270 206 272 211 272 213 278 218 278 219 281 216 284 220 286 220 289 216 293 215 295 211 295 210 297 208 303 205 304 203 303 199 305 198 297 193 296 193 294 191 285 187 284 187 283Z', 205, 224],
  ld: ['M245 177 243 178 244 180 243 182 242 186 246 187 245 193 244 194 241 192 238 188 236 194 236 197 234 198 231 202 229 202 228 200 226 200 225 198 220 199 218 194 217 191 215 192 214 191 214 188 210 189 211 191 208 193 206 191 205 191 203 189 202 190 200 187 196 184 195 187 193 186 185 188 181 186 180 181 178 182 177 185 176 183 163 180 163 172 160 173 161 169 159 167 162 166 162 164 164 164 165 159 170 162 172 158 171 154 172 150 171 147 172 145 172 143 174 142 173 138 175 137 174 136 175 135 175 133 176 134 176 131 178 131 178 133 182 132 186 133 186 130 189 126 187 123 187 116 196 115 197 112 196 111 196 107 199 106 203 106 203 105 204 104 204 102 201 102 202 97 206 97 208 95 209 97 209 95 212 93 214 96 219 96 222 99 226 101 228 103 230 101 232 103 235 101 236 102 238 99 240 100 242 102 247 104 246 108 247 110 250 110 252 113 255 114 254 117 252 119 256 123 254 124 254 126 257 125 256 127 257 127 260 125 261 126 262 125 264 126 265 129 268 129 270 133 268 134 269 134 269 139 272 140 272 144 269 145 264 142 261 144 260 146 264 152 263 156 266 155 267 159 264 160 264 162 263 162 261 166 262 168 259 169 260 172 259 175 258 173 257 174 254 173 254 177 249 178Z', 218, 153],
  mp: ['M218 239 218 241 215 244 214 244 219 246 218 248 214 249 215 249 215 251 211 252 212 254 210 253 209 257 210 257 206 258 204 262 205 265 203 266 206 266 208 265 208 270 207 272 208 271 211 272 213 278 218 279 219 281 216 284 220 286 220 290 223 292 225 300 227 300 227 304 231 305 234 304 234 311 235 313 233 318 237 319 240 316 247 320 250 310 250 311 253 308 257 308 257 304 260 304 260 305 262 305 262 303 264 303 268 306 270 303 271 304 275 303 276 306 279 307 278 308 281 308 284 312 286 311 289 307 291 307 289 303 292 302 296 304 299 300 304 302 304 298 305 298 303 294 304 292 301 291 303 288 302 284 301 283 301 280 298 279 297 278 299 276 300 276 302 275 297 272 297 270 299 270 299 267 295 267 293 264 295 260 293 258 295 257 294 256 296 255 295 254 293 253 295 252 294 252 294 247 293 245 295 245 293 244 297 240 296 237 295 239 293 237 289 240 282 240 280 243 278 242 273 248 261 249 260 247 261 245 258 243 259 242 258 240 256 239 256 237 258 237 255 232 255 229 252 227 248 228 246 226 244 227 242 225 241 226 242 228 239 229 237 231 230 230 228 233 222 233 221 236 219 236 221 239Z', 255, 276]};
let wojStan = wczytaj(WOJ_STAN, {}), wojTrwa = '', wojWybrane = 'ds';      // {województwo: {gotowe, z, ile, kiedy, dane: folder dróg}}
if (!wojStan || typeof wojStan !== 'object') wojStan = {};
// do wersji 23 był tu sam Dolny Śląsk
if ('z' in wojStan || 'gotowe' in wojStan) wojStan = {ds: wojStan};
const BEZ_DATY = /^(https:\/\/tiles\.openfreemap\.org\/planet)\/([^/]+)(\/\d+\/\d+\/\d+\.pbf)$/;
// wszystkie kafelki, które dotykają obszarów z drogami: podkład do 14, rzeźba do 12
async function listaWoj(k, wzor) {
  const w = new Set(), r = new Set(), n = [...await wezSpis()].filter(([, l]) => l.includes(k)).map(([a]) => a);
  for (const q of n) {
    const [i, j] = q.split('_').map(Number), a = i * KX, b = j * KY;
    for (let z = 6; z <= 14; z++) { const [, x0, y1] = kafelM(a, b, z).split('/').map(Number), [, x1, y0] = kafelM(a + KX - 1e-6, b + KY - 1e-6, z).split('/').map(Number); for (let x = x0; x <= x1; x++) for (let y = y0; y <= y1; y++) { w.add(z + '/' + x + '/' + y); if (z > 7 && z < 13) r.add(z + '/' + x + '/' + y); } }
  }
  const url = (u, q) => { const [z, x, y] = q.split('/'); return u.replace('{z}', z).replace('{x}', x).replace('{y}', y); };
  // najpierw ogólne kafelki, potem szczegóły, żeby przerwane pobieranie też się do czegoś nadawało
  const poz = l => [...l].sort((p, q) => parseInt(p) - parseInt(q));
  return {mapa: wzor ? [...poz(r).map(q => url(RZEZBA, q)), ...poz(w).map(q => url(wzor, q))] : [], drogi: await drogiWoj(k, n)};
}
async function drogiWoj(k, n) {
  const adr = await wezPlik(k + '/adresy.json');
  return [...['siec.bin', 'granica.json', 'wymiary.json', 'wolno.json', 'dzialki.json', 'miejsca.json', 'nazwy.json', 'adresy.json'].map(p => adresD(k + '/' + p)), ...n.map(q => adresD(`${k}/${q}.json`)), ...[...new Set(adr.map(q => q[4]))].map(q => `${DANE}${k}/a_${q}.json`)];
}
const wzorKafla = () => { const src = mapa && Object.entries(mapa.getStyle()?.sources || {}).find(([, s]) => s.type === 'vector')?.[0]; return src && mapa.getSource(src)?.tiles?.[0]; };
// drogi i adresy trafiają do pamięci danych, tak jak przy zwykłym oglądaniu mapy
const pobierzDrogi = async u => { const o = await fetch(u); if (!o.ok && o.status !== 404) throw 0; await o.arrayBuffer(); };
async function pobierzWoj(k) {
  if (wojTrwa) { wojTrwa = ''; pokazMapy(); return; }
  const wzor = wzorKafla(); if (!wzor || !window.caches) { $('mapyStan').textContent = 'Potrzebny jest zasięg. Otwórz mapę z internetem i spróbuj jeszcze raz.'; return; }
  wojTrwa = k; $('mapyStan').textContent = ''; pokazMapy(); navigator.storage?.persist?.().catch(() => {}); trzymajEkran();
  let zle = 0; const trwa = () => wojTrwa === k;
  try {
    const wolne = await navigator.storage?.estimate?.().catch(() => null); if (wolne?.quota && wolne.quota - wolne.usage < (WOJ_MB[k] + 80) * 1e6) throw new Error('miejsce');
    const c = await caches.open(WOJ + WOJ_PAMIEC[k]), jest = new Set((await c.keys()).map(q => q.url)), {mapa: l, drogi} = await listaWoj(k, wzor), klucz = u => { const m = u.match(BEZ_DATY); return m ? m[1] + m[3] : u; }, wydanie = u => u.match(BEZ_DATY)?.[2] || '';
    const brak = l.filter(u => !jest.has(klucz(u))); let zrobione = l.length - brak.length; const razem = l.length + drogi.length;
    const postep = () => { wojStan[k] = {...wojStan[k], gotowe: false, z: razem, ile: zrobione}; if (zrobione % 40 === 0) { zachowaj(WOJ_STAN, wojStan); pokazMapy(); } };
    const robotnik = async (lista, f) => { while (lista.length && trwa() && zle < 25) { const u = lista.shift(); try { await f(u); zrobione++; } catch (e) { if (e?.name === 'QuotaExceededError') throw e; zle++; lista.push(u); await new Promise(r => setTimeout(r, 1500)); } postep(); } };
    const kafel = async u => { const o = await fetch(u, {cache: 'no-store'}); if (!o.ok && o.status !== 404 && o.status !== 204) throw 0; const b = o.ok ? await o.arrayBuffer() : new ArrayBuffer(0); await c.put(klucz(u), new Response(b, {headers: {'content-type': o.headers.get('content-type') || '', 'x-wydanie': wydanie(u)}})); };
    await Promise.all([1, 2, 3].map(() => robotnik(drogi, pobierzDrogi)));
    await Promise.all([1, 2, 3, 4, 5, 6].map(() => robotnik(brak, kafel)));
    if (trwa() && !brak.length && !drogi.length) { wojStan[k] = {gotowe: true, z: razem, ile: razem, kiedy: Date.now(), dane: DANE, nazwy: true, wyd: WYDANIE[k]}; podpisz(WOJE[k] + ': mapa zapisana w telefonie', 4000); }
    $('mapyStan').textContent = zle >= 25 ? 'Zasięg jest za słaby. Reszta pobierze się, gdy dotkniesz „Pobierz dalej”.' : '';
  } catch (e) { $('mapyStan').textContent = e?.message === 'miejsce' || e?.name === 'QuotaExceededError' ? `W telefonie jest za mało wolnego miejsca. Potrzeba około ${WOJ_MB[k] + 80} MB.` : 'Nie udało się pobrać mapy. Sprawdź zasięg i spróbuj jeszcze raz.'; }
  if (trwa()) wojTrwa = ''; zachowaj(WOJ_STAN, wojStan); pokazMapy();
}
const stanWoj = k => { const s = wojStan[k] || {}; return {...s, trwa: wojTrwa === k, czesc: !s.gotowe && s.ile > 0, proc: s.z ? Math.min(99, Math.floor(s.ile / s.z * 100)) : 0}; };
function pokazMapy() {
  const k = wojWybrane, {gotowe, kiedy, trwa, czesc, proc} = stanWoj(k), ile = Object.keys(WOJE).filter(w => wojStan[w]?.gotowe).length;
  $('startMapy').lastChild.textContent = wojTrwa ? `Zapisuję ${stanWoj(wojTrwa).proc}%` : ile ? `Zapisane mapy (${ile})` : 'Zapisane mapy';
  $('mapyMapka').innerHTML = Object.entries(WOJ_KSZTALT).sort(([a], [b]) => (a === k) - (b === k)).map(([w, [d]]) => { const s = stanWoj(w); return `<path data-woj="${w}" class="${s.gotowe ? 'jest' : s.trwa || s.czesc ? 'czesc' : ''}${w === k ? ' wybrane' : ''}" d="${d}"/>`; }).join('') + Object.entries(WOJ_KSZTALT).map(([w, [, x, y]]) => `<text x="${x}" y="${y}">${WOJE[w].split(' ').map((s, i, l) => `<tspan x="${x}" dy="${i ? 13 : l.length > 1 ? -6 : 0}">${s}</tspan>`).join('')}</text>`).join('');
  $('mapyWybor').querySelectorAll('button').forEach(b => { b.setAttribute('aria-pressed', b.value === k); b.classList.toggle('jest', !!wojStan[b.value]?.gotowe); });
  $('mapyNazwa').textContent = WOJE[k];
  $('mapyOpis').textContent = gotowe ? `Zapisane ${new Date(kiedy).toLocaleDateString('pl-PL')}. Mapa, drogi, adresy i cieniowanie działają bez zasięgu.` : trwa ? `Pobieram, gotowe ${proc}%. Nie zamykaj apki i nie gaś ekranu.` : czesc ? `Pobrane w ${proc}%. Resztę możesz dokończyć w dowolnej chwili.` : `Około ${WOJ_MB[k]} MB. Najlepiej pobierać przez Wi-Fi.`;
  $('mapyPasek').hidden = !trwa && !czesc; $('mapyPasek').firstElementChild.style.width = proc + '%';
  $('mapyPobierz').hidden = !!gotowe; $('mapyPobierz').disabled = !!wojTrwa && !trwa; $('mapyPobierz').textContent = trwa ? 'Zatrzymaj' : wojTrwa ? `Poczekaj, pobieram: ${WOJE[wojTrwa]}` : czesc ? 'Pobierz dalej' : 'Pobierz'; $('mapyUsun').hidden = trwa || !gotowe && !czesc;
}
const wybierzWoj = k => { wojWybrane = k; $('mapyStan').textContent = ''; pokazMapy(); };
$('mapyWybor').replaceChildren(...Object.entries(WOJE).map(([k, n]) => { const b = document.createElement('button'); b.type = 'button'; b.value = k; b.textContent = n; b.onclick = () => wybierzWoj(k); return b; }));
$('mapyMapka').onclick = e => { const k = e.target.dataset?.woj; if (k) wybierzWoj(k); };
$('mapyPobierz').onclick = () => pobierzWoj(wojWybrane);
$('mapyUsun').onclick = async () => {
  const k = wojWybrane; if (!confirm(`Usunąć z telefonu zapisaną mapę: ${WOJE[k]}?`)) return;
  try { await caches.delete(WOJ + WOJ_PAMIEC[k]); const c = await caches.open('gruntowki-d3'); for (const q of await c.keys()) if (q.url.includes(`/${DANE}${k}/`)) await c.delete(q); } catch {}
  delete wojStan[k]; zachowaj(WOJ_STAN, wojStan); $('mapyStan').textContent = 'Usunięta.'; pokazMapy();
};
const otworzMapy = () => { $('mapyStan').textContent = ''; pokazMapy(); $('mapyOkno').showModal(); };
$('startMapy').onclick = otworzMapy; $('mapyMenu').onclick = () => { menu(false); otworzMapy(); };
// nowa wersja przyniosła nowe dane dróg: zapisane województwa dobieram w tle, sam podkład zostaje
async function odswiezDrogiWoj() {
  for (const k of Object.keys(WOJE)) {
    const s = wojStan[k]; if (!s?.gotowe || s.dane === DANE && s.nazwy && s.wyd === WYDANIE[k]) continue;
    // wersja 28.1 dołożyła tylko plik z nazwami do wyszukiwarki
    try { for (const u of s.dane === DANE && s.wyd === WYDANIE[k] ? [`${DANE}${k}/nazwy.json`] : (await listaWoj(k, null)).drogi) await pobierzDrogi(u); s.dane = DANE; s.nazwy = true; s.wyd = WYDANIE[k]; zachowaj(WOJ_STAN, wojStan); } catch { return; }
  }
}
// dopiero gdy sw.js działa, bo to on odkłada pliki w telefonie
navigator.serviceWorker?.ready.then(() => setTimeout(odswiezDrogiWoj, 15000)).catch(() => {}); addEventListener('online', () => setTimeout(odswiezDrogiWoj, 5000));
