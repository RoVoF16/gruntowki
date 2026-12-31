'use strict';
// Zapis jazdy: rusza sam, gdy auto jedzie, a na koniec pokazuje podsumowanie. Ślad i liczby są przy przejeździe w historii: w telefonie i w kopii na koncie.
// jazdaZ: {od, ost: czasy, p: [x, y, …] ×100000, m: metry, s: sekundy w ruchu, vmax, grunt: metry gruntówkami, wzn: metry w górę, h: ostatnia wysokość, celN}
const JAZDA = 'gruntowkiproba-jazda', PRZERWA = 30 * 60000;
let jazdaZ = wczytaj(JAZDA, null), jadeOd = 0, zapisanaZ = 0, gruntPrzed = grunt, doPodsumowania = false, pytamPrzerwa = false;
if (!jazdaZ || !Array.isArray(jazdaZ.p) || !Number.isFinite(jazdaZ.m) || !Number.isFinite(jazdaZ.ost)) jazdaZ = null;
const nowaJazda = t => ({od: t, ost: t, p: [], m: 0, s: 0, vmax: 0, grunt: 0, wzn: 0, h: null});
const zachowajJazde = () => { zapisanaZ = Date.now(); if (jazdaZ) zachowaj(JAZDA, jazdaZ); else try { localStorage.removeItem(JAZDA); } catch {} };
function zapisujJazde(c, v, teraz) {
  if (!ust.zapisJazdy || c.accuracy > 40) return;
  jadeOd = v > 2.5 ? jadeOd || teraz : v < 1 ? 0 : jadeOd;
  // po długim postoju pytam, zanim dopiszę nowy kawałek
  if (jazdaZ && teraz - jazdaZ.ost > PRZERWA && jazdaZ.m > 1000) {
    if (!jadeOd || teraz - jadeOd < 8000 || pytamPrzerwa || !$('karta').hidden) return; pytamPrzerwa = true;
    karta('Jedziesz dalej po dłuższym postoju. To była przerwa?', 'Przerwa', () => { pytamPrzerwa = false; if (jazdaZ) jazdaZ.ost = Date.now(); }, 'Nowa jazda', () => { pytamPrzerwa = false; zapiszJazde(); jazdaZ = nowaJazda(Date.now()); gruntPrzed = grunt; }, 0); return;
  }
  if (!jazdaZ) { if (!jadeOd || teraz - jadeOd < 8000) return; jazdaZ = nowaJazda(teraz); gruntPrzed = grunt; }
  const j = jazdaZ, x = Math.round(c.longitude * 1e5), y = Math.round(c.latitude * 1e5), n = j.p.length, d = n ? metrow([x / 1e5, y / 1e5], [j.p[n - 2] / 1e5, j.p[n - 1] / 1e5]) : Infinity;
  const dt = Math.min(5, (teraz - (j.tik || teraz)) / 1000); j.tik = teraz;
  if (v > 1) { j.s += dt; j.ost = teraz; if (v < 70) j.vmax = Math.max(j.vmax, v); }
  if (d >= Math.max(15, c.accuracy * .8)) { if (n && d < 3000) j.m += d; j.p.push(x, y); j.grunt += grunt - gruntPrzed; gruntPrzed = grunt; }
  if (teraz - zapisanaZ > 20000) zachowajJazde();
  if (doPodsumowania && v < 1) podsumujJazde();
}
// drobnych falowań modelu terenu nie wliczam do wzniosu
function wysokoscJazdy(h) { const j = jazdaZ; if (!j) return; if (j.h == null || h < j.h) j.h = h; else if (h - j.h > 4) { j.wzn += h - j.h; j.h = h; } }
const koniecJazdy = () => { if (!jazdaZ || jazdaZ.m < 1000) return; if (srednia < 1) podsumujJazde(); else doPodsumowania = true; };
function rysujSlad(p) {
  const x = p.filter((_, i) => !(i % 2)), y = p.filter((_, i) => i % 2); if (x.length < 2) return '';
  const a = Math.min(...x), b = Math.min(...y), sx = (Math.max(...x) - a) * .63 || 1, sy = Math.max(...y) - b || 1, k = Math.min(280 / sx, 110 / sy), dx = (300 - sx * k) / 2, dy = (130 - sy * k) / 2;
  const q = x.map((v, i) => `${(dx + (v - a) * .63 * k).toFixed(1)} ${(130 - dy - (y[i] - b) * k).toFixed(1)}`);
  return `<svg viewBox="0 0 300 130" aria-hidden="true" fill="none" stroke-linejoin="round" stroke-linecap="round"><path d="M${q.join('L')}" stroke="#ff5a1f" stroke-width="4"/><circle cx="${q[0].split(' ')[0]}" cy="${q[0].split(' ')[1]}" r="5" fill="#fbf7ef"/><circle cx="${q.at(-1).split(' ')[0]}" cy="${q.at(-1).split(' ')[1]}" r="6" fill="#ffc247"/></svg>`;
}
const czasJ = s => s < 3600 ? `${Math.max(1, Math.round(s / 60))} min` : `${Math.floor(s / 3600)} h ${String(Math.round(s % 3600 / 60)).padStart(2, '0')} min`;
const liczbyJazdy = j => [[pl(j.m / 1000, 1) + ' km', 'przejechane'], [czasJ(j.s), 'w ruchu'], [Math.round(j.m / Math.max(j.s, 1) * 3.6) + ' km/h', 'średnio'], [Math.round(j.vmax * 3.6) + ' km/h', 'najszybciej'], [pl(Math.min(j.grunt, j.m) / 1000, 1) + ' km', 'gruntówkami'], [Math.round(j.wzn) + ' m', 'w górę'], ...(paliwoNa(j.m) ? [[paliwoNa(j.m).litry, 'spalone, mniej więcej'], [paliwoNa(j.m).zl, 'koszt paliwa']] : [])];
const kafelkiJazdy = j => liczbyJazdy(j).map(([a, b]) => { const d = document.createElement('div'), x = document.createElement('b'), y = document.createElement('span'); x.textContent = a; y.textContent = b; d.append(x, y); return d; });
function podsumujJazde() {
  if (!jazdaZ || $('jazdaOkno').open) return; doPodsumowania = false; zachowajJazde();
  $('jazdaSlad').innerHTML = rysujSlad(jazdaZ.p); $('jazdaLiczby').replaceChildren(...kafelkiJazdy(jazdaZ)); $('jazdaOkno').showModal();
}
// ślad do historii: rzadsze punkty, tam gdzie droga idzie prosto
function rzadszySlad(p) {
  const q = []; for (let i = 0; i < p.length; i += 2) q.push([p[i], p[i + 1]]); if (q.length < 3) return p;
  const ok = new Set([0, q.length - 1]), st = [[0, q.length - 1]];
  while (st.length) { const [a, b] = st.pop(), dx = (q[b][0] - q[a][0]) * .69, dy = (q[b][1] - q[a][1]) * 1.11, d2 = dx * dx + dy * dy; let m = 0, k = -1; for (let i = a + 1; i < b; i++) { const ax = (q[i][0] - q[a][0]) * .69, ay = (q[i][1] - q[a][1]) * 1.11, t = d2 ? Math.max(0, Math.min(1, (ax * dx + ay * dy) / d2)) : 0, d = Math.hypot(ax - t * dx, ay - t * dy); if (d > m) { m = d; k = i; } } if (m > 12) { ok.add(k); st.push([a, k], [k, b]); } }
  return [...ok].sort((a, b) => a - b).flatMap(i => q[i]);
}
// przejazd z trasą ma już wpis w historii, więc dokładam mu ślad; jazda bez trasy dostaje własny
function zapiszJazde() {
  const j = jazdaZ; if (!j || j.m < 500) return; const slad = rzadszySlad(j.p), dane = {m: Math.round(j.m), s: Math.round(j.s), vmax: +j.vmax.toFixed(1), grunt: Math.round(j.grunt), wzn: Math.round(j.wzn), slad}, l = historia;
  const o = historia.findLast(t => t.kiedy >= j.od - 20 * 60000 && !t.jazda); let t = o;
  if (o) o.jazda = dane;
  else {
    const n = slad.length, cel = [slad[n - 2] / 1e5, slad[n - 1] / 1e5]; t = {id: Date.now().toString(36) + 'j', n: 'Przejazd', kiedy: j.od, start: [slad[0] / 1e5, slad[1] / 1e5], cele: [cel], cel: plan.cel, niepewne: plan.niepewne, powrot: '', wariant: '', metry: dane.m, udzial: Math.min(100, dane.grunt / dane.m * 100), sekundy: dane.s, linia: [], jazda: dane};
    historia = [...historia, t].slice(-ILE_HISTORII); nazwijCel(t, zachowajHistorie);
  }
  if (!zachowajHistorie()) { if (o) delete o.jazda; historia = l; zachowajHistorie(); podpisz('Pamięć telefonu jest pełna. Wyczyść historię', 5000); }
}
const zamknijJazde = () => { jazdaZ = null; jadeOd = 0; zachowajJazde(); $('jazdaOkno').close(); };
$('jazdaZapisz').onclick = () => { zapiszJazde(); zamknijJazde(); podpisz('Jazda zapisana w historii', 3000); };
$('jazdaUsun').onclick = () => { zamknijJazde(); podpisz('Zapis jazdy usunięty'); };
$('jazdaMenu').onclick = () => { menu(false); if (jazdaZ && jazdaZ.m >= 100) podsumujJazde(); else podpisz('Zapis ruszy sam, gdy pojedziesz', 3000); };
// apka zamknięta w trakcie jazdy: po powrocie następnego dnia podsumowanie czeka
setTimeout(() => { if (jazdaZ && Date.now() - jazdaZ.ost > PRZERWA) { if (jazdaZ.m < 1000) { jazdaZ = null; zachowajJazde(); } else if (naStarcie() && !document.querySelector('dialog[open]')) podsumujJazde(); } }, 1500);
addEventListener('pagehide', () => { if (jazdaZ) zachowajJazde(); });

