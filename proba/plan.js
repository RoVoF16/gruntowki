'use strict';
// Układanie trasy: punkty przez przytrzymanie palcem, suwak proporcji gruntówek i asfaltu.
const TRASA = 'gruntowkiproba-trasa';
const plan = {otwarty: false, zMapy: false, start: null, cele: [], cel: 70, niepewne: true, powrot: '', wariant: '', wynik: null, nr: 0, wybrany: -1, nowy: null, zapis: null, przed: null, jedzPo: false};
let liczydlo = null, znaczniki = [], warstwyTrasy = false;
const gdzieJa = () => ostatni ? [ostatni.coords.longitude, ostatni.coords.latitude] : null;
const poczatek = () => plan.start || (plan.zMapy ? null : gdzieJa());
const godz = s => { const m = Math.max(1, Math.round(s / 60)); return m < 60 ? `${m} min` : `${Math.floor(m / 60)} h ${String(m % 60).padStart(2, '0')} min`; };

function zapisz() {
  try {
    if (plan.cele.length) localStorage.setItem(TRASA, JSON.stringify({start: poczatek(), zMapy: plan.zMapy || !plan.start, cele: plan.cele, cel: plan.cel, niepewne: plan.niepewne, powrot: plan.powrot, wariant: plan.wariant, zapis: plan.zapis}));
    else localStorage.removeItem(TRASA);
  } catch {}
}
// stan sprzed układania, do którego wraca „Anuluj”
const stanPlanu = () => ({start: plan.start, zMapy: plan.zMapy, cele: [...plan.cele], cel: plan.cel, niepewne: plan.niepewne, powrot: plan.powrot, wariant: plan.wariant, zapis: plan.zapis});
function zapamietaj() { if (!plan.otwarty) plan.przed = {stan: stanPlanu(), dojechane, jechal: !!jazdaPo?.wTrasie}; }
function otworzPlan(tak) {
  if (tak) document.body.classList.remove('start');
  if (tak && !plan.przed) zapamietaj(); if (!tak) { plan.przed = null; plan.jedzPo = false; }
  opuscPunkt(); plan.wybrany = -1; plan.otwarty = tak; document.body.classList.toggle('planuje', tak);
  $('plan').hidden = !tak; $('kafle').hidden = tak || !ostatni; $('wlacz').hidden = tak || !!ostatni;
  // po dojechaniu do mety ta sama trasa jest znowu gotowa do jazdy
  if (tak && dojechane) { nowaTrasa(plan.wynik); rysuj(); }
  if (tak) { menu(false, true); pokazSkret(null); sledz = false; $('wroc').setAttribute('aria-pressed', false); }
  else { if (jazdaPo) { ustawTryb('jazda'); pokazSkret(null); } $('wroc').onclick(); }
  globalThis.rysujOkolice?.();
  rysuj(); odswiez();
}
function anulujPlan() {
  const {stan, dojechane: byla} = plan.przed, teraz = stanPlanu(), zmiana = JSON.stringify(stan) !== JSON.stringify(teraz);
  if (zmiana) { Object.assign(plan, stan); plan.wynik = null; nowaTrasa(null); rysuj(); przelicz(); }
  else if (byla) { jazdaPo = null; dojechane = true; rysuj(); }
  otworzPlan(false);
  if (zmiana && teraz.cele.length) karta(stan.cele.length ? 'Zmiany w trasie cofnięte' : 'Trasa anulowana', 'Przywróć', () => { zapamietaj(); Object.assign(plan, teraz); otworzPlan(true); przelicz(true); }, 'Zamknij', null, 8);
}
/* ---------- wysokość panelu ---------- */
// null: tyle, ile trzeba; liczba: tyle, ile ustawił palec. Przy wysokim panelu punkty są listą jeden pod drugim
let planH = null;
function ustawPlan(h) {
  const p = $('plan'), glowa = $('planGuziki').offsetTop + $('planGuziki').offsetHeight - p.offsetTop + 12, zwin = h != null && h < glowa + 40, lista = h > innerHeight * .55;
  planH = h == null ? null : Math.max(glowa, Math.min(najwyzej(), h));
  p.classList.toggle('zwiniety', zwin); p.style.maxHeight = h == null ? '' : 'none'; p.style.height = h == null || zwin ? '' : planH + 'px';
  if (lista !== p.classList.contains('lista')) { p.classList.toggle('lista', lista); plan.wybrany = -1; pokazPunkty(); }
}
function przelaczPlan() {
  const z = $('plan').offsetHeight; let na = najwyzej(), potem;
  if (planH != null) { ustawPlan(null); na = $('plan').offsetHeight; potem = () => ustawPlan(null); }
  plynnie(ustawPlan, z, na, potem);
}
function dodajPunkt(p) {
  if (zlapMiejsce(p) || zlapZgloszenie(p)) return;
  zapamietaj();
  if (!poczatek()) { plan.start = p; plan.zMapy = true; } else plan.cele.push(p);
  navigator.vibrate?.(30); plan.nowy = p;
  if (!plan.otwarty) otworzPlan(true);
  przelicz(plan.cele.length === 1); odslon(p);
  podpisz(plan.cele.includes(p) ? `Punkt ${plan.cele.length} zaznaczony` : 'Start zaznaczony');
}
// panel wysuwa się na pół ekranu, więc przesuwam mapę, żeby nowy punkt nie schował się pod nim
function odslon(p) {
  if (!mapa) return;
  const q = mapa.project(p), m = margines(), H = innerHeight, W = innerWidth;
  if (q.y < m.top + 40 || q.y > H - m.bottom || q.x < m.left || q.x > W - m.right) mapa.easeTo({center: p, offset: [Math.round((m.left - m.right) / 2), Math.round((m.top - m.bottom) / 2 + 24)], duration: 450});
}
// wariant „tylko asfalt” zostaje po zmianie punktów, a numerowany dotyczył starej trasy
function przelicz(dopasuj = false, zWariantem = false) {
  if (!zWariantem && /^m/.test(plan.wariant)) plan.wariant = '';
  opuscPunkt(); zapisz(); odswiez(); czekaDalej = 0; plan.dalej = false; plan.omijane = [];
  const s = poczatek(), nr = ++plan.nr;
  if (!s || !plan.cele.length) { plan.wynik = null; nowaTrasa(null); rysuj(); odswiez(); return; }
  plan.liczy = true; odswiez();
  if (!liczydlo) {
    liczydlo = new Worker('trasa.js?v=29.7');
    liczydlo.onmessage = ({data}) => { if (data.nr !== plan.nr) return; dz(data.blad ? 'trasa: błąd ' + data.blad : `trasa: ${Math.round(data.metry / 1000)} km, liczona ${((Date.now() - plan.liczeOd) / 1000).toFixed(1)} s`); plan.liczy = false; if (plan.dalej && data.blad) { plan.dalej = false; podpisz('Stąd nie znam drogi. Pokazuję całą trasę', 5000); przelicz(); return; } plan.dalej = false; if (nowaTrasa(data) === false) return; plan.wynik = data; rysuj(); odswiez(); if (data.czesci) { pobierzWzdluz(data.czesci); if (!plan.otwarty) pobierzMape(data.czesci.flatMap(c => c.p)); } if (plan.jedzPo && data.czesci) $('planGotowe').onclick(); else if (plan.dopasuj && data.czesci && mapa) pokazCala(); plan.jedzPo = false; };
    liczydlo.onerror = e => { dz('trasa: BŁĄD ' + e.message); plan.liczy = false; plan.wynik = {blad: 'siec'}; liczydlo = null; odswiez(); };
  }
  plan.dopasuj = dopasuj;
  plan.uzyte = [...plan.cele]; plan.skad = plan.od = s;
  plan.liczeOd = Date.now(); liczydlo.postMessage({nr, punkty: [s, ...plan.cele], cel: plan.cel, niepewne: plan.niepewne, powrot: plan.powrot, wariant: plan.wariant, ...warunki()});
}
// zjechałem z trasy: liczę z bieżącego miejsca przez punkty, których jeszcze nie minąłem
function pozostale(minalem) {
  const m = plan.wynik?.punktyM; if (!m) return null;
  const zostaly = plan.uzyte.filter((_, i) => m[i] > minalem + 30);
  if (!zostaly.length && plan.powrot) zostaly.push(plan.skad); else if (!zostaly.length) zostaly.push(plan.uzyte[plan.uzyte.length - 1]);
  return zostaly;
}
function trasaStad(tu, minalem, stare) { const l = pozostale(minalem); if (l) liczStad(tu, l, stare); }
// kurs: ostatni znany, także w korku; po dłuższym postoju już go nie ufam. stare: ulice trasy, z której kierowca sam zjechał, mniejsze: wcześniej zjechał w mieście z głównej w mniejszą
function liczStad(tu, zostaly, stare = null) {
  const ost = zostaly[zostaly.length - 1], wraca = plan.powrot && !(ost[0] === plan.skad[0] && ost[1] === plan.skad[1]);
  plan.uzyte = zostaly; plan.od = tu; plan.dopasuj = false;
  plan.liczeOd = Date.now(); liczydlo.postMessage({nr: ++plan.nr, punkty: [tu, ...zostaly], cel: plan.cel, niepewne: plan.niepewne, powrot: wraca ? plan.powrot : '', koniec: plan.skad, wariant: plan.wariant, jeden: true, kurs: Date.now() - jechalem < 120000 ? kurs : null, szybko: srednia > 4, stare, mniejsze: !!jazdaPo?.w?.mniejsze, ...warunki()});
}
function opisTrasy() {
  const w = plan.wynik;
  if (!poczatek()) return ['Skąd ruszasz?', 'Przytrzymaj palec na mapie w miejscu startu'];
  if (!plan.cele.length) return ['Dokąd?', 'Przytrzymaj palec na mapie w miejscu, do którego chcesz dojechać'];
  if (plan.liczy || !w) return ['Liczę trasę…', 'Szukam gruntówek po drodze'];
  if (w.blad === 'siec') return ['Brak danych dróg', 'Otwórz stronę raz z zasięgiem, potem zadziała bez niego'];
  if (w.blad && w.brakWoj) return ['Tej okolicy nie ma w telefonie', `Brakuje dróg: ${w.brakWoj.map(k => WOJE[k]).join(', ')}. Otwórz mapę z zasięgiem albo pobierz całość w „Zapisanych mapach”`];
  if (w.blad === 'daleko') return ['Za daleko od drogi', `${nazwa(w.punkt)}: nie znam drogi w pobliżu. Mam ${Object.values(WOJE).join(', ')}`];
  if (w.blad === 'blokada') return ['Nie ma objazdu', `Jedyna droga prowadzi przez: ${coBlokuje(w)}. Przesuń punkt${plan.niepewne ? '' : ' albo włącz niepewne drogi'}`];
  if (w.blad) return ['Nie ma przejazdu', plan.niepewne ? 'Przesuń ostatni punkt trochę dalej' : 'Włącz niepewne drogi albo przesuń punkt'];
  const u = Math.round(w.udzial);
  const uwaga = Math.abs(plan.cel - w.udzial) <= 8 ? '' : w.najw < plan.cel ? '. Więcej się tu nie da' : w.najm > plan.cel ? '. Mniej się tu nie da' : `. Bliżej ${plan.cel}% nie ma przejazdu`;
  const d = w.odsun ? w.odsun.findIndex(x => x > 150) : -1, daleko = d < 0 ? '' : `. ${nazwa(d)}: ${metryDo(w.odsun[d])} od drogi`;
  const szybkie = w.szybkie > 1000 ? `, w tym ${pl(w.szybkie / 1000, 0)} km autostradą i ekspresową` : '';
  const nazad = plan.powrot === 'asfalt' ? `, z tego powrót ${pl(w.nazad / 1000, 1)} km` : '';
  return [`${pl(w.metry / 1000, 1)} km, ok. ${godz(w.sekundy)}`, `${u}% gruntówek` + (nazad ? ' w tamtą stronę' : '') + (w.niepewna > 50 ? `, w tym ${pl(w.niepewna / 1000, 1)} km niepewnych` : '') + szybkie + nazad + uwaga + daleko + (w.brakWoj ? `. Bez zasięgu liczę tylko z tego, co jest w telefonie, brakuje: ${w.brakWoj.map(k => WOJE[k]).join(', ')}` : '')];
}
const meta = i => i > 0 && i === plan.cele.length && plan.powrot !== 'petla';
const nazwa = i => i === 0 ? 'Start' : i > plan.cele.length ? 'Powrót' : `Punkt ${i}${meta(i) ? ' (meta)' : ''}`;
const krotko = t => t.length > 20 ? t.slice(0, 19) + '…' : t;
const jest = m => [plan.start, ...plan.cele].some(c => c && c[0] === m.p[0] && c[1] === m.p[1]);
function odswiez() {
  const [a, b] = opisTrasy(), w = plan.wynik, ok = w?.czesci && !plan.liczy;
  $('planTytul').textContent = a; $('planOpis').textContent = b;
  $('udzial').hidden = !ok;
  $('planPaliwo').hidden = !ok || !ust.paliwo; if (ok) { const p = opisPaliwa(w.metry); $('planPaliwo').lastChild.textContent = p || 'Wpisz spalanie w garażu, a policzę paliwo i koszt'; $('planPaliwo').classList.toggle('brak', !p); }
  if (ok) ['wolno', 'niepewna', 'asfalt'].forEach((k, i) => { $('udzial').children[i].style.flexGrow = w[k]; $('udzial').children[i].hidden = w[k] < 1; });
  $('proporcjaIle').textContent = plan.cel + '%'; $('proporcja').value = plan.cel; $('niepewne').setAttribute('aria-checked', plan.niepewne);
  document.querySelectorAll('#powrot button').forEach(b => b.setAttribute('aria-pressed', b.value === plan.powrot));
  pokazPunkty(); pokazWarianty(); $('szukajPlanTekst').textContent = plan.cele.length ? 'Dodaj kolejne miejsce' : 'Dokąd? Wpisz adres';
  $('planGotowe').disabled = $('planZapisz').disabled = !ok;
  $('trasaMenu').textContent = plan.cele.length ? 'Popraw trasę' : 'Nowa trasa'; $('trasaZakoncz').hidden = $('trasaWyslij').hidden = !plan.cele.length;
  pokazZnaczniki(); window.pokazStart?.();
}
const przesun = (i, o) => { const [c] = plan.cele.splice(i, 1); plan.cele.splice(i + o, 0, c); if (plan.wybrany >= 0) plan.wybrany = i + o; przelicz(); };
const usunPunkt = i => { plan.cele.splice(i, 1); plan.wybrany = -1; przelicz(); };
function pokazPunkty() {
  const l = $('punkty'), lista = $('plan').classList.contains('lista'), w = plan.wynik; l.replaceChildren(); let gdzie = l;
  const guzik = (t, opis, f) => { const g = document.createElement('button'); g.type = 'button'; g.textContent = t; g.setAttribute('aria-label', opis); g.onclick = f; gdzie.append(g); return g; };
  guzik(plan.start || plan.zMapy ? 'Start: z mapy' : 'Start: tu, gdzie jestem', plan.zMapy ? 'Start z mapy. Zmień na moją lokalizację' : 'Start z mojej lokalizacji. Zmień na punkt z mapy',
    () => { plan.zMapy = !(plan.zMapy || plan.start); plan.start = null; przelicz(); });
  // dotknięty punkt można przesunąć w kolejności albo usunąć
  const w1 = plan.wybrany; if (w1 >= plan.cele.length) plan.wybrany = -1;
  if (lista) {
    plan.cele.forEach((c, i) => {
      gdzie = document.createElement('div'); gdzie.className = 'wiersz'; l.append(gdzie);
      const g = guzik(c[2] || (meta(i + 1) ? 'Meta' : `Punkt ${i + 1}`), 'Pokaż na mapie: ' + nazwa(i + 1), () => odslon(c)), n = document.createElement('b'), m = !plan.liczy && plan.uzyte?.length === plan.cele.length && w?.punktyM?.[i]; g.className = 'nazwaP'; n.textContent = i + 1; gdzie.prepend(n);
      if (m) { const s = document.createElement('span'); s.textContent = 'po ' + metryDo(m); g.append(s); }
      guzik('↑', `${nazwa(i + 1)}: wcześniej`, () => przesun(i, -1)).disabled = !i; guzik('↓', `${nazwa(i + 1)}: później`, () => przesun(i, 1)).disabled = i === plan.cele.length - 1; guzik('×', 'Usuń: ' + nazwa(i + 1), () => usunPunkt(i));
    });
    gdzie = document.createElement('div'); gdzie.className = 'dodajP'; l.append(gdzie);
    for (const m of miejsca) if (m.p && !jest(m)) guzik('+ ' + m.n, 'Dodaj do trasy: ' + m.n, () => dodajPunkt([...m.p, m.n]));
  } else if (plan.wybrany >= 0) {
    l.replaceChildren(); l.scrollLeft = 0;
    guzik('‹', 'Wróć do listy punktów', () => { plan.wybrany = -1; odswiez(); });
    const n = document.createElement('b'); n.textContent = `Punkt ${w1 + 1}`; l.append(n);
    guzik('Usuń', 'Usuń: ' + nazwa(w1 + 1), () => usunPunkt(w1));
    if (w1 > 0) guzik('Wcześniej', 'Przesuń wcześniej w kolejności', () => przesun(w1, -1));
    if (w1 < plan.cele.length - 1) guzik('Później', 'Przesuń później w kolejności', () => przesun(w1, 1));
  } else {
    plan.cele.forEach((c, i) => guzik(`${i + 1}. ${c[2] ? krotko(c[2]) : meta(i + 1) ? 'Meta' : 'Punkt'}`, `${nazwa(i + 1)}${c[2] ? ', ' + c[2] : ''}. Zmień kolejność albo usuń`, () => { plan.wybrany = i; odswiez(); odslon(c); }));
    for (const m of miejsca) if (m.p && !jest(m)) guzik('+ ' + m.n, 'Dodaj do trasy: ' + m.n, () => dodajPunkt([...m.p, m.n]));
  }
  if (plan.nowy) l.scrollLeft = 1e4;
}
// pinezka: jej ostry koniec stoi dokładnie w zaznaczonym miejscu
const pinezka = (t, tlo, napis, flaga) => `<svg viewBox="0 0 48 60" aria-hidden="true"><path d="M24 58S5 36 5 22a19 19 0 0 1 38 0c0 14-19 36-19 36Z" fill="${tlo}" stroke="#fff6e2" stroke-width="3"/>${t === 'meta' ? '<path d="M15 35V9" stroke="#1b1611" stroke-width="3.500" stroke-linecap="round"/><path d="M16.500 9.500h19v14h-19Z" fill="#fffaf0" stroke="#1b1611" stroke-width="2" stroke-linejoin="round"/><path d="M16.500 9.500h4.750v4.700H16.500ZM26 9.500h4.750v4.700H26ZM21.250 14.200H26v4.700h-4.750ZM30.750 14.200h4.750v4.700h-4.750ZM16.500 18.900h4.750v4.600H16.500ZM26 18.900h4.750v4.600H26Z" fill="#1b1611"/>' : t === '' ? `<circle cx="24" cy="22" r="7" fill="${napis}"/>` : `<text x="24" y="30" text-anchor="middle" fill="${napis}">${t}</text>`}${flaga ? '<path d="M35 20V2h12l-4 4 4 4H35" fill="#ff5a1f" stroke="#1b1611" stroke-width="2" stroke-linejoin="round"/>' : ''}</svg>`;
// punkt rusza się dopiero po przytrzymaniu: wibruje, podskakuje i idzie za palcem; samo przesuwanie mapy go nie zmieni
let uniesiony = null;        // {i, el, tik}: punkt, który można teraz przestawić
function opuscPunkt() { if (!uniesiony) return; clearTimeout(uniesiony.tik); uniesiony.el.classList.remove('luzny'); uniesiony = null; }
function przestawianie(el, z, i) {
  let tik = 0, x = 0, y = 0, dx = 0, dy = 0, niesie = false, ruszony = false;
  const puszczony = () => { clearTimeout(tik); niesie = false; if (ruszony) { ruszony = false; ustawPunkt(i, z.getLngLat()); } else if (uniesiony?.el === el) { clearTimeout(uniesiony.tik); uniesiony.tik = setTimeout(() => { opuscPunkt(); pokazZnaczniki(); }, 5000); } };
  el.addEventListener('touchstart', e => {
    clearTimeout(tik); if (!plan.otwarty) return;
    if (e.touches.length > 1) { if (niesie) puszczony(); return; }
    x = e.touches[0].clientX; y = e.touches[0].clientY; const g = mapa.project(z.getLngLat()); dx = g.x - x; dy = g.y - y; ruszony = false;
    if (uniesiony?.el === el) { niesie = true; clearTimeout(uniesiony.tik); e.stopPropagation(); return; }
    tik = setTimeout(() => { tik = 0; opuscPunkt(); uniesiony = {i, el, tik: 0}; niesie = true; el.classList.add('luzny'); navigator.vibrate?.([25, 40, 25]); podpisz('Przesuń punkt i puść'); }, 420);
  }, {passive: true});
  el.addEventListener('touchmove', e => {
    const t = e.touches[0];
    if (!niesie) { if (Math.hypot(t.clientX - x, t.clientY - y) > 10) { clearTimeout(tik); tik = 0; } return; }
    e.preventDefault(); e.stopPropagation();
    if (!ruszony && Math.hypot(t.clientX - x, t.clientY - y) < 6) return;
    ruszony = true; z.setLngLat(mapa.unproject([t.clientX + dx, t.clientY + dy]));
  }, {passive: false});
  el.addEventListener('touchend', () => { if (tik) podpisz('Przytrzymaj punkt, żeby go przestawić'); puszczony(); }); el.addEventListener('touchcancel', puszczony);
}
function ustawPunkt(i, g) { const n = [g.lng, g.lat]; if (i === 0) plan.start = n; else plan.cele[i - 1] = n; przelicz(); }
const mysz = matchMedia('(pointer:fine)');
function pokazZnaczniki() {
  if (uniesiony) return;         // trzymany punkt nie może zniknąć spod palca, gdy trasa się doliczy
  for (const z of znaczniki) z.remove(); znaczniki = [];
  if (!mapa) return;
  const p = [plan.start, ...plan.cele];
  p.forEach((c, i) => {
    if (!c) return;
    const el = document.createElement('div'), m = meta(i); el.className = 'punkt' + (i === 0 ? ' start' : m ? ' meta' : '') + (c === plan.nowy ? ' nowy' : '') + (i - 1 === plan.wybrany ? ' wybrany' : ''); el.setAttribute('aria-label', nazwa(i));
    // ostatni punkt trasy to meta: flaga w szachownicę zamiast numeru; w pętli metą jest start, więc on dostaje małą flagę
    el.innerHTML = i === 0 ? pinezka('S', '#ff5a1f', '#1b1611', plan.powrot === 'petla' && plan.cele.length) : m ? pinezka('meta', '#ffc247', '#1b1611') : pinezka(i, '#1b1611', '#fff');
    const z = new maplibregl.Marker({element: el, draggable: plan.otwarty && mysz.matches, anchor: 'bottom'}).setLngLat(c).addTo(mapa);
    z.on('dragend', () => ustawPunkt(i, z.getLngLat())); przestawianie(el, z, i);
    znaczniki.push(z);
  });
  plan.nowy = null;
}
function rysuj() {
  if (!mapa || !mapa.getSource?.('drogi')) return;     // mapa jeszcze się wczytuje; app.js woła rysuj(), gdy skończy
  const {reszta, minione: za} = doNarysowania(), kolekcja = features => ({type: 'FeatureCollection', features}), linia = (r, p) => ({type: 'Feature', properties: {r}, geometry: {type: 'LineString', coordinates: p}});
  const dane = kolekcja(reszta.map(k => linia(k.r, k.p))), stare = kolekcja(za.map(p => linia('za', p)));
  // gdy punkt nie leży przy drodze, kropkowana linia pokazuje, skąd trasa naprawdę rusza
  const w0 = plan.wynik, pk = w0?.czesci && plan.uzyte ? [plan.od, ...plan.uzyte] : [], doDrogi = kolekcja(pk.flatMap((p, i) => w0.odsun[i] > 25 ? [linia('do', [p.slice(0, 2), w0.miejsca[i]])] : []));
  // pozostałe trasy do wyboru: blado, pod wybraną; dotknięcie wybiera
  const inne = kolekcja(plan.otwarty && !plan.liczy && w0?.warianty ? w0.warianty.filter(q => q.id !== w0.id).map(q => ({type: 'Feature', properties: {id: q.id}, geometry: {type: 'LineString', coordinates: q.czesci.flatMap(c => c.p)}})) : []);
  if (warstwyTrasy) { mapa.getSource('inne').setData(inne); mapa.getSource('trasa').setData(dane); mapa.getSource('minione').setData(stare); mapa.getSource('doDrogi').setData(doDrogi); return; }
  warstwyTrasy = true; mapa.addSource('inne', {type: 'geojson', data: inne});
  mapa.addSource('minione', {type: 'geojson', data: stare}); mapa.addSource('trasa', {type: 'geojson', data: dane}); mapa.addSource('doDrogi', {type: 'geojson', data: doDrogi});
  const przed = mapa.getStyle().layers.find(w => w.type === 'symbol')?.id, w = (a, b) => ['interpolate', ['linear'], ['zoom'], 9, a, 15, b], uklad = {'line-join': 'round', 'line-cap': 'round'};
  const warstwa = (id, source, paint, reszta = {}) => mapa.addLayer({id, type: 'line', source, layout: uklad, paint, ...reszta}, przed);
  warstwa('inne-obrys', 'inne', {'line-color': '#fff', 'line-width': w(6, 13), 'line-opacity': .8}); warstwa('inne-linia', 'inne', {'line-color': '#6f86b8', 'line-width': w(3.5, 9)});
  mapa.on('click', e => { if (!plan.otwarty || dotknijOkolicy(e.point)) return; const przy = (r, id) => mapa.queryRenderedFeatures([[e.point.x - r, e.point.y - r], [e.point.x + r, e.point.y + r]], {layers: [id]}), f = przy(4, 'inne-linia')[0] || !przy(4, 'trasa-wstega').length && przy(16, 'inne-linia')[0]; if (f) wybierzWariant(f.properties.id); });
  // przejechany kawałek leży pod spodem, więc droga powrotna tą samą drogą zostaje widoczna
  warstwa('minione-obrys', 'minione', {'line-color': '#fff', 'line-width': w(6, 13), 'line-opacity': .7});
  warstwa('minione-linia', 'minione', {'line-color': '#8f8b83', 'line-width': w(4, 9)});
  warstwa('trasa-obrys', 'trasa', {'line-color': '#fff', 'line-width': w(8, 18)});
  warstwa('trasa-wstega', 'trasa', {'line-color': KOLOR_TRASY.niebieska, 'line-width': w(5.5, 13)});
  warstwa('trasa-niepewna', 'trasa', {'line-color': '#ffc247', 'line-width': w(1.6, 4), 'line-dasharray': [2, 2]}, {filter: ['==', ['get', 'r'], 'niepewna'], layout: {'line-join': 'round'}});
  warstwa('trasa-asfalt', 'trasa', {'line-color': '#6b6862', 'line-width': w(2, 5)}, {filter: ['==', ['get', 'r'], 'asfalt'], layout: {}});
  warstwa('trasa-grunt', 'trasa', {'line-color': ['match', ['get', 'r'], 'wolno', KOLORY.wolno, KOLORY.niepewna], 'line-width': w(3, 6.5), 'line-dasharray': [1.8, .6]}, {filter: ['!=', ['get', 'r'], 'asfalt'], layout: {}});
  warstwa('doDrogi', 'doDrogi', {'line-color': '#1b1611', 'line-width': 4, 'line-dasharray': [.1, 2]});
  kolorujTrase();
}
const KOLOR_TRASY = {niebieska: '#1257e6', fioletowa: '#7a2bd6', czarna: '#1b1611'};
function kolorujTrase() {
  if (!warstwyTrasy) return;
  const k = KOLOR_TRASY[ust.kolor], widac = (id, t) => mapa.setLayoutProperty(id, 'visibility', t ? 'visible' : 'none');
  mapa.setPaintProperty('trasa-obrys', 'line-color', k ? '#fff' : '#1b1611'); mapa.setPaintProperty('trasa-wstega', 'line-color', k || '#fff6e2');
  widac('trasa-niepewna', k); widac('trasa-asfalt', !k); widac('trasa-grunt', !k);
}
/* ---------- kilka tras do wyboru ---------- */
const WARIANTY = {szybka: 'Najszybsza', bezA: 'Bez autostrad', male: 'Bocznymi', m0: 'Trasa 1', m1: 'Trasa 2', m2: 'Trasa 3'};
function pokazWarianty() {
  const l = !plan.liczy && plan.wynik?.warianty || [], d = $('warianty'); d.hidden = l.length < 2; d.style.gridTemplateColumns = `repeat(${l.length || 1},1fr)`;
  d.replaceChildren(...l.map(w => { const b = document.createElement('button'), e = (z, t) => { const x = document.createElement(z); x.textContent = t; b.append(x); }; b.type = 'button'; b.setAttribute('aria-pressed', w.id === plan.wynik.id); e('span', WARIANTY[w.id]); e('b', godz(w.sekundy).replace(/(h \d+) min/, '$1')); e('span', pl(w.metry / 1000, w.metry < 1e5 ? 1 : 0) + ' km'); const pal = paliwoNa(w.metry); if (pal) e('span', pal.zl); b.onclick = () => wybierzWariant(w.id); return b; }));
}
function wybierzWariant(id) {
  const l = plan.wynik?.warianty, w = l?.find(q => q.id === id); if (!w || plan.liczy || id === plan.wynik.id) return;
  const n = {...w, warianty: l}; plan.wariant = id; nowaTrasa(n); plan.wynik = n; zapisz(); rysuj(); odswiez(); podpisz(WARIANTY[id]);
}
function pokazCala() {
  let a = 180, b = 90, c = -180, d = -90;
  for (const k of (plan.otwarty && plan.wynik.warianty || [plan.wynik]).flatMap(w => w.czesci)) for (const [x, y] of k.p) { a = Math.min(a, x); b = Math.min(b, y); c = Math.max(c, x); d = Math.max(d, y); }
  mapa?.fitBounds([[a, b], [c, d]], {padding: margines(), bearing: 0, maxZoom: 15, duration: 700}); ustawTryb('polnoc');
}

