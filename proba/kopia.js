'use strict';
// Kopia danych na koncie: ustawienia, miejsca, auta, zapisane trasy, historia jazd, licznik i spis moich zgłoszeń. Jeden wiersz na konto w tabeli „kopie”.
// Rusza dopiero po informacji o prywatności. Bieżącego położenia i pobranych map nie wysyłam.
// W bazie każda lista to {id: [kiedy zmienione, dane]}, a po usunięciu {id: [kiedy]}. Przy łączeniu wygrywa nowsza zmiana, osobno dla każdej pozycji.
const KOPIA = 'gruntowkiproba-kopia', LISTY_K = ['ustawienia', 'miejsca', 'auta', 'trasy', 'historia', 'punkty'], ROK = 365 * 864e5;
const KLUCZE_K = {ustawienia: 'ustawienia', tlo: 'ustawienia', miejsca: 'miejsca', auta: 'auta', zapisane: 'trasy', historia: 'historia', zgloszenia: 'punkty'};
// kop: {kto: konto, zgoda, pytaj, wyl: wyłączona, zmW: przełącznik czeka na wysłanie, stop: dane z innego konta, znak: ostatnia znana kopia, probuje: znak wysyłany, kiedy: ostatnia udana,
//   w: {lista: {id: [skrót, kiedy]}}, us: {lista: {id: kiedy usunięte}}, nowe: {lista: numer}, brak: {lista: 1, gdy część danych z bazy nie zmieściła się w telefonie}, g: metry z licznika już policzone w bazie}
const nowaKop = () => ({kto: '', zgoda: null, pytaj: false, wyl: false, zmW: false, stop: false, znak: '', probuje: '', probujeG: 0, kiedy: 0, w: {}, us: {}, nowe: {}, brak: {}, g: 0, nr: 0});
let kop = {...nowaKop(), ...wczytaj(KOPIA, {})}, kopPewna = false, kopBlad = '', kopTik = 0; const zmienioneK = new Set(), resztaK = {};
const zachowajKop = () => zachowaj(KOPIA, kop);
const kopiaDziala = () => !!(ek && kop.kto === ek.id && kop.znak && !kop.wyl && !kop.zmW && !kop.stop);
// czy baza ma już tabelę na kopie; bez niej niczego nie pokazuję i niczego prywatnego nie wysyłam
const kopiaJest = () => !!(ek && (kop.znak || kop.pytaj || kop.zgoda != null || kop.stop));
// kolejność pól w obiekcie bywa różna, a dane te same
const kan = d => JSON.stringify(d, (k, v) => v && typeof v === 'object' && !Array.isArray(v) ? Object.fromEntries(Object.entries(v).sort(([a], [b]) => a < b ? -1 : 1)) : v);
function skrotK(d) { let a = 0xdeadbeef, b = 0x41c6ce57; for (const z of kan(d)) { const c = z.codePointAt(0); a = Math.imul(a ^ c, 2654435761); b = Math.imul(b ^ c, 1597334677); } return (a >>> 0).toString(36) + (b >>> 0).toString(36); }

/* ---------- co jest w telefonie ---------- */
// nietknięte „Moje auto” to nie dane; auto bez klucza dostaje go tutaj
const czysteAuto = a => a.n === 'Moje auto' && !a.m && !a.szer && !a.wys && !a.przes && !a.spal && !a.kolor && a.opony === 'AT';
const zTrasami = (wez, daj, klucz) => ({
  zbierz: () => new Map(wez().map(t => { const {id, ...d} = t; return [id, d]; })),
  wstaw(id, d) { const t = {...d, id}; if (!dobraTrasa(t)) return false; const o = wez().find(x => x.id === id); if (o) { for (const k in o) if (!(k in t)) delete o[k]; Object.assign(o, t); } else daj([...wez(), t]); },
  usun(id) { daj(wez().filter(x => x.id !== id)); }, odNowa: () => daj(wczytajTrasy(klucz)), klucz});
