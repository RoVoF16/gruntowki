'use strict';
// Zgłoszenia: przeszkody, zakazy, patrole i fajne miejsca. Zapisane w telefonie; ekipie można je wysłać linkiem.
// zgłoszenie: {id, g: grupa, t: rodzaj albo null, w: jak przejechać, cm: głębokość albo wysokość, 0 = nieznana, p: [długość, szerokość], kiedy, uwaga}
const ZGL = 'gruntowki-zgloszenia', ILE_CZEKAM = 10, PATROL = 3 * 3600e3;
const GRUPY = {
  drzewo: ['Drzewo', 'M7 44V30l4 3 4-6V44ZM47.2 13.9 34.8 30.5 32.9 24.8 22.4 37.7 18.7 26.3 13.9 27.9 12.1 22.1 16.8 20.6 13.1 9.2 29.2 13.4 27.4 7.7Z', true], koleiny: ['Koleiny', 'M14 44c0-10 6-12 6-20S14 12 14 4M34 44c0-10-6-12-6-20s6-12 6-20'], woda: ['Błoto, woda', 'M5 18c4-6 9-6 13 0s8 6 12 0 9-6 13 0M5 33c4-6 9-6 13 0s8 6 12 0 9-6 13 0'],
  teren: ['Trudny teren', 'M4 39 18 13l9 15 5-8 12 19Z'], przejazd: ['Przejazd', 'M4 24h13M11 16l8 8-8 8M44 24H31M37 16l-8 8 8 8'], zakaz: ['Zakaz', 'M24 5a19 19 0 1 0 0 38 19 19 0 0 0 0-38M14 24h20'],
  patrol: ['Patrol', 'M24 4 40 10v12c0 10-7 17-16 22C15 39 8 32 8 22V10Z'], widok: ['Widok, kemping', 'M3 24s8-14 21-14 21 14 21 14-8 14-21 14S3 24 3 24ZM24 18a6 6 0 1 0 0 12 6 6 0 0 0 0-12'], inne: ['Inne', 'M24 7v22M24 39v.5']};
// jak przejechać: napis na przycisku, tekst dla głosu, czy blokuje drogę
const JAK = {L: ['Jedź lewą', 'jedź lewą stroną'], P: ['Jedź prawą', 'jedź prawą stroną'], S: ['Jedź środkiem', 'jedź środkiem'], O: ['Da się ominąć', 'da się ominąć'], N: ['Nie da się przejechać', 'nie da się przejechać', true],
  T: ['Da się przejechać', 'da się przejechać'], X: ['Da się otworzyć', 'da się otworzyć'], Z: ['Zamknięte', 'zamknięte', true], a: ['Z lewej', 'z lewej strony'], b: ['Z prawej', 'z prawej strony'], c: ['W poprzek drogi', 'w poprzek drogi']};
const CO = {
  drzewo: {g: 'drzewo', n: 'Drzewo na drodze', jak: 'ON', rada: true},
  koleina: {g: 'koleiny', n: 'Koleiny', jak: 'LPSON'}, gleboka: {g: 'koleiny', n: 'Głębokie koleiny', m: 'głębokie koleiny, auto może zawisnąć', jak: 'LPSON'},
  bloto: {g: 'woda', n: 'Błoto', jak: 'LPSON'}, kaluza: {g: 'woda', n: 'Kałuża', jak: 'LPSON'}, piach: {g: 'woda', n: 'Grząski piach', jak: 'LPSON'}, brod: {g: 'woda', n: 'Głęboka woda albo bród', jak: 'TON'}, slisko: {g: 'woda', n: 'Śliski zjazd'},
  kamienie: {g: 'teren', n: 'Kamienie', jak: 'LPSON'}, korzen: {g: 'teren', n: 'Wystający korzeń albo kamień', jak: 'LPSON'}, uskok: {g: 'teren', n: 'Stromy uskok albo próg', jak: 'TON'}, wyrwa: {g: 'teren', n: 'Wyrwa w drodze', jak: 'LPSON', rada: true}, trawers: {g: 'teren', n: 'Trawers, duży przechył'}, row: {g: 'teren', n: 'Rów albo skarpa', jak: 'abc'}, zakret: {g: 'teren', n: 'Ostry zakręt na zjeździe'}, sprawdz: {g: 'teren', n: 'Sprawdź pieszo', m: 'trudne miejsce', rada: true},
  waski: {g: 'przejazd', n: 'Wąski przejazd', jak: 'TN'}, niski: {g: 'przejazd', n: 'Niski przejazd, gałęzie', jak: 'TN'}, mostek: {g: 'przejazd', n: 'Słaby mostek', jak: 'TN'}, slepy: {g: 'przejazd', n: 'Ślepy koniec', m: 'ślepy koniec, nie ma jak zawrócić'}, rozjazd: {g: 'przejazd', n: 'Mylący rozjazd'},
  szlaban: {g: 'zakaz', n: 'Brama albo szlaban', jak: 'XZ'}, prywatny: {g: 'zakaz', n: 'Teren prywatny', blok: true}, las: {g: 'zakaz', n: 'Las z zakazem wjazdu', blok: true}, zakaz: {g: 'zakaz', n: 'Inny zakaz wjazdu', blok: true},
  patrol: {g: 'patrol', n: 'Patrol', m: 'zgłoszony patrol'}, widok: {g: 'widok', n: 'Punkt widokowy', cicho: true}, piknik: {g: 'widok', n: 'Miejsce na piknik', cicho: true, o: 'M9 13h30M4 27h40M18 13 10 42M30 13l8 29'}, kemping: {g: 'widok', n: 'Kemping, miejsce na nocleg', cicho: true, o: 'M5 41 24 9l19 32ZM24 9l-4-5M24 9l4-5M24 24l-8 17M24 24l8 17'}, snieg: {g: 'inne', n: 'Głęboki śnieg', jak: 'TN'}, smieci: {g: 'inne', n: 'Śmieci w lesie', cicho: true}, inne: {g: 'inne', n: 'Inna przeszkoda', jak: 'TON'}};