$('proporcja').oninput = e => { plan.cel = +e.target.value; $('proporcjaIle').textContent = plan.cel + '%'; };
$('proporcja').onchange = () => przelicz();
$('niepewne').onclick = () => { plan.niepewne = !plan.niepewne; przelicz(); };
document.querySelectorAll('#powrot button').forEach(b => { b.onclick = () => { plan.powrot = b.value; przelicz(true); }; });
$('planCofnij').onclick = () => { if (plan.cele.length) plan.cele.pop(); else plan.start = null; przelicz(); };
// „Jedź” bez włączonego GPS-u od razu go włącza
$('planAnuluj').onclick = anulujPlan;
$('planGotowe').onclick = () => { if (plan.wynik?.czesci) pobierzMape(plan.wynik.czesci.flatMap(c => c.p)); otworzPlan(false); if (jazdaPo && nasluch == null) ruszGps(); };
$('trasaMenu').onclick = () => { otworzPlan(true); if (plan.wynik?.czesci) pokazCala(); };

// przytrzymanie palca na mapie stawia punkt; ruch, drugi palec albo dotknięcie znacznika to nie to
function sluchajPalca() {
  const m = mapa.getCanvasContainer(); let tik = 0, x = 0, y = 0;
  const krag = $('krag'), stop = () => { clearTimeout(tik); tik = 0; krag.hidden = true; };
  const punkt = (cx, cy) => { const r = m.getBoundingClientRect(), g = mapa.unproject([cx - r.left, cy - r.top]); dodajPunkt([g.lng, g.lat]); };
  m.addEventListener('touchstart', e => { stop(); if (e.touches.length > 1 || e.target.closest('.punkt,.zgl')) return; x = e.touches[0].clientX; y = e.touches[0].clientY; tik = setTimeout(() => { stop(); punkt(x, y); }, 550); krag.style.left = x + 'px'; krag.style.top = y + 'px'; krag.hidden = false; }, {passive: true});
  m.addEventListener('touchmove', e => { if (Math.hypot(e.touches[0].clientX - x, e.touches[0].clientY - y) > 12) stop(); }, {passive: true});
  for (const n of ['touchend', 'touchcancel']) m.addEventListener(n, stop, {passive: true});
  // myszką: prawy przycisk
  m.addEventListener('contextmenu', e => { e.preventDefault(); if (e.pointerType !== 'touch') punkt(e.clientX, e.clientY); });
}
// przyciski na mapie stoją zawsze tuż nad dolną belką, niezależnie od jej wysokości
// gdy panel zajmuje prawie cały ekran, na przyciski nie ma już miejsca; pod wysuniętym menu stoją tam, gdzie stały
function ustawNad() {
  if (wysuw) return; const h = $('belka').offsetHeight + podPanelem(); document.documentElement.style.setProperty('--nad', h + 'px');
  document.body.classList.toggle('wysoko', plan.otwarty && !poziomo() && innerHeight - h < (innerHeight > 720 ? 330 : 190));
}
new ResizeObserver(ustawNad).observe($('belka')); addEventListener('resize', ustawNad);