const TELEFON_K = {
  // głos zależy od telefonu, więc jego wyboru nie przenoszę
  ustawienia: {
    zbierz: () => { const {glos, ...u} = ust; return new Map([...Object.entries(u), ['_tlo', tlo.stoi ? tlo.nr : -1], ['_glos', mowi]]); },
    domyslne: (id, d) => d === ({_tlo: -1, _glos: true}[id] ?? UST0[id]),
    wstaw(id, d) {
      if (id === '_tlo') { if (!TLA[d] && d !== -1) return false; tlo.stoi = d >= 0; if (tlo.stoi) tlo.nr = d; } else if (id === '_glos') mowi = !!d;
      else if (Object.hasOwn(ust, id) && typeof ust[id] === typeof d) ust[id] = d; else return false;
    }, usun() {},
    po() { zachowaj(USTAW, ust); zachowaj(TLO, tlo); try { localStorage.setItem(GLOS, mowi ? '1' : '0'); } catch {} pokazGlos(); pokazUstawienia(); kolorujTrase(); zastosujTryb(); if (mapa) rysujZnacznik(); if (naStarcie()) pokazTlo(tlo.nr); odswiez(); }
  },
  miejsca: {
    zbierz: () => new Map(miejsca.filter(m => m.p).map(m => [m.n, m.p])),
    wstaw(n, p) { const m = miejsca.find(x => x.n === n); if (!Array.isArray(p) || !poprawne({n, p})) return false; if (m) m.p = p; else miejsca.push({n, p}); },
    usun(n) { const m = miejsca.find(x => x.n === n); if (STALE.includes(n)) { if (m) m.p = null; } else miejsca = miejsca.filter(x => x !== m); }, po: () => zmienioneMiejsca()
  },
  auta: {
    zbierz: () => new Map([...garaz.auta.filter(a => !czysteAuto(a)).map(a => { a.k ||= nowyId(); const {k, ...d} = a; return [k, d]; }), ...Object.entries(garaz.ceny).filter(([, c]) => c).map(([k, c]) => ['_cena:' + k, c])]),
    wstaw(k, d) {
      if (k.startsWith('_cena:')) { const p = k.slice(6); if (!Object.hasOwn(CENY, p) || !cena(d)) return false; garaz.ceny[p] = d; return; }
      const a = {...d, k}, o = garaz.auta.find(x => x.k === k); if (!naprawAuto(a)) return false; if (o) { for (const x in o) if (!(x in a)) delete o[x]; Object.assign(o, a); return; }
      if (garaz.auta.length === 1 && czysteAuto(garaz.auta[0])) garaz.auta = [a]; else if (garaz.auta.length < 12) garaz.auta.push(a); else return false;
    },
    usun(k) {
      if (k.startsWith('_cena:')) { garaz.ceny[k.slice(6)] = 0; return; } const teraz = auto(); garaz.auta = garaz.auta.filter(a => a.k !== k); if (!garaz.auta.length) garaz.auta = [nowe('Moje auto')]; garaz.nr = Math.max(0, garaz.auta.indexOf(teraz));
    }, po: () => { garaz.nr = Math.min(garaz.nr, garaz.auta.length - 1); zmienioneAuto(); }
  },
  trasy: {...zTrasami(() => trasy, l => { trasy = l; }, 'gruntowkiproba-zapisane'), po: () => zachowajTrasy()},
  historia: {...zTrasami(() => historia, l => { historia = l; }, 'gruntowkiproba-historia'), po: () => { historia = historia.sort((a, b) => a.kiedy - b.kiedy).slice(-ILE_HISTORII); while (!zachowajHistorie() && historia.length > 1) historia = historia.slice(Math.ceil(historia.length / 2)); }},
  // patrol żyje 3 godziny, więc go nie kopiuję; zdjęcia są przy zgłoszeniu w bazie
  punkty: {
    zbierz: () => new Map(zgloszenia.filter(z => !z.cudze && z.t !== 'patrol').map(z => [z.id, {g: z.g, t: z.t, w: z.w, cm: z.cm || 0, p: z.p, kiedy: z.kiedy, uwaga: z.uwaga || '', ...(z.dla !== undefined && {dla: z.dla})}])),
    wstaw(id, d) { const z = zgloszenia.find(x => x.id === id), n = {...d, id}; if (!poprawneZ(n)) return false; if (z) { if (!('dla' in d)) delete z.dla; Object.assign(z, n); } else zgloszenia.push(n); },
    usun(id) { const z = zgloszenia.find(x => x.id === id); zgloszenia = zgloszenia.filter(x => x !== z); if (z?.zdj) usunZdjecia(id); if (ek) delete ek.wyslane[id]; }, odNowa: () => { zgloszenia = wczytaj(ZGL, []).filter(poprawneZ); }, klucz: 'gruntowkiproba-zgloszenia',
    po() { zachowaj(ZGL, zgloszenia); rysujZgl(); pokazListe(); podpiszMenuZ(); const n = doUzupelnienia(); $('zglosIle').hidden = !n; $('zglosIle').textContent = n; }
  }
};