const obrazZ = g => `<svg viewBox="0 0 48 48" aria-hidden="true" fill="${GRUPY[g][2] ? 'currentColor' : 'none'}" stroke="currentColor" stroke-width="${GRUPY[g][2] ? 2 : 4.5}" stroke-linecap="round" stroke-linejoin="round"><path d="${GRUPY[g][1]}"/></svg>`;
// przy tych pytam o centymetry, żeby porównać je z prześwitem auta
const MIERZ = {koleina: 'głęboko', gleboka: 'głęboko', snieg: 'głęboko', kamienie: 'wysoko', korzen: 'wysoko', uskok: 'wysoko'}, CM = [10, 15, 20, 25, 30, 40];
const zaWysoko = z => !!(z.cm && auto().przes && z.cm >= auto().przes);
const poprawneZ = z => z && typeof z.id === 'string' && GRUPY[z.g] && (z.t === null || CO[z.t]) && (z.w === '' || JAK[z.w]) && (!z.cm || CM.includes(z.cm)) && Array.isArray(z.p) && z.p.length === 2 && z.p.every(Number.isFinite) && Number.isFinite(z.kiedy);
let zgloszenia = wczytaj(ZGL, []); zgloszenia = (Array.isArray(zgloszenia) ? zgloszenia : []).filter(z => poprawneZ(z) && !(z.t === 'patrol' && Date.now() - z.kiedy > PATROL));
const nazwaZ = z => z.t ? CO[z.t].n : `${GRUPY[z.g][0]}: do uzupełnienia`;
// rodzaje, na których utkną opony szosowe, i te, które na AT lepiej ominąć
const NIE_SZOSA = ['koleina', 'gleboka', 'bloto', 'piach', 'brod', 'slisko', 'kamienie', 'korzen', 'uskok', 'wyrwa', 'trawers', 'snieg'], NIE_AT = ['gleboka', 'bloto', 'piach', 'brod', 'snieg'];
// to, co jest na mapie, w ostrzeżeniach i w liczeniu trasy; wygaslo jest w schnie.js
const zywe = z => !wygaslo(z);
const blokuje = z => z.t && zywe(z) && (CO[z.t].blok || JAK[z.w]?.[2] || auto().opony === 'szosa' && NIE_SZOSA.includes(z.t));
// wszystko, co trasa ma ominąć: idzie do trasa.js
const warunki = () => ({blokady: [...zgloszenia.filter(blokuje).map(z => z.p), ...(plan.omijane || [])], trudne: zgloszenia.filter(z => zywe(z) && !blokuje(z) && (auto().opony === 'AT' && NIE_AT.includes(z.t) || zaWysoko(z))).map(z => z.p), auto: {szer: auto().szer, wys: auto().wys, szosa: auto().opony === 'szosa'}});
const coBlokuje = w => { const z = zgloszenia.filter(blokuje).map(z => [metrow(z.p, w.gdzie), z]).sort((a, b) => a[0] - b[0])[0]; return z && z[0] < 60 ? nazwaZ(z[1]).toLowerCase() : 'przejazd za niski albo za wąski dla Twojego auta'; };
const doUzupelnienia = () => zgloszenia.filter(z => !z.t).length;
const dawno = t => { const m = (Date.now() - t) / 6e4; return m < 2 ? 'przed chwilą' : m < 60 ? `${Math.round(m)} min temu` : m < 1440 ? `${Math.round(m / 60)} godz. temu` : m < 2880 ? 'wczoraj' : `${Math.round(m / 1440)} dni temu`; };
function zapiszZgl() { zachowaj(ZGL, zgloszenia); rysujZgl(); pokazListe(); const n = doUzupelnienia(); $('zglosIle').hidden = !n; $('zglosIle').textContent = n; $('zglMenu').lastChild.textContent = `Moje zgłoszenia (${zgloszenia.length})`; }

