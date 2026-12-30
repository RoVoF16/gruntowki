'use strict';
// Pogoda w okolicy (Open-Meteo), wschód i zachód słońca liczone w telefonie oraz tryb jasny i ciemny.
// Do serwisu pogodowego idzie tylko miejsce zaokrąglone do 0,05°, czyli do kilku kilometrów.
const POGODA = 'gruntowkiproba-pogoda', OKOLICA = 'gruntowkiproba-okolica', WROCLAW = [51.1, 17.05];
let okolica = wczytaj(OKOLICA, null); if (!Array.isArray(okolica) || okolica.length !== 2 || !okolica.every(Number.isFinite)) okolica = null;
let pogoda = wczytaj(POGODA, null), pogodaTrwa = false, pogodaZle = 0;
const zaokr05 = x => +(Math.round(x * 20) / 20).toFixed(2), dwie = n => String(n).padStart(2, '0'), hhmm = d => `${d.getHours()}:${dwie(d.getMinutes())}`;
const mm = x => pl(x, x > 0 && x < 10 ? 1 : 0) + ' mm';

/* ---------- słońce ---------- */
// wschód i zachód z dokładnością do paru minut; null w noc polarną, której w Polsce nie ma
function slonce(szer = (okolica || WROCLAW)[0], dl = (okolica || WROCLAW)[1], dzien = new Date()) {
  const r = Math.PI / 180, n = Math.floor(Date.UTC(dzien.getFullYear(), dzien.getMonth(), dzien.getDate()) / 864e5 - 10957.5 + .0008) + 1, j = n - dl / 360;
  const m = (357.5291 + .98560028 * j) % 360, c = 1.9148 * Math.sin(m * r) + .02 * Math.sin(2 * m * r) + .0003 * Math.sin(3 * m * r), l = (m + c + 282.9372) % 360;
  const poludnie = j + .0053 * Math.sin(m * r) - .0069 * Math.sin(2 * l * r), sd = Math.sin(l * r) * Math.sin(23.44 * r), cw = (Math.sin(-.833 * r) - Math.sin(szer * r) * sd) / (Math.cos(szer * r) * Math.cos(Math.asin(sd)));
  if (Math.abs(cw) > 1) return null;
  const w = Math.acos(cw) / r / 360, data = x => new Date((x + 10957.5) * 864e5);
  return {wschod: data(poludnie - w), zachod: data(poludnie + w)};
}