/* ---------- co się zmieniło ---------- */
// porównuję listę z ostatnim zapamiętanym stanem i przy zmienionych pozycjach stawiam bieżący czas, także bez zasięgu i bez konta
function przejrzyjK(l, start) {
  const T = TELEFON_K[l], cur = T.zbierz(), pierwszy = !kop.w[l], w = kop.w[l] ||= {}, us = kop.us[l] ||= {}, teraz = Date.now(); let zm = false;
  for (const [id, d] of cur) {
    const h = skrotK(d), o = w[id]; if (o?.[0] === h) continue;
    // dane sprzed tej wersji mają najstarszy możliwy czas, a ustawienia, których nikt nie ruszał, nie liczą się wcale
    w[id] = [h, !o && T.domyslne?.(id, d) ? 0 : pierwszy ? 1 : teraz]; delete us[id]; zm = true;
  }
  // z pełnej historii najstarszy przejazd wypada sam, a po otwarciu apki brakuje tylko tego, czego telefon nie zdołał zapisać: to nie są usunięcia
  for (const id in w) if (!cur.has(id)) { delete w[id]; if (start) { kop.brak[l] = 1; continue; } if (l !== 'historia' || cur.size < ILE_HISTORII) us[id] = teraz; zm = true; }
  for (const id in us) if (teraz - us[id] > ROK) delete us[id];
  if (zm) kop.nowe[l] = ++kop.nr; return zm;
}
function przejrzyjZmienione() { clearTimeout(kopTik); let zm = false; for (const l of zmienioneK) zm = przejrzyjK(l) || zm; zmienioneK.clear(); if (zm) { zachowajKop(); chmuraPozniej(); } }
// woła to zachowaj() z ustawienia.js i zapis tras
function kopiaZmiana(klucz) { const l = KLUCZE_K[klucz.slice(15)]; if (!l) return; zmienioneK.add(l); clearTimeout(kopTik); kopTik = setTimeout(przejrzyjZmienione, 300); }

/* ---------- łączenie z tym, co jest na koncie ---------- */
function scalK(r) {
  let doszlo = 0;
  for (const l of LISTY_K) {
    const T = TELEFON_K[l], w = kop.w[l] ||= {}, us = kop.us[l] ||= {}, zdalne = r[l] && typeof r[l] === 'object' ? r[l] : {}; let ruszane = false, wyslij = false; resztaK[l] = {}; delete kop.brak[l];
    const mam = T.zbierz();
    for (const [id, x] of Object.entries(zdalne)) {
      if (!Array.isArray(x) || !Number.isFinite(x[0])) continue; const [t, d] = x, tu = w[id]?.[1] ?? us[id] ?? -1;
      if (x.length < 2) { if (w[id]) { if (t >= tu) { T.usun(id); delete w[id]; us[id] = t; ruszane = true; } else wyslij = true; } else us[id] = Math.max(t, us[id] || 0); continue; }
      if (us[id] >= t) { wyslij = true; continue; }
      if (w[id] && (tu > t || skrotK(d) === w[id][0])) { if (tu > t) wyslij = true; else w[id][1] = t; continue; }
      if (T.wstaw(id, d) === false) { if (!w[id]) { resztaK[l][id] = x; kop.brak[l] = 1; } continue; }
      if (!w[id] && !mam.has(id)) doszlo++; w[id] = [skrotK(d), t]; delete us[id]; ruszane = true;
    }
    for (const id in w) if (!(id in zdalne) && w[id][1]) wyslij = true; for (const id in us) if (!(id in zdalne)) wyslij = true;
    if (ruszane) {
      T.po();
      // liczy się to, co naprawdę zapisało się w telefonie: czego pamięć nie przyjęła, tego nie uznaję potem za usunięte
      const jest = T.klucz ? new Set(wczytaj(T.klucz, []).map(x => x.id)) : null; if (jest && Object.keys(w).some(id => !jest.has(id))) T.odNowa(); const cur = T.zbierz();
      for (const id in w) { if (jest ? jest.has(id) : cur.has(id)) { w[id][0] = skrotK(cur.get(id) ?? null); continue; } delete w[id]; if (zdalne[id]?.length > 1 && !(l === 'historia' && cur.size >= ILE_HISTORII)) { resztaK[l][id] = zdalne[id]; kop.brak[l] = 1; } }
    }
    if (wyslij) kop.nowe[l] = ++kop.nr;
  }
  // licznik: do kilometrów z konta dokładam to, co przejechał ten telefon
  const S = (Number(r.kilometry) || 0) * 1000, n = S + Math.max(0, grunt - kop.g); if (Math.abs(n - grunt) >= 1) { gruntPrzed += n - grunt; grunt = n; zachowaj(GRUNT, Math.round(grunt)); } kop.g = S;
  return doszlo;
}
function doBazyK(l) {
  const w = kop.w[l] || {}, o = {...resztaK[l]}; for (const [id, d] of TELEFON_K[l].zbierz()) if (w[id]?.[1]) o[id] = [w[id][1], d]; for (const [id, t] of Object.entries(kop.us[l] || {})) if (!o[id]) o[id] = [t]; return o;
}