/* ---------- panel zgłaszania ---------- */
let zgl = null, zglTik = 0, zglPalec = null;
const guzikZ = (t, f, klasa, g) => { const b = document.createElement('button'); b.type = 'button'; if (klasa) b.className = klasa; if (g) b.innerHTML = obrazZ(g); b.append(t); b.onclick = f; return b; };
function panelZ() {
  const s = $('zglosSiatka'); s.replaceChildren(); $('zglos').hidden = false; document.body.classList.add('zglasza');
  s.className = zgl.g ? 'dwie' : 'trzy';
  if (!zgl.g) {
    $('zglosTytul').textContent = 'Co zgłaszasz?';
    for (const [g, [n]] of Object.entries(GRUPY)) s.append(guzikZ(n, () => { zgl.g = g; const l = Object.keys(CO).filter(t => CO[t].g === g); if (l.length === 1) wybierzRodzaj(l[0]); else panelZ(); }, 'zIk', g));
  } else if (!zgl.t) {
    $('zglosTytul').textContent = GRUPY[zgl.g][0];
    for (const [t, c] of Object.entries(CO)) if (c.g === zgl.g) s.append(guzikZ(c.n, () => wybierzRodzaj(t)));
  } else if (zgl.mierzy) {
    s.className = 'trzy'; $('zglosTytul').textContent = `Jak ${MIERZ[zgl.t]}?`;
    for (const x of CM) s.append(guzikZ(x === 40 ? '40 cm i więcej' : x + ' cm', () => { zgl.cm = x; zatwierdzZ(); }));
    s.append(guzikZ('Nie wiem', () => zatwierdzZ()));
  } else {
    $('zglosTytul').textContent = CO[zgl.t].n;
    // o centymetry pytam tylko na postoju
    for (const w of CO[zgl.t].jak) s.append(guzikZ(JAK[w][0], () => { zgl.w = w; if (MIERZ[zgl.t] && !JAK[w][2] && srednia < 1.5) { zgl.mierzy = true; panelZ(); } else zatwierdzZ(); }, JAK[w][2] ? 'zleW' : ''));
  }
  $('zglosWroc').hidden = !zgl.g; $('zglosPalcem').hidden = !!zgl.g || !!zgl.stare; $('zglosLista').hidden = !!zgl.g || !zgloszenia.length;
  odliczaj(); rysujZgl();
}
function wybierzRodzaj(t) { zgl.t = t; zgl.w = ''; if (CO[t].jak) panelZ(); else zatwierdzZ(); }
// w czasie jazdy nie czekam bez końca: po 10 s bez dotknięcia zapisuję sam punkt, do uzupełnienia później
function odliczaj() {
  clearTimeout(zglTik); const jade = zgl.zGps && srednia > 1.5 && !zgl.stare, p = $('zglosCzas'); p.hidden = !jade; p.style.animation = 'none'; if (!jade) return;
  void p.offsetWidth; p.style.animation = ''; zglTik = setTimeout(() => { if (!zgl) return; if (!zgl.g) zgl.g = 'inne'; if (zgl.t && CO[zgl.t].jak) zgl.w = ''; zatwierdzZ(true); }, ILE_CZEKAM * 1000);
}
function zamknijZ() { clearTimeout(zglTik); const byl = zgl; zgl = null; if (byl) rysujZgl(); $('zglos').hidden = true; document.body.classList.remove('zglasza'); }
function zatwierdzZ(samo) {
  const {p, g, t = null, w = '', cm = 0, stare, zGps} = zgl, przedtem = stare && {g: stare.g, t: stare.t, w: stare.w, cm: stare.cm}, pokazane = ust.pokZgl; zamknijZ();
  if (stare) Object.assign(stare, {g, t, w, cm}); else zgloszenia.push({id: Date.now().toString(36) + Math.random().toString(36).slice(2, 6), g, t, w, cm, p, kiedy: Date.now(), uwaga: ''});
  const z = stare || zgloszenia[zgloszenia.length - 1]; swieze.add(z.id); nowyZ = z.id;
  if (!ust.pokZgl) { ust.pokZgl = true; zachowaj(USTAW, ust); pokazUstawienia(); }
  zapiszZgl(); navigator.vibrate?.(30);
  if (zGps && srednia > 1.5) mow(samo ? 'Punkt zapisany.' : 'Zapisane.');
  // droga nie do przejechania: od razu szukam objazdu
  if (blokuje(z)) { if (jazdaPo?.wTrasie && ostatni) { jazdaPo.tu = gdzieJa(); mow('Szukam objazdu.'); nowaStad(true); } else if (plan.cele.length && !jazdaPo?.wTrasie) przelicz(); }
  // po każdym zgłoszeniu pasek z cofaniem; zdjęcie proponuję tylko na postoju, można je dodać później z listy
  const cofnij = () => {
    if (!zgloszenia.includes(z)) return; const blok = blokuje(z); if (stare) Object.assign(z, przedtem); else { zgloszenia = zgloszenia.filter(x => x !== z); if (z.zdj) usunZdjecia(z.id); }
    if (!pokazane) { ust.pokZgl = false; zachowaj(USTAW, ust); pokazUstawienia(); }
    zapiszZgl(); podpisz(stare ? 'Zmiana cofnięta' : 'Zgłoszenie cofnięte');
    if (blok !== blokuje(z) || blok && !stare) { if (jazdaPo?.wTrasie && ostatni) { jazdaPo.tu = gdzieJa(); nowaStad(true); } else if (plan.cele.length && !jazdaPo?.wTrasie) przelicz(); }
  };
  const zdj = !stare && t && t !== 'patrol' && srednia < 1.5, n = t ? CO[t].n : ''; pasekZ(n ? 'Zapisane: ' + n[0].toLowerCase() + n.slice(1) : 'Punkt zapisany, uzupełnisz później', cofnij, zdj && (zGps ? 'Zdjęcie' : 'Z galerii'), () => zrobZdjecie(z, zGps));
}
function zglosTu() {
  if (!ostatni) { zglosPalcem(); return; }
  const c = ostatni.coords; let p = [c.longitude, c.latitude];
  // przeszkoda jest tuż przed maską, nie pod kołami
  if (kurs != null) p = [p[0] + Math.sin(kurs * Math.PI / 180) * 10 / JX, p[1] + Math.cos(kurs * Math.PI / 180) * 10 / JY];
  zgl = {p, zGps: true}; nowyZ = 'teraz'; menu(false); panelZ(); if (srednia < 1.5) { sledz = false; $('wroc').setAttribute('aria-pressed', false); nadPanel(p); }
}
function zglosPalcem() {
  zamknijZ(); menu(false); $('zglDialog').open && $('zglDialog').close(); if (plan.otwarty) otworzPlan(false);
  zglPalec = true; sledz = false; $('wroc').setAttribute('aria-pressed', false); $('wskazTekst').textContent = 'Przytrzymaj palec na mapie w miejscu zgłoszenia'; $('wskaz').hidden = false;
}
function zlapZgloszenie(p) {
  if (!zglPalec) return false;
  // z daleka palec trafia obok drogi, więc najpierw przybliżam
  if (mapa.getZoom() < 13) { mapa.easeTo({center: p, zoom: 14.5, duration: 600}); $('wskazTekst').textContent = 'Teraz przytrzymaj palec dokładnie na drodze'; navigator.vibrate?.(30); return true; }
  zglPalec = null; $('wskaz').hidden = true; navigator.vibrate?.(30); zgl = {p: p.slice(0, 2)}; nowyZ = 'teraz'; panelZ(); nadPanel(p); return true; }
