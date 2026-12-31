'use strict';
// Kiedy z mapy znika błoto, kałuża i śnieg. Liczę to raz dziennie z pogody w miejscu zgłoszenia (Open-Meteo), z pełnych dni po zgłoszeniu albo po ostatnim „Nadal jest”.
// Do serwisu idzie tylko miejsce zaokrąglone do 0,05°, czyli do kilku kilometrów. Dopóki nie znam pogody, zgłoszenie zostaje na mapie.
const SCHNIE = 'gruntowkiproba-schnie', ZNIKA = ['bloto', 'kaluza', 'snieg'];
// błoto: 14 punktów, dzień bez deszczu daje 1, a od 20 stopni 2, czyli 14 albo 7 dni; deszcz wstrzymuje liczenie, a ulewa zaczyna je od nowa; śnieg: 3 dni z rzędu na plusie
// na pogodzie z lat 2024–2026 błoto schodzi tak zwykle po 2–3 tygodniach; gdy każdy deszcz liczył od nowa, zimą wisiało miesiącami
const CIEPLO = 20, SUCHO = 14, ODWILZ = 3, DESZCZ = 1, ULEWA = 10, SWIEZY = 1;      // stopnie, punkty, dni, mm na dobę, mm na dobę, cm na dobę
const WSTECZ = 92, NARAZ = 50;                                          // tyle dni wstecz i tyle miejsc naraz pytam serwis
const zaokr05 = x => +(Math.round(x * 20) / 20).toFixed(2), dzienS = t => new Date(t).toLocaleDateString('sv-SE');
// {numer zgłoszenia: [kiedy zgłoszone, rodzaj, dzień sprawdzenia, 1 = zniknęło]}
let schnie = wczytaj(SCHNIE, {}), schnieTrwa = false, schnieZle = 0; if (!schnie || typeof schnie !== 'object' || Array.isArray(schnie)) schnie = {};
const wpisS = z => { const w = schnie[z.id]; return Array.isArray(w) && w[0] === z.kiedy && w[1] === z.t ? w : null; };
const wygaslo = z => ZNIKA.includes(z.t) && wpisS(z)?.[3] === 1;

// dni: [{d: 'RRRR-MM-DD', max, sr: średnia, mm, cm: świeży śnieg}] po kolei; dnia bez danych nie liczę
function zniklo(t, od, dni) {
  let n = 0;
  for (const x of dni) {
    if (x.d <= od || ![x.max, x.sr, x.mm, x.cm].every(Number.isFinite)) continue;
    if (t === 'snieg') n = x.sr > 0 && x.cm < SWIEZY ? n + 1 : 0;
    else if (x.mm >= ULEWA) n = 0;
    else if (x.mm < DESZCZ) n += x.max >= CIEPLO ? 2 : x.max > 0 ? 1 : 0;
    if (n >= (t === 'snieg' ? ODWILZ : SUCHO)) return true;
  }
  return false;
}
async function schnij() {
  const dzis = dzienS(Date.now()), l = zgloszenia.filter(z => ZNIKA.includes(z.t) && zywe(z) && dzienS(z.kiedy) < dzis && wpisS(z)?.[2] !== dzis);
  if (!l.length || schnieTrwa || Date.now() - schnieZle < 10 * 60000) return;
  schnieTrwa = true; let zm = false;
  try {
    const gdzie = new Map(); for (const z of l) { const k = `${zaokr05(z.p[1])},${zaokr05(z.p[0])}`; gdzie.set(k, [...(gdzie.get(k) || []), z]); }
    const klucze = [...gdzie.keys()];
    for (let i = 0; i < klucze.length; i += NARAZ) {
      const m = klucze.slice(i, i + NARAZ), od = Math.min(...m.flatMap(k => gdzie.get(k).map(z => z.kiedy))), ile = Math.min(WSTECZ, Math.ceil((Date.now() - od) / 864e5) + 1);
      const o = await fetch(`https://api.open-meteo.com/v1/forecast?latitude=${m.map(k => k.split(',')[0])}&longitude=${m.map(k => k.split(',')[1])}&daily=temperature_2m_max,temperature_2m_mean,precipitation_sum,snowfall_sum&past_days=${ile}&forecast_days=1&timezone=auto`);
      if (!o.ok) throw 0; const w = [await o.json()].flat(); if (w.length !== m.length || !w.every(x => Array.isArray(x.daily?.time))) throw 0;
      m.forEach((k, j) => {
        const q = w[j].daily, dni = q.time.map((d, n) => ({d, max: q.temperature_2m_max?.[n], sr: q.temperature_2m_mean?.[n], mm: q.precipitation_sum?.[n], cm: q.snowfall_sum?.[n]})).filter(x => x.d < dzis);
        for (const z of gdzie.get(k)) { const s = zniklo(z.t, dzienS(z.kiedy), dni) ? 1 : 0; schnie[z.id] = [z.kiedy, z.t, dzis, s]; if (s) zm = true; }
      });
    }
    schnieZle = 0;
  } catch { schnieZle = Date.now(); } finally { schnieTrwa = false; }
  for (const k in schnie) if (!Array.isArray(schnie[k]) || Date.now() - schnie[k][0] > 365 * 864e5) delete schnie[k];
  zachowaj(SCHNIE, schnie);
  if (zm) { rysujZgl(); if (!$('zglDialog').contains(document.activeElement) || document.activeElement.tagName !== 'INPUT') pokazListe(); podpiszMenuZ(); }
}