/* ---------- rozmowa z bazą ---------- */
const nowyId = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 8), pisze = () => ['INPUT', 'TEXTAREA'].includes(document.activeElement?.tagName) && !!document.activeElement.closest('dialog[open]');
// nowe konto na telefonie z cudzymi danymi: nie mieszam ich, kopię włącza się wtedy ręcznie
function kontoK() { if (!ek || kop.kto === ek.id) return; const obce = !!kop.kto; if (obce) { kop = {...nowaKop(), stop: true}; for (const l of LISTY_K) przejrzyjK(l); } kop.kto = ek.id; zachowajKop(); }
const bezKopii = () => { kop = nowaKop(); for (const l of LISTY_K) przejrzyjK(l); zachowajKop(); };
async function kopia() {
  kontoK(); kopPewna = false; if (kop.stop) { kopPewna = true; return; }
  const ja = ek, trwa = () => ek === ja, wiersz = p => api(`${wpisy('kopie')}?perPage=1${p}&${filtr(`uzytkownik="${ja.id}"`)}`).then(w => w.items[0]);
  try {
    przejrzyjZmienione(); clearTimeout(synTik);
    for (let raz = 0; raz < 4; raz++) {
      const r = await wiersz('&fields=id,znak,wylaczona'); if (!trwa()) return;
      if (!r && kop.zgoda == null) { kop.znak = ''; kop.pytaj = true; break; } kop.pytaj = false; const znak = nowyId();
      const wszystko = () => ({...Object.fromEntries(LISTY_K.map(l => [l, doBazyK(l)])), kilometry: Math.round(grunt) / 1000}), puste = {...Object.fromEntries(LISTY_K.map(l => [l, {}])), kilometry: 0};
      const udane = (nowe, g) => { kop.znak = znak; kop.probuje = ''; for (const l in nowe) if (kop.nowe[l] === nowe[l]) delete kop.nowe[l]; if (g != null) kop.g = g; kop.kiedy = Date.now(); };
      if (!r) {
        const wyl = !kop.zgoda || kop.wyl, nowe = {...kop.nowe}, g = Math.round(grunt); kop.wyl = wyl;
        // drugi telefon mógł założyć ją przed chwilą
        try { await api(wpisy('kopie'), 'POST', {uzytkownik: ja.id, znak, wylaczona: wyl, ...(wyl ? puste : wszystko())}); } catch (e) { if (e.kod === 400 && raz < 2) continue; throw e; }
        if (!trwa()) return; kop.zmW = false; udane(nowe, wyl ? null : g); break;
      }
      kop.zgoda = true; const zmien = d => api(`${wpisy('kopie')}/${r.id}`, 'PATCH', {bylo: r.znak, znak, ...d}).then(() => true, e => { if (e.kod === 404) return false; throw e; });
      // przełącznik ruszony w tym telefonie: wyłączenie od razu czyści kopię w bazie
      if (kop.zmW && r.wylaczona !== kop.wyl) { const wyl = kop.wyl, nowe = {...kop.nowe}, g = Math.round(grunt); if (!await zmien({wylaczona: wyl, ...(wyl ? puste : wszystko())})) continue; if (!trwa()) return; if (kop.wyl === wyl) kop.zmW = false; udane(nowe, wyl ? null : g); break; }
      kop.zmW = false; kop.wyl = r.wylaczona; if (kop.wyl) { kop.znak = r.znak; break; }
      // mój poprzedni zapis doszedł, zginęła tylko odpowiedź
      if (r.znak === kop.probuje) { kop.znak = r.znak; kop.g = kop.probujeG; kop.probuje = ''; }
      if (r.znak !== kop.znak || LISTY_K.some(l => kop.brak[l] && kop.nowe[l])) {
        if (pisze()) break; const pierwsza = !kop.znak, p = await wiersz(''); if (!trwa()) return; if (!p) continue;
        przejrzyjZmienione(); clearTimeout(synTik); const ile = scalK(p); kop.znak = p.znak; zachowajKop(); pokazStart(); if (pierwsza && ile) podpisz('Wczytałem dane z Twojego konta', 4000); if (p.znak !== r.znak) continue;
      }
      const l = LISTY_K.filter(l => kop.nowe[l]), g = Math.round(grunt), dg = Math.abs(g - kop.g);
      if (l.length || dg >= 1000 || dg >= 1 && srednia < 1.5) {
        const nowe = {...kop.nowe}; kop.probuje = znak; kop.probujeG = g; zachowajKop();
        if (!await zmien({...Object.fromEntries(l.map(l => [l, doBazyK(l)])), kilometry: g / 1000})) continue; if (!trwa()) return; udane(nowe, g);
      } else kop.kiedy = Date.now();
      break;
    }
    kopPewna = true; kopBlad = '';
  } catch (e) { if (e.kod === 401) throw e; dz('kopia: ' + (e.kod ? `${e.kod} ${e.message}` : e.name)); kopBlad = e.kod === 400 || e.kod === 413 ? 'Baza nie przyjęła ostatniej kopii. Zgłoś błąd w aplikacji.' : ''; }
  finally { if (trwa()) zachowajKop(); }
}