$('zglosPrzycisk').onclick = zglosTu; $('zglosAnuluj').onclick = zamknijZ; $('zglosPalcem').onclick = zglosPalcem; $('zglosLista').onclick = () => { zamknijZ(); otworzListe(); };
$('zglosWroc').onclick = () => { if (zgl.mierzy) { zgl.mierzy = false; zgl.w = ''; } else if (zgl.t) { zgl.t = null; if (Object.values(CO).filter(c => c.g === zgl.g).length === 1) zgl.g = null; } else zgl.g = null; panelZ(); };
$('wskazAnuluj').addEventListener('click', () => { zglPalec = null; });

/* ---------- na mapie i na liście ---------- */
let znakiZ = [], nowyZ = '';
// pinezka z obrazkiem rodzaju; ostry koniec stoi w miejscu zgłoszenia
function rysujZgl() {
  for (const z of znakiZ) z.remove(); znakiZ = []; if (!mapa) return;
  const l = ust.pokZgl ? zgloszenia.filter(zywe) : [];
  // od razu po wskazaniu miejsca, jeszcze przed wyborem rodzaju
  if (zgl && !zgl.stare) l.push({id: 'teraz', g: zgl.g || 'inne', t: null, w: '', p: zgl.p});
  for (const z of l) {
    const el = document.createElement('button'), [tlo, napis] = !z.t ? ['#fbf6ec', '#1b1611'] : blokuje(z) ? ['#8f1d0b', '#fff'] : z.g === 'widok' ? ['#7a2bb0', '#fff'] : z.g === 'patrol' ? ['#1d3f8f', '#fff'] : ['#ffc247', '#1b1611'];
    el.type = 'button'; el.className = 'zgl' + (z.id === nowyZ ? ' nowy' : '') + (z.id === 'teraz' ? ' teraz' : ''); el.style.setProperty('--tlo', tlo); el.setAttribute('aria-label', nazwaZ(z));
    el.innerHTML = `<svg viewBox="0 0 48 60" aria-hidden="true"><path d="M24 58S4 37 4 22a20 20 0 0 1 40 0c0 15-20 36-20 36Z" fill="${tlo}" stroke="${z.t ? '#fff6e2' : '#1b1611'}" stroke-width="3"/><path transform="translate(11 9) scale(.54)" d="${CO[z.t]?.o || GRUPY[z.g][1]}" fill="${GRUPY[z.g][2] ? napis : 'none'}" stroke="${napis}" stroke-width="${GRUPY[z.g][2] ? 2 : 5.5}" stroke-linecap="round" stroke-linejoin="round"/></svg>`;
    if (z.id !== 'teraz') el.onclick = e => { e.stopPropagation(); otworzListe(z.id); };
    znakiZ.push(new maplibregl.Marker({element: el, anchor: 'bottom'}).setLngLat(z.p).addTo(mapa));
  }
  nowyZ = '';
}
// z daleka zgłoszeń nie widać, bliżej są kropkami, potem małymi pinezkami
function skalaZgl() { const z = mapa.getZoom(), k = z < 11 ? 'nic' : z < 13 ? 'kropki' : z < 15 ? 'male' : 'duze', m = $('mapa'); if (m.dataset.zgl !== k) m.dataset.zgl = k; }
// panel zasłania dół mapy, więc przesuwam ją tak, żeby pinezka była nad nim
function nadPanel(p) { if (mapa) mapa.easeTo({center: p, offset: [0, Math.round((innerHeight - $('zglos').offsetHeight) / 2 + 40 - innerHeight / 2)], duration: 450}); }
let otwarteZ = '';
function otworzListe(id = '') { otwarteZ = id; menu(false); pokazListe(); if (!$('zglDialog').open) $('zglDialog').showModal(); $('zglDialog').querySelector('[aria-expanded=true]')?.scrollIntoView({block: 'center'}); }
function pokazListe() {
  const l = $('zglLista'); l.replaceChildren(); $('zglWyslij').hidden = !zgloszenia.some(z => z.t && zywe(z));
  $('zglPusto').hidden = !!zgloszenia.length;
  const tu = gdzieJa();
  for (const z of [...zgloszenia].sort((a, b) => !!a.t - !!b.t || b.kiedy - a.kiedy)) {
    const w = document.createElement('div'), g = document.createElement('button'), b = document.createElement('b'), s = document.createElement('span'), d = document.createElement('i'), otw = otwarteZ === z.id;
    g.type = 'button'; g.className = 'wynik'; g.setAttribute('aria-expanded', otw); b.textContent = nazwaZ(z); d.textContent = tu ? metryDo(metrow(z.p, tu)) : ''; s.textContent = [z.w && JAK[z.w][0], z.cm && `ok. ${z.cm} cm`, dawno(z.kiedy), wygaslo(z) && `zniknęło z mapy, bo według pogody ${{bloto: 'wyschło', kaluza: 'wyschła', snieg: 'stopniał'}[z.t]}`, z.zdj && (z.zdj === 1 ? 'zdjęcie' : `zdjęcia: ${z.zdj}`), z.uwaga].filter(Boolean).join(', ');
    g.append(b, d, s); g.onclick = () => { otwarteZ = otw ? '' : z.id; pokazListe(); }; w.append(g);
    if (otw) {
      const u = document.createElement('input'); u.type = 'text'; u.maxLength = 120; u.placeholder = 'Dopisz notatkę'; u.setAttribute('aria-label', 'Notatka'); u.value = z.uwaga || ''; u.onchange = () => { z.uwaga = u.value.trim(); zapiszZgl(); };
      const a = document.createElement('div'); a.className = 'akcje';
      a.append(guzikZ(z.t ? 'Zmień rodzaj' : 'Uzupełnij', () => { $('zglDialog').close(); zgl = {p: z.p, stare: z, g: z.t || z.g === 'inne' ? null : z.g}; panelZ(); pokazNaMapieZ(z); }, z.t ? '' : 'glowny'),
        guzikZ('Pokaż na mapie', () => { $('zglDialog').close(); pokazNaMapieZ(z); }), ...(ZNIKA.includes(z.t) ? [guzikZ('Nadal jest', () => { z.kiedy = Date.now(); zapiszZgl(); podpisz('Dzięki, zapisane'); })] : []), guzikZ('Usuń', () => usunZ(z)));
      const f = document.createElement('div'); f.className = 'zdjecia'; pokazZdjecia(z, f);
      if (z.t !== 'patrol' && (z.zdj || 0) < ILE_ZDJEC) a.prepend(guzikZ('Zrób zdjęcie', () => zrobZdjecie(z, true)), guzikZ('Z galerii', () => zrobZdjecie(z)));
      w.append(u, f, a);
    }
    l.append(w);
  }
}
function usunZ(z) { const blok = blokuje(z); zgloszenia = zgloszenia.filter(x => x !== z); if (z.zdj) usunZdjecia(z.id); zapiszZgl(); podpisz('Usunięte'); if (blok && plan.cele.length && !jazdaPo?.wTrasie) przelicz(); }
function pokazNaMapieZ(z) { if (!mapa) return; sledz = false; $('wroc').setAttribute('aria-pressed', false); mapa.easeTo({center: z.p, zoom: Math.max(15.5, mapa.getZoom()), offset: [0, -90], duration: 500}); }
$('zglMenu').onclick = () => otworzListe(); $('zglNowe').onclick = zglosPalcem;