/* ---------- ślad na mapie ---------- */
function pokazSlad(t) {
  if (!mapa || !t.jazda?.slad) return; $('trasyDialog').close(); if (naStarcie()) zamknijStart(); if (plan.otwarty) otworzPlan(false); schowajPodglad();
  const l = []; for (let i = 0; i < t.jazda.slad.length; i += 2) l.push([t.jazda.slad[i] / 1e5, t.jazda.slad[i + 1] / 1e5]);
  const dane = {type: 'Feature', properties: {}, geometry: {type: 'LineString', coordinates: l}};
  if (mapa.getSource('slad')) mapa.getSource('slad').setData(dane); else { mapa.addSource('slad', {type: 'geojson', data: dane}); const u = {'line-cap': 'round', 'line-join': 'round'}; mapa.addLayer({id: 'slad-obrys', type: 'line', source: 'slad', layout: u, paint: {'line-color': '#fff', 'line-width': 9}}); mapa.addLayer({id: 'slad-linia', type: 'line', source: 'slad', layout: u, paint: {'line-color': '#ff5a1f', 'line-width': 5}}); }
  const x = l.map(p => p[0]), y = l.map(p => p[1]); sledz = false; $('wroc').setAttribute('aria-pressed', false); ustawTryb('polnoc');
  mapa.fitBounds([[Math.min(...x), Math.min(...y)], [Math.max(...x), Math.max(...y)]], {padding: margines(), bearing: 0, maxZoom: 16, duration: 700});
  $('podgladNazwa').textContent = 'Ślad: ' + t.n; $('podgladJedz').hidden = true; $('podglad').hidden = false; document.body.classList.add('podglada');
}

/* ---------- pozycja SMS-em ---------- */
// powód stoi na początku, żeby było go widać już w powiadomieniu
$('smsMenu').onclick = () => { if (!ostatni) { podpisz('Najpierw włącz GPS'); return; } menu(false); $('smsOkno').showModal(); };
document.querySelectorAll('#smsPowody button').forEach(b => { b.onclick = () => {
  $('smsOkno').close(); if (!ostatni) return; const c = ostatni.coords, p = `${c.latitude.toFixed(5)}, ${c.longitude.toFixed(5)}`;
  const t = `${b.value || 'Jestem tutaj'}: ${p} (dokładność ${Math.round(c.accuracy)} m). Mapa: https://www.google.com/maps?q=${p.replace(' ', '')}`; location.href = `sms:${IPHONE ? '&' : '?'}body=${encodeURIComponent(t)}`;
}; });