// trasa w linku: #t=długość,szerokość;…&g=procent gruntówek&n=czy niepewne; nic nie idzie na serwer
async function wyslijTrase(t, linia, tekst) {
  const l = bezDomu([t.start, ...t.cele], linia, t.powrot); if (!l) { podpisz('Cała trasa jest blisko domu, więc jej nie wysyłam'); return; }
  const u = `${location.origin}${location.pathname}#t=${l.map(p => p.slice(0, 2).map(x => x.toFixed(5)).join(',')).join(';')}&g=${t.cel}&n=${+t.niepewne}${t.powrot ? '&p=' + t.powrot : ''}${t.wariant ? '&d=' + t.wariant : ''}`;
  try { if (navigator.share) await navigator.share({title: 'Gruntówki', text: tekst, url: u}); else { await navigator.clipboard.writeText(u); podpisz('Link skopiowany'); } } catch {}
}
const opisKm = (metry, udzial) => `${pl(metry / 1000, 1)} km, ${Math.round(udzial)}% gruntówek`;
$('trasaWyslij').onclick = () => {
  if (!poczatek()) { podpisz('Najpierw ustaw start'); return; }
  const w = plan.wynik?.czesci && !plan.liczy ? plan.wynik : null;
  wyslijTrase({...stanPlanu(), start: poczatek()}, w ? w.czesci.flatMap(c => c.p) : [], w ? 'Trasa ' + opisKm(w.metry, w.udzial) : 'Trasa');
};
function zLinku() {
  const z = new URLSearchParams(location.hash.slice(1)), p = (z.get('t') || '').split(';').map(x => x.split(',').map(Number));
  if (p.length < 2 || !p.every(x => x.length === 2 && x.every(Number.isFinite) && Math.abs(x[0]) <= 180 && Math.abs(x[1]) <= 90)) return false;
  zapamietaj(); Object.assign(plan, {zapis: null, start: p[0], zMapy: true, cele: p.slice(1, 30), cel: Math.max(0, Math.min(100, Math.round((Number(z.get('g')) || 0) / 5) * 5)), niepewne: z.get('n') !== '0', powrot: ['petla', 'asfalt'].includes(z.get('p')) ? z.get('p') : '', wariant: Object.hasOwn(WARIANTY, z.get('d') || '') ? z.get('d') : ''});
  history.replaceState(null, '', location.pathname + location.search);
  otworzPlan(true); przelicz(true, true); return true;
}
addEventListener('hashchange', zLinku);
// opony szosowe: suwak sam staje na asfalcie; po zmianie na auto terenowe wraca tam, gdzie był. Kierowca może go potem przestawić
let celTerenowy = null;
function suwakDlaAuta() {
  if (auto().opony === 'szosa') { if (celTerenowy == null) celTerenowy = plan.cel || 70; plan.cel = 0; }
  else if (celTerenowy != null) { plan.cel = celTerenowy; celTerenowy = null; }
}
// woła to ostatni skrypt, gdy znane są już zgłoszenia blokujące drogi
function startPlan() {
  suwakDlaAuta();
  postep = wczytaj(POSTEP, null);
  if (!zLinku()) try {
  const z = JSON.parse(localStorage.getItem(TRASA));
  if (z?.cele?.length && z.start) { Object.assign(plan, {start: z.start, zMapy: true, cele: z.cele, cel: z.cel, niepewne: z.niepewne, powrot: z.powrot || '', wariant: z.wariant || '', zapis: z.zapis || null}); przelicz(false, true); }
  } catch {}
  odswiez();
}