/* ---------- wysyłanie linkiem ---------- */
// #z=długość,szerokość,rodzaj,jak,minuty od 2026,centymetry;… bez notatek; zgłoszeń przy domu i garażu nie wysyłam
const OD2026 = Date.UTC(2026, 0, 1);
$('zglWyslij').onclick = async () => {
  const dom = miejsca.filter(m => STALE.includes(m.n) && m.p).map(m => m.p), l = zgloszenia.filter(z => z.t && zywe(z) && dom.every(d => metrow(z.p, d) >= +ust.ukryj)).slice(-150);
  if (!l.length) { podpisz('Nie ma czego wysłać'); return; }
  const u = `${location.origin}${location.pathname}#z=` + l.map(z => [z.p[0].toFixed(5), z.p[1].toFixed(5), z.t, z.w, Math.round((z.kiedy - OD2026) / 6e4), z.cm || 0].join(',')).join(';');
  try { if (navigator.share) await navigator.share({title: 'Gruntówki', text: `Zgłoszenia z trasy: ${l.length}`, url: u}); else { await navigator.clipboard.writeText(u); podpisz('Link skopiowany'); } } catch {}
};
function zglZLinku() {
  if (!location.hash.startsWith('#z=')) return;
  const nowe = decodeURIComponent(location.hash.slice(3)).split(';').slice(0, 150).map(q => { const [x, y, t, w, m, cm] = q.split(','); return {id: '', g: Object.hasOwn(CO, t) ? CO[t].g : '', t, w: w || '', cm: CM.includes(+cm) ? +cm : 0, p: [Number(x), Number(y)], kiedy: Math.min(Date.now(), OD2026 + Number(m) * 6e4), uwaga: ''}; })
    .filter(z => Object.hasOwn(CO, z.t) && (z.w === '' || CO[z.t].jak?.includes(z.w)) && poprawneZ(z) && z.p[0] > 13 && z.p[0] < 25 && z.p[1] > 48 && z.p[1] < 56 && !(z.t === 'patrol' && Date.now() - z.kiedy > PATROL) && !zgloszenia.some(o => zywe(o) && o.t === z.t && metrow(o.p, z.p) < 30));
  history.replaceState(null, '', location.pathname + location.search);
  if (!nowe.length) { podpisz('Masz już te zgłoszenia'); return; }
  karta(`Dodać zgłoszenia od ekipy: ${nowe.length}?`, 'Dodaj', () => { nowe.forEach((z, i) => { z.id = Date.now().toString(36) + i; zgloszenia.push(z); }); zapiszZgl(); podpisz('Dodane: ' + nowe.length); }, 'Nie teraz');
}