/* ---------- tryb jasny i ciemny ---------- */
const NASZE = /^(inne|wolno|drogi|trasa|minione|skret|radary|doDrogi|orto|cienie)/, FARBY = ['background-color', 'fill-color', 'fill-outline-color', 'line-color', 'text-color', 'text-halo-color'];
const farbyDnia = new Map(), farbyNocy = new Map(), pedzel = document.createElement('canvas').getContext('2d');
const ciemno = () => { if (ust.tryb !== 'auto') return ust.tryb === 'ciemny'; const s = slonce(), t = Date.now(); return !!s && (t < +s.wschod || t > +s.zachod); };
// kolor zapisany dowolnie, także w środku wyrażenia mapy, przyciemniam; to, co kolorem nie jest, zostaje
function przyciemnij(x, k) {
  if (Array.isArray(x)) return x.map((y, i) => i || typeof y !== 'string' ? przyciemnij(y, k) : y);
  if (x && typeof x === 'object') return Object.fromEntries(Object.entries(x).map(([a, b]) => [a, przyciemnij(b, k)]));
  if (typeof x !== 'string' || !/^(#|rgb|hsl)/i.test(x)) return x;
  pedzel.fillStyle = '#000'; pedzel.fillStyle = x; const c = pedzel.fillStyle, q = c[0] === '#' ? [1, 3, 5].map(i => parseInt(c.slice(i, i + 2), 16)) : c.match(/[\d.]+/g).map(Number);
  return `rgba(${q.slice(0, 3).map((v, i) => Math.round(v * k * (i === 2 ? 1.12 : 1))).join(',')},${q[3] ?? 1})`;
}
let nocNaMapie = null;
function malujMape() {
  if (!mapa?.getSource?.('drogi')) return;
  const noc = ciemno(); if (noc === nocNaMapie && !(noc && mapa.getLayer('dzialki') && !farbyDnia.has('dzialki'))) return; nocNaMapie = noc;
  for (const w of mapa.getStyle().layers) {
    if (NASZE.test(w.id)) continue;
    if (!farbyDnia.has(w.id)) {
      const d = {}, n = {}, droga = /^(road|bridge|tunnel)_/.test(w.id) && !/path|track/.test(w.id), brzeg = /casing/.test(w.id);
      for (const f of FARBY) { const x = w.paint?.[f]; if (x == null) continue; d[f] = x; n[f] = f === 'text-color' ? '#d8cbb0' : f === 'text-halo-color' ? '#1b1611' : droga ? brzeg ? '#14110d' : przyciemnij(x, 1.15) : przyciemnij(x, .27); }
      farbyDnia.set(w.id, d); farbyNocy.set(w.id, n);
    }
    for (const [f, x] of Object.entries((noc ? farbyNocy : farbyDnia).get(w.id))) mapa.setPaintProperty(w.id, f, x);
  }
  // na ciemnym tle nasze kolory muszą być jaśniejsze
  const kolor = noc ? ['#35c76c', '#ffb71a', '#ee4a35'] : [KOLORY.wolno, KOLORY.niepewna, KOLORY.zakaz];
  for (const zr of ['drogi', 'wolno']) { mapa.setPaintProperty(zr + '-brzeg', 'line-color', noc ? '#0f0c09' : '#33271a'); for (const n of ['g', 'z']) mapa.setPaintProperty(`${zr}-${n}`, 'line-color', ['match', ['get', 's'], 'wolno', kolor[0], 'niepewna', kolor[1], kolor[2]]); }
  if (mapa.getLayer('cienie')) { mapa.setPaintProperty('cienie', 'hillshade-shadow-color', noc ? '#000' : '#3d2b15'); mapa.setPaintProperty('cienie', 'hillshade-highlight-color', noc ? '#6b5d45' : '#fff1cf'); mapa.setPaintProperty('cienie', 'hillshade-accent-color', noc ? '#1b1611' : '#6b5230'); }
  if (mapa.getLayer('orto')) mapa.setPaintProperty('orto', 'raster-brightness-max', noc ? .5 : 1);
}
function zastosujTryb() { document.body.classList.toggle('noc', ciemno()); malujMape(); }
setInterval(zastosujTryb, 60000);

/* ---------- prognoza ---------- */
const NIEBO = [[0, 'Bezchmurnie', 'slonce'], [2, 'Trochę chmur', 'chmurka'], [3, 'Pochmurno', 'chmura'], [48, 'Mgła', 'mgla'], [57, 'Mżawka', 'deszcz'], [67, 'Deszcz', 'deszcz'], [77, 'Śnieg', 'snieg'], [82, 'Przelotny deszcz', 'deszcz'], [86, 'Przelotny śnieg', 'snieg'], [99, 'Burza', 'burza']];
const jakieNiebo = k => NIEBO.find(q => k <= q[0]) || NIEBO[2];
const CHMURA = '<path d="M14 33a8.500 8.500 0 0 1 0-17 11.500 11.500 0 0 1 22-1 9 9 0 0 1-1 18Z"/>', OBRAZ_NIEBA = {
  slonce: '<circle cx="24" cy="24" r="8"/><path d="M24 5v5M24 38v5M5 24h5M38 24h5M10.500 10.500l3.500 3.500M34 34l3.500 3.500M37.500 10.500 34 14M14 34l-3.500 3.500"/>', chmurka: '<path d="M30 9a8 8 0 0 1 9 9M34 3v2M44 8l-2 1.500M46 18h-2"/><path d="M13 40a8 8 0 0 1 0-16 11 11 0 0 1 21-1 8.500 8.500 0 0 1-1 17Z"/>', chmura: CHMURA.replace(/33/, '37').replace('18Z', '18Z'),
  mgla: CHMURA + '<path d="M8 39h20M34 39h6M14 45h22"/>', deszcz: CHMURA + '<path d="M15 38l-2 6M25 38l-2 6M35 38l-2 6"/>', snieg: CHMURA + '<path d="M14 40v.5M24 40v.5M34 40v.5M19 45v.5M29 45v.5" stroke-width="5"/>', burza: CHMURA + '<path d="m25 32-6 8h8l-5 7"/>'};
const obrazNieba = k => `<svg viewBox="0 0 48 48" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="3.500" stroke-linecap="round" stroke-linejoin="round">${OBRAZ_NIEBA[jakieNiebo(k)[2]]}</svg>`;
async function odswiezPogode() {
  if (ostatni) { const n = [zaokr05(ostatni.coords.latitude), zaokr05(ostatni.coords.longitude)]; if (!okolica || n[0] !== okolica[0] || n[1] !== okolica[1]) { okolica = n; zachowaj(OKOLICA, n); } }
  const [a, b] = okolica || WROCLAW, tu = `${a},${b}`;
  // co pół godziny albo po zmianie okolicy; po błędzie próbuję najwcześniej za minutę
  if (pogodaTrwa || Date.now() - pogodaZle < 60000 || pogoda?.tu === tu && Date.now() - pogoda.kiedy < 30 * 60000) return;
  pogodaTrwa = true;
  try {
    const o = await fetch(`https://api.open-meteo.com/v1/forecast?latitude=${a}&longitude=${b}&current=temperature_2m,precipitation,weather_code,wind_speed_10m,wind_gusts_10m&hourly=temperature_2m,precipitation,precipitation_probability,weather_code&daily=precipitation_sum,temperature_2m_max,temperature_2m_min,weather_code&past_days=5&forecast_days=4&timeformat=unixtime&timezone=auto`);
    if (!o.ok) throw 0; const d = await o.json(); if (!d.current || !d.hourly || !d.daily) throw 0;
    pogoda = {tu, kiedy: Date.now(), teraz: d.current, godz: d.hourly, dni: d.daily}; zachowaj(POGODA, pogoda); pogodaZle = 0;
  } catch { pogodaZle = Date.now(); } finally { pogodaTrwa = false; }
  pokazPogode();
}
// godziny od teraz, każda: {t: czas, st, mm, p: szansa, k: kod}
function godziny(ile) {
  const g = pogoda?.godz; if (!g) return [];
  const o = [], od = Date.now() - 3600e3; for (let i = 0; i < g.time.length && o.length < ile; i++) if (g.time[i] * 1000 > od) o.push({t: new Date(g.time[i] * 1000), st: g.temperature_2m[i], mm: g.precipitation[i] || 0, p: g.precipitation_probability[i] || 0, k: g.weather_code[i]});
  return o;
}
function kiedyOpad() {
  const l = godziny(24); if (!l.length) return ''; const pada = h => h.mm >= .3 || h.p >= 60 && h.mm > 0, s = h => jakieNiebo(h.k)[2] === 'snieg' || h.st < .5 ? 'Śnieg' : 'Deszcz';
  if (pada(l[0])) { const k = l.find(h => !pada(h)); return `${s(l[0])}${k ? ' do ' + k.t.getHours() + ':00' : ' cały dzień'}`; }
  const teraz = pogoda.teraz?.weather_code; if (teraz >= 51 && teraz < 95 && Date.now() - pogoda.kiedy < 36e5) return s(l[0]) === 'Śnieg' ? 'Trochę prószy' : 'Trochę kropi';
  const n = l.find(pada); if (n) return `${s(n)} ${n.t.getDate() !== new Date().getDate() ? 'jutro ' : ''}od ${n.t.getHours()}:00`;
  return l.reduce((a, h) => a + h.mm, 0) > .2 ? 'Prawie sucho' : 'Bez opadów';
}
const napadalo = () => (pogoda?.dni?.precipitation_sum || []).slice(0, 5).reduce((a, x) => a + (x || 0), 0);
// słońce nad horyzontem ze strzałką: w górę wschód, w dół zachód
const ikonaSlonca = wschod => `<svg class="slonce" viewBox="0 0 48 48" role="img" aria-label="${wschod ? 'Wschód' : 'Zachód'}" fill="none" stroke="currentColor" stroke-width="4" stroke-linecap="round" stroke-linejoin="round"><path d="M4 40h40M12 33a12 12 0 0 1 24 0M5 28l3 2M43 28l-3 2"/><path d="${wschod ? 'M24 16V4M18 10l6-6 6 6' : 'M24 4v12M18 10l6 6 6-6'}"/></svg>`;
function pokazPogode() {
  const s = slonce();
  const st = pogoda?.teraz, swieza = pogoda && Date.now() - pogoda.kiedy < 6 * 3600e3;
  $('startNiebo').innerHTML = obrazNieba(swieza ? st.weather_code : 3); $('startStopnie').textContent = swieza ? Math.round(st.temperature_2m) + '°' : '';
  $('startOpad').textContent = swieza ? kiedyOpad() : navigator.onLine === false ? 'Brak zasięgu' : 'Sprawdzam…'; $('startSlonce').innerHTML = s ? `<span>${ikonaSlonca(true)}${hhmm(s.wschod)}</span><span>${ikonaSlonca(false)}${hhmm(s.zachod)}</span>` : '';
  if (!$('pogodaOkno').open) return;
  $('pogodaBrak').hidden = !!pogoda; $('pogodaDane').hidden = !pogoda; $('pogodaDzien').innerHTML = s ? `<span>${ikonaSlonca(true)}${hhmm(s.wschod)}</span><span>${ikonaSlonca(false)}${hhmm(s.zachod)}</span>` : ''; if (!pogoda) return;
  $('pogodaTeraz').textContent = Math.round(st.temperature_2m) + '°'; $('pogodaOpad').textContent = kiedyOpad() || jakieNiebo(st.weather_code)[1]; $('pogodaNiebo').textContent = `Teraz: ${jakieNiebo(st.weather_code)[1].toLowerCase()}`;
  $('pogodaWiatr').textContent = `${Math.round(st.wind_speed_10m)} km/h, w porywach ${Math.round(st.wind_gusts_10m)}`;
  const el = (z, t, k) => { const e = document.createElement(z); if (t != null) e.textContent = t; if (k) e.className = k; return e; };
  $('pogodaGodziny').replaceChildren(...godziny(24).map(h => { const d = el('div'), i = el('i'); i.style.height = Math.max(4, h.p * .56) + 'px'; if (h.p >= 30) i.className = 'mokro'; d.append(el('span', h.p + '%'), i, el('b', Math.round(h.st) + '°'), el('span', h.mm > 0 ? pl(h.mm, 1) : '–', 'opadM'), el('span', h.t.getHours() + ':00', 'kiedy')); return d; }));
  const d = pogoda.dni, max = Math.max(5, ...d.precipitation_sum.slice(0, 5)), suma = napadalo();
  $('pogodaSuma').textContent = mm(suma) + ' w 5 dni';
  $('pogodaByle').replaceChildren(...d.time.slice(0, 5).map((t, i) => { const w = el('div'), p = el('i'), x = d.precipitation_sum[i] || 0, k = new Date(t * 1000); p.style.height = Math.max(3, x / max * 54) + 'px'; p.className = 'mokro'; w.append(el('span', pl(x, x ? 1 : 0)), p, el('span', `${k.getDate()}.${dwie(k.getMonth() + 1)}`, 'kiedy')); return w; }));
  $('pogodaBloto').textContent = suma >= 25 ? 'Napadało dużo. Na ziemnych drogach licz się z głębokim błotem.' : suma >= 8 ? 'W zagłębieniach i w lesie może stać błoto.' : 'Opadów było mało, ziemne drogi powinny być raczej suche.';
  $('pogodaDni').replaceChildren(...d.time.slice(6, 8).map((t, j) => { const i = j + 6, w = el('div'), x = d.precipitation_sum[i] || 0; w.append(el('b', j ? new Date(t * 1000).toLocaleDateString('pl-PL', {weekday: 'long'}) : 'Jutro'), el('span', `od ${Math.round(d.temperature_2m_min[i])}° do ${Math.round(d.temperature_2m_max[i])}°, ${x >= .1 ? mm(x) : 'sucho'}`)); return w; }));
  $('pogodaKiedy').textContent = `Dane: Open-Meteo, pobrane ${new Date(pogoda.kiedy).toLocaleString('pl-PL', {day: 'numeric', month: 'numeric', hour: 'numeric', minute: '2-digit'})}, ${okolica ? 'dla Twojej okolicy' : 'dla Wrocławia, bo nie znam jeszcze Twojego miejsca'}. Do serwisu idzie tylko przybliżone miejsce.`;
}
$('startPogoda').onclick = () => { $('pogodaOkno').showModal(); $('pogodaOkno').scrollTop = 0; pokazPogode(); odswiezPogode(); };