/* ---------- informacja i przełącznik ---------- */
// raz na konto, tylko na ekranie startowym i na postoju; dopóki ktoś nie odpowie, nic prywatnego nie wychodzi
function pytajOKopie() { if (kop.pytaj && ek?.n && naStarcie() && srednia < 1.5 && !document.querySelector('dialog[open]')) { $('kopiaOkno').showModal(); $('kopiaOkno').scrollTop = 0; } }
const odpowiedzK = tak => () => { kop.zgoda = tak; kop.wyl = !tak; kop.pytaj = false; zachowajKop(); zgodaK(tak); $('kopiaOkno').close(); podpisz(tak ? 'Zapisuję dane na koncie' : 'Dane zostają w telefonie. Kopię włączysz w „Moje konto”', 4000); synchronizuj(); };
$('kopiaTak').onclick = odpowiedzK(true); $('kopiaNie').onclick = odpowiedzK(false);
function przelaczKopie() {
  if (kop.pytaj) { $('grupyOkno').close(); $('kopiaOkno').showModal(); return; }
  if (kop.stop) { if (!confirm('W tym telefonie są dane z innego konta: miejsca, auta, trasy i punkty. Dołączyć je do tego konta?')) return; kop.stop = false; }
  else { if (!kop.wyl && !confirm('Wyłączyć kopię? Z serwera znikną ustawienia, miejsca, auta, trasy, historia jazd i prywatne punkty. W telefonie zostaną. To, co widzi grupa albo Społeczność, się nie zmieni.')) return; kop.wyl = !kop.wyl; kop.zmW = true; zgodaK(!kop.wyl); }
  zachowajKop(); pokazGrupy(true); synchronizuj();
}
const kiedyK = t => { const d = new Date(t), g = d.toLocaleTimeString('pl-PL', {hour: '2-digit', minute: '2-digit'}); return d.toDateString() === new Date().toDateString() ? `dziś o ${g}` : `${d.toLocaleDateString('pl-PL')} o ${g}`; };
const opisK = () => kop.pytaj ? 'Kopia ruszy, gdy przeczytasz informację. Dotknij, żeby ją otworzyć.' : kop.stop ? 'W tym telefonie są dane z innego konta, dlatego kopia nie ruszyła sama.' : kop.wyl ? (kop.zmW ? 'Kopia zniknie z serwera, gdy będzie zasięg.' : 'Prywatne punkty i ustawienia są tylko w tym telefonie. Gdy go stracisz, przepadną.') :
  kopBlad || (kop.kiedy ? `Ostatnia kopia: ${kiedyK(kop.kiedy)}.` : 'Pierwsza kopia czeka na zasięg.') + ' Po zalogowaniu na nowym telefonie dane wrócą same. Widzisz je Ty i Romek, który prowadzi aplikację.';

if (BAZA) {
  addEventListener('pagehide', () => { if (zmienioneK.size) przejrzyjZmienione(); });
  addEventListener('DOMContentLoaded', () => { for (const l of LISTY_K) przejrzyjK(l, true); zachowajKop(); for (const o of ['grupyOkno', 'betaOkno', 'witaj', 'ktoreOkno', 'noweOkno']) $(o)?.addEventListener('close', () => setTimeout(pytajOKopie, 400)); });
}