/* ---------- pytanie na karcie ---------- */
let kartaTik = 0;
function karta(t, a, fa, b, fb, sek = 0) {
  $('kartaTekst').textContent = t; $('kartaA').textContent = a; $('kartaB').textContent = b; $('kartaA').hidden = false; $('karta').hidden = false; $('karta').classList.toggle('mala', srednia < 1.5); clearTimeout(kartaTik);      // na postoju mały pasek, w jeździe duże przyciski
  const zam = f => () => { clearTimeout(kartaTik); $('karta').hidden = true; f?.(); }; $('kartaA').onclick = zam(fa); $('kartaB').onclick = zam(fb); if (sek) kartaTik = setTimeout(zam(), sek * 1000);
}

// ta sama karta jako niski pasek: „Anuluj” zawsze, drugi przycisk tylko wtedy, gdy ma co robić
function pasekZ(t, cofnij, a, fa) { karta(t, a || '', fa, 'Anuluj', cofnij, a ? 20 : 10); $('karta').classList.add('mala'); $('kartaA').hidden = !a; }

/* ---------- ostrzeżenia w czasie jazdy ---------- */
const swieze = new Set(), stany = new Map();      // id → {poziom, min}
function pilnujPrzeszkod(c, v) {
  const tu = [c.longitude, c.latitude], j = jazdaPo?.wTrasie && !jazdaPo.pytane ? jazdaPo : null; let naj = null;
  for (const z of zgloszenia) {
    if (!zywe(z) || z.t && CO[z.t].cicho || z.t === 'patrol' && Date.now() - z.kiedy > PATROL) continue;
    const prosto = metrow(z.p, tu), s = stany.get(z.id);
    if (prosto > 450) { if (s) stany.delete(z.id); swieze.delete(z.id); continue; }
    if (swieze.has(z.id)) continue;              // przed chwilą sam to zgłosiłem
    let d = null;
    if (j) { const g = naTrasie(z.p[0], z.p[1], j.gdzie - 5, j.gdzie + 400); if (g.d < 30 && g.m > j.gdzie) d = g.m - j.gdzie; }
    else if (kurs != null) { const r = kurs * Math.PI / 180, dx = (z.p[0] - tu[0]) * JX, dy = (z.p[1] - tu[1]) * JY, w = dx * Math.sin(r) + dy * Math.cos(r); if (w > 0 && Math.abs(dx * Math.cos(r) - dy * Math.sin(r)) < 12 + w * .12) d = w; }
    const o = s || {poziom: 0, min: Infinity}; o.min = Math.min(o.min, prosto);
    // przeszkoda za mną: pytam, czy nadal jest, chyba że zgłoszenie jest świeże
    if (o.poziom && o.min < 35 && prosto > o.min + 40 && d == null) { stany.delete(z.id); swieze.add(z.id); if (z.t && Date.now() - z.kiedy > 3600e3 && $('karta').hidden && $('zglos').hidden) karta(`${CO[z.t].n}: nadal jest?`, 'Nadal jest', () => { z.kiedy = Date.now(); zapiszZgl(); }, 'Już nie ma', () => usunZ(z), 15); continue; }
    if (d == null || d > 220) { if (s) stany.set(z.id, o); continue; }
    if (!naj || d < naj.d) naj = {z, d};
    if (v > 1) {
      const n = !z.t ? 'zgłoszona przeszkoda' : z.cm ? `${CO[z.t].n.toLowerCase()}, około ${z.cm} centymetrów${zaWysoko(z) ? ', Twój prześwit to za mało' : ''}` : CO[z.t].m || CO[z.t].n.toLowerCase(), jak = z.w ? `, ${JAK[z.w][1]}` : '';
      if (d <= 20 + v * 1.2 && o.poziom < 2) { o.poziom = 2; if (ust.ostrzegaj) mow(z.t && (CO[z.t].rada || zaWysoko(z)) && ust.rada ? 'Zatrzymaj się i sprawdź.' : n[0].toUpperCase() + n.slice(1) + '.'); }
      else if (d <= 102 + v && o.poziom < 1) { o.poziom = 1; pik(1050, 'pikPrzeszkoda'); if (ust.ostrzegaj) mow(`Za ${Math.min(100, Math.max(30, Math.round(d / 10) * 10))} metrów ${n}${jak}.`); }
    }
    stany.set(z.id, o);
  }
  $('przeszkoda').hidden = !naj; if (!naj) return;
  if ($('przeszkodaRys').dataset.g !== naj.z.g) { $('przeszkodaRys').dataset.g = naj.z.g; $('przeszkodaRys').innerHTML = obrazZ(naj.z.g); }
  $('przeszkodaM').textContent = metryDo(naj.d); $('przeszkodaOpis').textContent = nazwaZ(naj.z) + (naj.z.w ? `, ${JAK[naj.z.w][1]}` : '') + (naj.z.cm ? `, ok. ${naj.z.cm} cm` : '') + (zaWysoko(naj.z) ? `. Twój prześwit: ${auto().przes} cm` : ''); $('przeszkoda').classList.toggle('zle', !!blokuje(naj.z) || zaWysoko(naj.z));
}
// po jeździe przypominam o punktach bez opisu: na starcie strony i po 3 minutach postoju
let stoje = 0, przypomniane = false;
function przypomnij() { const n = doUzupelnienia(); if (!n || przypomniane || !$('karta').hidden || !$('zglos').hidden || plan.otwarty) return; przypomniane = true; karta(n === 1 ? 'Jedno zgłoszenie czeka na uzupełnienie' : `Zgłoszenia do uzupełnienia: ${n}`, 'Uzupełnij', () => otworzListe(zgloszenia.find(z => !z.t)?.id), 'Później'); }
setInterval(() => { stoje = ostatni && srednia < .7 ? stoje + 5 : 0; if (srednia > 3) przypomniane = false; if (stoje >= 180) przypomnij(); }, 5000);
setTimeout(() => { if (srednia < 1.5) przypomnij(); }, 2500);

/* ---------- warstwy mapy ---------- */
const ORTO = 'https://mapy.geoportal.gov.pl/wss/service/PZGIK/ORTO/WMTS/StandardResolution?SERVICE=WMTS&REQUEST=GetTile&VERSION=1.0.0&LAYER=ORTOFOTOMAPA&STYLE=default&FORMAT=image/jpeg&TILEMATRIXSET=EPSG:3857&TILEMATRIX=EPSG:3857:{z}&TILEROW={y}&TILECOL={x}';
const DROGA = /^(tunnel|road|bridge)_/, krycieDrog = new Map();
let ortoZle = false;
function ustawWarstwy() {
  if (!mapa?.getSource?.('drogi')) return;
  const widac = (id, t) => { if (mapa.getLayer(id)) mapa.setLayoutProperty(id, 'visibility', t ? 'visible' : 'none'); };
  if (ust.podklad === 'zdjecia' && !mapa.getSource('orto')) {
    // na gęstym ekranie telefonu biorę zdjęcia dokładniejsze o tyle, ile ekran ma punktów na piksel; inaczej są rozmazane
    mapa.addSource('orto', {type: 'raster', tiles: [ORTO], tileSize: Math.round(256 / Math.max(1, Math.min(3, devicePixelRatio || 1))), minzoom: 5, maxzoom: 18, bounds: [14, 48.9, 24.3, 55], attribution: 'Zdjęcia lotnicze: GUGiK'});
    mapa.addLayer({id: 'orto', type: 'raster', source: 'orto', paint: {'raster-fade-duration': 150, 'raster-saturation': .3, 'raster-contrast': .15, 'raster-brightness-min': .1}}, mapa.getStyle().layers.find(w => DROGA.test(w.id))?.id || 'drogi-brzeg');
    mapa.on('error', e => { if (e.sourceId === 'orto' && !ortoZle && ust.podklad === 'zdjecia') { ortoZle = true; podpisz('Zdjęcia się nie wczytują. Potrzebny jest zasięg'); } });
  }
  const sat = ust.podklad === 'zdjecia'; ortoZle = false; widac('orto', sat); widac('cienie', ust.podklad === 'teren');
  // zdjęcia leżą pod drogami: asfalty lekko prześwitują, a pola, budynki i ścieżki z mapy nie zasłaniają zdjęcia
  let nad = false;
  for (const w of mapa.getStyle().layers) {
    if (w.id === 'orto') { nad = true; continue; }
    if (DROGA.test(w.id) && w.type === 'line') { if (/path_pedestrian|service_track/.test(w.id)) widac(w.id, !sat); else { if (!krycieDrog.has(w.id)) krycieDrog.set(w.id, mapa.getPaintProperty(w.id, 'line-opacity') ?? 1); mapa.setPaintProperty(w.id, 'line-opacity', sat ? /casing/.test(w.id) ? .55 : .7 : krycieDrog.get(w.id)); } }
    else if (nad && (w.type === 'fill' || w.type === 'fill-extrusion')) widac(w.id, !sat);
  }
  const s = ['in', ['get', 's'], ['literal', [ust.zolte && 'niepewna', ust.czerwone && 'zakaz'].filter(Boolean)]];
  // auto na szosowych oponach nie pojedzie po ziemi, więc takich dróg mu nie pokazuję
  const szosa = auto().opony === 'szosa', zwir = ['==', ['get', 'n'], 'z']; mapa.setFilter('wolno-brzeg', szosa ? zwir : null); widac('wolno-g', !szosa); widac('drogi-g', !szosa);
  mapa.setFilter('drogi-brzeg', szosa ? ['all', zwir, s] : s); for (const n of ['g', 'z']) mapa.setFilter('drogi-' + n, ['all', ['==', ['get', 'n'], n], s]);
  ustawObszary(); widac('radary', ust.pokRad); widac('radary-linie', ust.pokRad); rysujZgl(); malujMape();
}
$('warstwy').onclick = () => { const o = $('warstwyOkno'); o.hidden = !o.hidden; $('warstwy').setAttribute('aria-expanded', !o.hidden); };
addEventListener('pointerdown', e => { if (!$('warstwyOkno').hidden && !e.target.closest?.('#warstwyOkno,#warstwy')) { $('warstwyOkno').hidden = true; $('warstwy').setAttribute('aria-expanded', false); } });
document.querySelectorAll('#warstwyOkno [data-ust],.legenda [data-ust],[data-ust=pokZgl],[data-ust=pokRad],[data-ust=obszary]').forEach(b => b.addEventListener('click', ustawWarstwy));

pokazAuto(); zapiszZgl(); przeniesOstatnia(); zachowajTrasy(); startPlan(); zglZLinku(); addEventListener('hashchange', zglZLinku);

/* ---------- znikanie według pogody ---------- */
setTimeout(schnij, 3000); addEventListener('online', () => setTimeout(schnij, 1500)); setInterval(() => { if (document.visibilityState === 'visible') schnij(); }, 60000);
