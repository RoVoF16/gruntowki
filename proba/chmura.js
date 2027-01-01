'use strict';
// Konto, grupy, wspólne zgłoszenia i trasy: przez bazę PocketBase. Bez adresu w BAZA nic się tu nie dzieje i apka działa tylko w telefonie.
// Innym pokazuję wyłącznie: ksywkę, zgłoszenia i trasy z ustawieniem „Kto widzi”, auta włączone do pokazania i, po włączeniu, to, że apka jest otwarta. W Społeczności zgłoszenia są bez autora: czytam je z widoku „mapa”, w którym go nie ma. Prywatne punkty i reszta danych idą do bazy tylko dla właściciela konta (kopia.js). Bieżącego położenia nie wysyłam, chyba że ktoś sam dołączy je do wiadomości na czacie (czat.js).
const BAZA = 'https://gruntowki.taile19750.ts.net';
const EKIPA = 'gruntowkiproba-konto', LOGOWANIE = 'gruntowkiproba-logowanie', ZAPROSZENIE = 'gruntowkiproba-zaproszenie', POWROT = location.origin + location.pathname.replace(/index\.html$/, '');
const DOBA = 864e5, CO_ILE = 2 * 60000;
// ek: {token, id, n: ksywka, bz: nie przyjmuję zaproszeń, pryw: widziana wersja Prywatności, zap: zaproszenia po ksywce [{id, g, kogo, stan, n: kto zaprasza, gn: nazwa grupy}], ukryj: status online, obs: wpis obecności, gr: grupy, wyslane: {id zgłoszenia: {sid, s: podpis, f: wersja zdjęć}}, usun: [sid], niema: [sid], jest: [sid], zgody: [[dokument, wersja, czy]] do zapisania, tresci: [zgłoszenie cudzej treści] do wysłania, reg: przyjęta wersja regulaminu, trasy: od innych, tr: {id trasy: {sid, g}}, au: {klucz auta: {sid, s}}, widz: {grupa: kiedy oglądałem}}
// gr: [{id, n: nazwa, r: rodzaj, w: wejście, zal: założyciel, cz: moje członkostwo, rola, stan, osob, online, ludzie: [{cz, u, n, rola, stan, auta, online}]}]
let ek = BAZA ? wczytaj(EKIPA, null) : null, synTrwa = false, synJeszcze = false, synTik = 0, synKiedy = 0, synBlad = '';
if (!ek || typeof ek.token !== 'string' || typeof ek.wyslane !== 'object' || !Array.isArray(ek.gr)) ek = null;
if (ek) { ek.zgody ||= []; ek.tresci ||= []; }
const zachowajEk = () => { if (ek) zachowaj(EKIPA, ek); else try { localStorage.removeItem(EKIPA); } catch {} };
// bez konta ze zgłoszeń zostają same patrole
const bezKonta = () => !!BAZA && !ek, wEkipie = () => !!ek;
const moje = () => ek ? ek.gr.filter(g => g.stan === 'czlonek') : [], prywatne = () => moje().filter(g => g.r !== 'spolecznosc'), spolecznosc = () => ek?.gr.find(g => g.r === 'spolecznosc'), grupa = id => ek?.gr.find(g => g.id === id);
// zgłoszenia ze Społeczności nie mają autora: zamiast ksywki jest jej nazwa
const ANONIM = 'Społeczność', wSpol = id => !!id && grupa(id)?.r === 'spolecznosc';
const szefuje = g => g && (g.zal === ek?.id || g.rola === 'pomocnik' && g.stan === 'czlonek');
const czekaj = ms => new Promise(r => setTimeout(r, ms));
async function api(sciezka, metoda = 'GET', dane, bezTokenu) {
  for (let raz = 0; ; raz++) {
    const plik = dane instanceof FormData, tresc = plik ? dane : dane && JSON.stringify(dane), r = await fetch(`${BAZA}/api/${sciezka}`, {method: metoda, cache: 'no-store', signal: AbortSignal.timeout(plik || tresc?.length > 2e5 ? 60000 : 20000),
      headers: {...(ek && !bezTokenu && {Authorization: ek.token}), ...(dane && !plik && {'Content-Type': 'application/json'})}, body: tresc});
    // baza prosi, żeby zwolnić
    if (r.status === 429 && raz < 3) { await czekaj(3000 + raz * 2000); continue; }
    const w = r.status === 204 ? null : await r.json().catch(() => null); if (!r.ok) throw Object.assign(new Error(w?.message || ''), {kod: r.status, pola: w?.data}); return w;
  }
}
const wpisy = t => `collections/${t}/records`, filtr = f => 'filter=' + encodeURIComponent(f), naDate = t => new Date(t).toISOString().replace('T', ' '), kto = r => String(r.expand?.autor?.ksywka || 'Ktoś').slice(0, 24);
async function wszystkie(t, f, reszta = '', stron = 6) {
  const l = []; let str = 1, ile = 1; do { const w = await api(`${wpisy(t)}?perPage=500&page=${str}${f ? '&' + filtr(f) : ''}${reszta}`); l.push(...w.items); ile = Math.min(stron, w.totalPages); } while (++str <= ile); return l;
}

/* ---------- zaproszenie i logowanie ---------- */
// #zapros=grupa.kod; część po krzyżyku nie trafia do serwera strony
const czytajZapr = t => { const m = String(t).match(/#zapros=([a-z0-9]{15})\.([a-z0-9]{20,40})/); return m && {g: m[1], k: m[2]}; };
const linkZapr = (g, k) => `${POWROT}#zapros=${g}.${k}`;
// konto zakłada się bez zaproszenia; link jest potrzebny tylko do wejścia do grupy. Kod zostaje w adresie do zalogowania, żeby „Otwórz w Chrome” z Messengera go nie zgubiło
const bezKoduWAdresie = () => { if (czytajZapr(location.hash)) history.replaceState(null, '', location.pathname + location.search); };
function zaprZLinku() {
  const z = BAZA && czytajZapr(location.hash); if (!z) return; if (ek) bezKoduWAdresie(); przyjmijZapr(z);
}
function przyjmijZapr(z) {
  zachowaj(ZAPROSZENIE, {...z, kiedy: Date.now()});
  if (!ek) { otworzBeta(); return; }
  otworzGrupy(); podpisz('Dołączam do grupy…', 4000); synchronizuj();
}
const mamZapr = () => { const z = wczytaj(ZAPROSZENIE, null); return z?.g && z.k ? z : null; }, bezZapr = () => { try { localStorage.removeItem(ZAPROSZENIE); } catch {} };
let logujeSie = false;
async function zaloguj() {
  if (logujeSie) return; logujeSie = true;
  try {
    const d = (await api('collections/users/auth-methods', 'GET', null, true)).oauth2.providers.find(x => x.name === 'google' || x.name === 'oidc'); if (!d) throw 0;
    zachowaj(LOGOWANIE, {d: d.name, v: d.codeVerifier, s: d.state, kiedy: Date.now()}); location.href = d.authURL + encodeURIComponent(POWROT);
  } catch (e) { dz('logowanie: ' + (e.kod || e.name || 'błąd')); podpisz('Nie mogę połączyć się z bazą. Spróbuj, gdy będzie zasięg', 4000); }
  finally { setTimeout(() => { logujeSie = false; }, 3000); }
}
// Google odsyła tu z kodem w adresie; przyjmuję go tylko wtedy, gdy logowanie zaczęło się w tym telefonie
const wracaZLogowania = () => { const q = new URLSearchParams(location.search); return !!(BAZA && q.get('state') && (q.get('code') || q.get('error'))); };
async function wrocZLogowania() {
  if (!wracaZLogowania()) return; const q = new URLSearchParams(location.search), kod = q.get('code'), l = wczytaj(LOGOWANIE, null);
  history.replaceState(null, '', location.pathname); try { localStorage.removeItem(LOGOWANIE); } catch {}
  if (!kod || l?.s !== q.get('state') || Date.now() - l.kiedy > 15 * 60000) { otworzBeta('Logowanie przerwane. Spróbuj jeszcze raz.'); return; }
  const z = mamZapr();
  try {
    const w = await api('collections/users/auth-with-oauth2', 'POST', {provider: l.d, code: kod, codeVerifier: l.v, redirectURL: POWROT, ...(z && {createData: {grupa: z.g, kod: z.k}})}, true);
    ek = {token: w.token, id: w.record.id, n: '', ukryj: true, reg: REGULAMIN, pryw: PRYWATNOSC, zgody: [['regulamin', REGULAMIN, true]], tresci: [], obs: '', gr: [], wyslane: {}, usun: [], niema: [], jest: [], trasy: [], tr: {}, au: {}, widz: {}}; ktoJa(w.record); kontoK(); dz('zalogowany');
    // zgłoszenia sprzed logowania zostają moje, dopóki ich nie udostępnię
    for (const x of zgloszenia) if (!x.cudze && x.dla === undefined) x.dla = 'pytam';
    zgloszenia = zgloszenia.filter(x => !x.cudze); zachowaj(ZGL, zgloszenia); zachowajEk(); zachowaj(BETA, WERSJA); rysujZgl(); pokazListe(); pokazGrupy();
    // po zalogowaniu zostaje ekran startowy; nowe konto pyta najpierw o ksywkę
    if (!ek.n) otworzKsywke(); synchronizuj();
  } catch (e) {
    dz('logowanie odrzucone: ' + (e.kod || e.name));
    otworzBeta(!e.kod ? 'Brak połączenia z bazą. Spróbuj, gdy będzie zasięg.' : 'Nie udało się zalogować. Spróbuj jeszcze raz. Gdy to nie pomoże, napisz: gruntowki.app@gmail.com.');
  }
}
function ktoJa(r) { ek.id = r.id; ek.n = String(r.ksywka || '').slice(0, 24); ek.bz = !!r.bez_zaproszen; }
function wyloguj() {
  ek = null; synBlad = ''; synKiedy = 0; zgloszenia = zgloszenia.filter(z => !z.cudze); for (const z of zgloszenia) { if (z.dla === 'pytam') delete z.dla; delete z.zdjete; delete z.zdjal; }
  zachowajEk(); bezCzatu(); zapiszZgl(); pokazTrasy(); pokazGrupy(); pobierzPatrole();
}

/* ---------- co widać i co wysłać ---------- */
const wiekZ = z => Date.now() - z.kiedy;
// to, co jest na mapie, w ostrzeżeniach i w liczeniu trasy; wygaslo jest w schnie.js
const zywe = z => !z.zdjete && !wygaslo(z) && !(z.t === 'patrol' && wiekZ(z) > PATROL) && (!bezKonta() || z.t === 'patrol');
const ZOSTAJE = ['kemping', 'ognisko', 'piknik', 'widok'];
// ust.ktoWidzi: 'spol', 'grupa' albo 'ja', do zmiany w „Moje konto”
const domyslnieDla = t => !t || ZOSTAJE.includes(t) || ust.ktoWidzi === 'ja' ? '' : ust.ktoWidzi !== 'grupa' && moje().find(g => g.r === 'spolecznosc')?.id || prywatne()[0]?.id || '';
// dla: brak = domyślnie, 'pytam' = sprzed logowania, '' = tylko ja, inaczej numer grupy; blisko domu i garażu zawsze tylko ja
const dlaKogo = z => przyDomu(z.p) ? '' : z.dla === undefined ? domyslnieDla(z.t) : z.dla === 'pytam' || !moje().some(g => g.id === z.dla) ? '' : z.dla;
const nazwaGr = id => { const g = grupa(id); return !g ? 'Tylko ja' : g.r === 'spolecznosc' ? 'Społeczność' : g.n; };
const podpisZ = z => JSON.stringify([z.t, z.w, z.cm || 0, z.p, z.uwaga || '', z.kiedy, dlaKogo(z)]);
const przyDomu = p => miejsca.some(m => STALE.includes(m.n) && m.p && metrow(p, m.p) < Math.max(500, +ust.ukryj));
// zdjęcia dodane przed wersją 29 nie mają numeru zmiany
const wersjaF = z => z.zdjW || (z.zdj ? 1 : 0);
// na serwer idzie każdy mój punkt, a bez kopii na koncie tylko te, które ktoś poza mną widzi
const wspolne = z => !!(z.t && !z.cudze && !z.zdjete && !(z.t === 'patrol' && wiekZ(z) > PATROL) && (kopiaDziala() || dlaKogo(z) && !wygaslo(z)));
const doWyslania = () => ek ? zgloszenia.filter(z => { if (!wspolne(z)) return false; const w = ek.wyslane[z.id]; return !w || w.s !== podpisZ(z) || w.f !== wersjaF(z); }).length + ek.usun.length + ek.niema.length + ek.jest.length + (kopiaDziala() && Object.keys(kop.nowe).length ? 1 : 0) : 0;
const mogeZdjac = z => !z.cudze || !ZOSTAJE.includes(z.t);
// te funkcje woła zgloszenia.js: zgłoszenie usunięte z listy i potwierdzone po drodze
function chmuraUsun(z) { if (!ek) return; if (z.cudze) ek.niema.push(z.sid); else if (ek.wyslane[z.id]) { ek.usun.push(ek.wyslane[z.id].sid); delete ek.wyslane[z.id]; } zachowajEk(); }
function chmuraJest(z) { if (!ek || !z.cudze) return; ek.jest.push(z.sid); zachowajEk(); }
function chmuraPozniej(ms = 2500) { if (!ek) return; clearTimeout(synTik); synTik = setTimeout(synchronizuj, ms); }
const cicho404 = e => { if (e.kod !== 404) throw e; };
// po kolei, żeby przerwa w zasięgu niczego nie zgubiła: wpis znika z kolejki dopiero, gdy baza go potwierdzi
async function kolejka(nazwa, f) { while (ek?.[nazwa].length) { const s = ek[nazwa][0]; await f(s).catch(cicho404); if (!ek) return; ek[nazwa].shift(); zachowajEk(); } }
async function wyslijZgl(z) {
  // notatki przy patrolu nie wysyłam, bo patrole widać też bez konta
  const s = podpisZ(z), f = wersjaF(z), d = {rodzaj: z.t, jak: z.w || '', cm: z.cm || 0, polozenie: {lon: z.p[0], lat: z.p[1]}, opis: z.t === 'patrol' ? '' : z.uwaga || '', zgloszono: naDate(z.kiedy), klucz: z.id, aktualne: true, zdjal: '', grupa: dlaKogo(z)};
  let w = ek.wyslane[z.id];
  if (!w) {
    let r; try { r = await api(wpisy('zgloszenia'), 'POST', {...d, autor: ek.id}); }
    // odpowiedź zginęła w lesie, a wpis już jest: znajduję go po kluczu
    catch (e) { if (e.kod !== 400) throw e; r = (await api(`${wpisy('zgloszenia')}?perPage=1&${filtr(`autor="${ek.id}" && klucz="${z.id}"`)}`)).items[0]; if (!r) throw e; }
    if (!ek) return; w = ek.wyslane[z.id] = {sid: r.id, s, f: 0};
  } else if (w.s !== s) { try { await api(`${wpisy('zgloszenia')}/${w.sid}`, 'PATCH', d); w.s = s; } catch (e) { if (e.kod !== 404) throw e; delete ek.wyslane[z.id]; zachowajEk(); return; } }
  zachowajEk();
  if (w.f !== f) {
    const l = await wezZdjecia(z.id); let b = {zdjecia: []};
    if (l.length) { b = new FormData(); l.forEach((x, i) => b.append('zdjecia', new File([x], `zdjecie${i + 1}.jpg`, {type: 'image/jpeg'}))); }
    await api(`${wpisy('zgloszenia')}/${w.sid}`, 'PATCH', b); w.f = f; zachowajEk();
  }
}

/* ---------- synchronizacja ---------- */
async function synchronizuj() {
  if (!ek) { pobierzPatrole(); return; } if (synTrwa) { synJeszcze = true; return; } synTrwa = true; const ja = ek, trwa = () => ek === ja;
  try {
    const w = await api('collections/users/auth-refresh', 'POST'); if (!trwa()) return; ek.token = w.token; ktoJa(w.record); zachowajEk();
    await pobierzGrupy(); if (!trwa()) return; await kopia(); if (!trwa()) return; await wyslijZgody(); if (!trwa()) return;
    // przestało być wspólne (bez kopii: zmienione „Kto widzi”, nowy dom w pobliżu, wyjście z grupy; albo wyłączona kopia): zabieram z bazy. Gdy nie wiem, czy kopia działa, prywatnych nie ruszam
    for (const z of zgloszenia) if (ek.wyslane[z.id] && !z.zdjete && !wspolne(z) && (kopPewna || !kop.znak)) { ek.usun.push(ek.wyslane[z.id].sid); delete ek.wyslane[z.id]; } zachowajEk();
    await kolejka('usun', s => api(`${wpisy('zgloszenia')}/${s}`, 'DELETE'));
    await kolejka('niema', s => api(`${wpisy('zgloszenia')}/${s}`, 'PATCH', {aktualne: false, zdjal: ek.id}));
    await kolejka('jest', s => api(`${wpisy('zgloszenia')}/${s}`, 'PATCH', {potwierdzono: naDate(Date.now())}));
    for (const z of [...zgloszenia]) if (trwa() && wspolne(z)) await wyslijZgl(z);
    if (!trwa()) return; await wyslijAuta(); await pobierzZgl(); if (!trwa()) return; await pobierzTrasy(); if (!trwa()) return; await pobierzLudzi(); await wyslijUwagi(); await wyslijTresci(); oproznijC(); sprawdzCzat();
    synKiedy = Date.now(); synBlad = '';
  } catch (e) {
    dz('łączność: ' + (e.kod ? `${e.kod} ${e.message}` : e.name));
    if (trwa()) { if (e.kod === 401) { wyloguj(); podpisz('Zaloguj się jeszcze raz', 4000); } else synBlad = e.kod ? 'Baza nie przyjęła zmian. Spróbuję ponownie.' : 'Brak połączenia. Wyślę, gdy wróci zasięg.'; }
  } finally { synTrwa = false; zachowajEk(); pokazGrupy(); podpiszMenuZ(); pytajOKopie(); schnij(); if (synJeszcze) { synJeszcze = false; chmuraPozniej(); } }
}
async function pobierzGrupy() {
  const mnie = await wszystkie('czlonkostwa', `uzytkownik="${ek.id}"`), wszedl = async (g, reszta) => mnie.push(await api(wpisy('czlonkostwa'), 'POST', {grupa: g, uzytkownik: ek.id, rola: 'czlonek', stan: 'czlonek', ...reszta}));
  // zaproszenie z linku wpuszcza od razu
  const z = mamZapr(); let nowa = '';
  if (z) {
    if (!mnie.some(m => m.grupa === z.g)) try { await wszedl(z.g, {kod: z.k}); nowa = z.g; } catch (e) { if (!e.kod || e.kod >= 500) throw e; podpisz('To zaproszenie już nie działa. Poproś o nowy link', 5000); }
    bezZapr();
  }
  // kto ma konto, należy do Społeczności
  let grupy = await wszystkie('grupy', ''); const s = grupy.find(g => g.rodzaj === 'spolecznosc'); if (s && !mnie.some(m => m.grupa === s.id)) { await wszedl(s.id).catch(e => { if (e.kod !== 400) throw e; }); }
  const licz = new Map((await wszystkie('liczniki', '')).map(l => [l.id, l])), stare = new Map(ek.gr.map(g => [g.id, g]));
  ek.gr = mnie.map(m => { const g = grupy.find(x => x.id === m.grupa), l = licz.get(m.grupa), b = stare.get(m.grupa); return {id: m.grupa, n: String(g?.nazwa || 'Grupa').slice(0, 40), r: g?.rodzaj || 'prywatna', w: g?.wejscie || 'ukryta', zal: g?.zalozyciel || '', cz: m.id, rola: m.rola, stan: m.stan, osob: l?.osob || 0, online: l?.online || 0, ludzie: b?.ludzie || []}; }).filter(g => g.stan !== 'zablokowany');
  for (const g of ek.gr) ek.widz[g.id] ??= Date.now();
  // „jestem online”: samo otwarcie apki, bez miejsca
  if (!ek.obs) { const o = (await wszystkie('obecnosc', `uzytkownik="${ek.id}"`))[0] || await api(wpisy('obecnosc'), 'POST', {uzytkownik: ek.id, ukryj: ek.ukryj}); ek.obs = o.id; ek.ukryj = !!o.ukryj; }
  else await api(`${wpisy('obecnosc')}/${ek.obs}`, 'PATCH', {'tyk+': 1, ukryj: ek.ukryj}).catch(e => { cicho404(e); ek.obs = ''; });
  if (nowa) { const g = grupa(nowa); if (g) podpisz(`Jesteś w: ${nazwaGr(nowa)}`, 4000); }
}
// zaproszenia po ksywce: do mnie i te, które wysłała moja grupa; na serwerze bez tej tabeli lista jest pusta
async function pobierzZapr() {
  const l = await wszystkie('zaproszenia_osob', '', '&sort=created&expand=kto,grupa', 1).catch(e => { if (!e.kod || e.kod === 401 || e.kod >= 500) throw e; return []; }); if (!ek) return;
  ek.zap = l.map(z => ({id: z.id, g: z.grupa, kogo: z.kogo, stan: z.stan, n: String(z.expand?.kto?.ksywka || 'Ktoś').slice(0, 24), gn: String(z.expand?.grupa?.nazwa || 'Grupa').slice(0, 40)}));
}
async function pobierzLudzi() {
  await pobierzZapr(); if (!ek) return;
  const [cz, auta, ob] = [await wszystkie('czlonkostwa', '', '&expand=uzytkownik', 3), await wszystkie('auta', ''), await wszystkie('obecnosc', '')], jest = new Set(ob.filter(o => !o.ukryj && Date.now() - Date.parse(o.updated) < 5 * 60000).map(o => o.uzytkownik));
  for (const g of ek.gr) g.ludzie = cz.filter(m => m.grupa === g.id).map(m => ({cz: m.id, u: m.uzytkownik, n: String(m.expand?.uzytkownik?.ksywka || 'Bez ksywki').slice(0, 24), rola: m.rola, stan: m.stan, bz: !!m.expand?.uzytkownik?.bez_zaproszen, online: g.r !== 'spolecznosc' && (jest.has(m.uzytkownik) || m.uzytkownik === ek.id && !ek.ukryj),
    auta: auta.filter(a => a.wlasciciel === m.uzytkownik && (g.r === 'spolecznosc' ? a.dla_spolecznosci : a.dla_grup)).map(a => [a.marka && a.model ? `${a.marka} ${a.model}` : a.nazwa, a.kolor].filter(Boolean).join(', ').slice(0, 90))}));
}
// auta: w bazie są tylko te, które kierowca włączył do pokazania
async function wyslijAuta() {
  // po zalogowaniu na nowym telefonie auta pokazywane innym wracają do garażu
  if (!ek.auW) {
    for (const r of await wszystkie('auta', `wlasciciel="${ek.id}"`)) if (!garaz.auta.some(a => a.k === r.klucz) && garaz.auta.length < 6) { const a = {...nowe(String(r.nazwa || 'Auto').slice(0, 24)), k: r.klucz, m: r.nazwa || '', kolor: r.kolor, dg: r.dla_grup, ds: r.dla_spolecznosci, ...(Object.hasOwn(OPONY, r.opony) && {opony: r.opony})}, p = garaz.auta[0]; if (garaz.auta.length === 1 && p.n === 'Moje auto' && !p.m && !p.szer) garaz.auta = [a]; else garaz.auta.push(a); }
    ek.auW = true; zachowaj(AUTA, garaz); pokazAuto(); zachowajEk();
  }
  for (const a of garaz.auta) { if (!a.k) { a.k = Date.now().toString(36) + Math.random().toString(36).slice(2, 8); zachowaj(AUTA, garaz); } }
  for (const [k, w] of Object.entries(ek.au)) { const a = garaz.auta.find(a => a.k === k); if (!a || !a.dg && !a.ds) { await api(`${wpisy('auta')}/${w.sid}`, 'DELETE').catch(cicho404); delete ek.au[k]; zachowajEk(); } }
  for (const a of garaz.auta) {
    if (!a.dg && !a.ds) continue; const d = {klucz: a.k, marka: '', model: '', nazwa: (a.m ? a.m.replace(/, .*$/, '') : a.n).slice(0, 40), kolor: (a.kolor || '').slice(0, 30), opony: a.opony, teren: a.opony !== 'szosa', dla_grup: !!a.dg, dla_spolecznosci: !!a.ds}, s = JSON.stringify(d), w = ek.au[a.k]; if (w?.s === s) continue;
    if (w) try { await api(`${wpisy('auta')}/${w.sid}`, 'PATCH', d); w.s = s; zachowajEk(); continue; } catch (e) { cicho404(e); }
    let r; try { r = await api(wpisy('auta'), 'POST', {...d, wlasciciel: ek.id}); } catch (e) { if (e.kod !== 400) throw e; r = (await wszystkie('auta', `wlasciciel="${ek.id}" && klucz="${a.k}"`))[0]; if (!r) throw e; }
    ek.au[a.k] = {sid: r.id, s}; zachowajEk();
  }
}
// wpisy z bazy sprawdzam tak samo ostrożnie jak te z linku
function zBazyZ(r, moj) {
  const p = [Number(r.polozenie?.lon), Number(r.polozenie?.lat)], k = Math.max(Date.parse(r.zgloszono) || Date.parse(r.created) || 0, Date.parse(r.potwierdzono) || 0), t = r.rodzaj; if (!Object.hasOwn(CO, t)) return null;
  const z = {id: 'e' + r.id, sid: r.id, g: CO[t].g, t, w: CO[t].jak?.includes(r.jak) ? r.jak || '' : '', cm: CM.includes(r.cm) ? r.cm : 0, p, kiedy: Math.min(Date.now(), k), uwaga: String(r.opis || '').slice(0, 120), cudze: r.collectionName === 'mapa' ? ANONIM : kto(r), gr: r.grupa, dod: Date.parse(r.created) || 0, foto: (Array.isArray(r.zdjecia) ? r.zdjecia : []).filter(x => typeof x === 'string').slice(0, ILE_ZDJEC)};
  return poprawneZ(z) && (moj && t !== 'patrol' || p[0] > 13 && p[0] < 25 && p[1] > 48 && p[1] < 56 && zywe(z)) ? z : null;
}
async function pobierzZgl() {
  // moje i z prywatnych grup, a Społeczność osobno, bez autora
  const l = await wszystkie('zgloszenia', 'aktualne=true', '&sort=-created&expand=autor'), spol = await wszystkie('mapa', '', '&sort=-created');
  if (!ek) return; const przedP = JSON.stringify(zgloszenia);
  // nowy telefon albo ponowne logowanie: moje wpisy z bazy łączę z tymi w telefonie, a brakujące dokładam
  for (const r of l) if (r.autor === ek.id && !ek.usun.includes(r.id)) {
    const z = zgloszenia.find(z => !z.cudze && z.id === r.klucz); if (z) { if (!ek.wyslane[z.id]) { ek.wyslane[z.id] = {sid: r.id, s: '', f: wersjaF(z)}; if (!kopiaDziala()) z.dla = r.grupa; } if (!z.zdj && r.zdjecia?.length) z.foto = r.zdjecia.slice(0, ILE_ZDJEC); continue; }
    // usunięty na innym telefonie: kopia o tym wie, więc nie wraca
    if (kopiaDziala() && kop.us.punkty?.[r.klucz]) { ek.usun.push(r.id); continue; }
    const n = zBazyZ(r, true); if (!n) continue; const {cudze, gr, dod, ...m} = n; Object.assign(m, {id: r.klucz, dla: r.grupa}); zgloszenia.push(m); ek.wyslane[m.id] = {sid: r.id, s: podpisZ(m), f: 0};
  }
  const mojeS = new Set(l.filter(r => r.autor === ek.id).map(r => r.id)), obce = [...l.filter(r => r.autor !== ek.id && !wSpol(r.grupa)), ...spol.filter(r => !mojeS.has(r.id))].filter(r => !ek.niema.includes(r.id)).map(r => zBazyZ(r)).filter(Boolean), bylo = new Set(zgloszenia.map(z => z.id));
  // ktoś potwierdził, że mojej przeszkody już nie ma: znika z mapy, przez 7 dni mogę ją przywrócić
  for (const z of [...zgloszenia]) {
    const w = ek.wyslane[z.id]; if (!w || mojeS.has(w.sid)) { if (z.zdjete && w) { delete z.zdjete; delete z.zdjal; } continue; }
    if (z.zdjete) { if (Date.now() - z.zdjete > 7 * DOBA) { ek.usun.push(w.sid); delete ek.wyslane[z.id]; zgloszenia = zgloszenia.filter(x => x !== z); if (z.zdj) usunZdjecia(z.id); } continue; }
    let r = null; try { r = await api(`${wpisy('zgloszenia')}/${w.sid}?expand=zdjal`); } catch (e) { cicho404(e); }
    // skasowane przeze mnie na innym telefonie: tu zostaje tylko dla mnie
    if (!r) { delete ek.wyslane[z.id]; z.dla = ''; continue; } if (r.aktualne) continue;
    z.zdjete = Date.now(); z.zdjal = String(r.expand?.zdjal?.ksywka || 'Ktoś').slice(0, 24);      // w Społeczności baza nie mówi, kto podpisz(`${z.zdjal}: ${nazwaZ(z).toLowerCase()}, już nie ma`, 4000);
  }
  if (JSON.stringify(zgloszenia) !== przedP) { zachowaj(ZGL, zgloszenia); rysujZgl(); }
  wstaw(obce, bylo);
}
// to samo miejsce zgłoszone przeze mnie i przez kogoś: na mapie zostaje moje
function wstaw(obce, bylo) {
  const swoje = zgloszenia.filter(z => !z.cudze), nowe = obce.filter(z => !swoje.some(o => zywe(o) && o.t === z.t && metrow(o.p, z.p) < 25)), przed = JSON.stringify(zgloszenia);
  zgloszenia = [...swoje, ...nowe];
  if (JSON.stringify(zgloszenia) !== przed) { zachowaj(ZGL, zgloszenia); rysujZgl(); if (!$('zglDialog').contains(document.activeElement) || document.activeElement.tagName !== 'INPUT') pokazListe(); podpiszMenuZ(); }
  const blok = nowe.filter(z => !bylo.has(z.id) && blokuje(z)); if (!blok.length || !plan.cele.length) return;
  if (!jazdaPo?.wTrasie) { przelicz(); return; }
  const j = jazdaPo, z = blok.find(z => { const g = naTrasie(z.p[0], z.p[1], j.gdzie, Infinity); return g.d < 30 && g.m > j.gdzie + 50; });
  if (z && $('karta').hidden) { mow('Ktoś zgłosił przeszkodę na Twojej trasie.'); karta(`Na Twojej trasie: ${nazwaZ(z).toLowerCase()} (${z.cudze})`, 'Szukaj objazdu', () => { if (jazdaPo?.wTrasie && ostatni) { jazdaPo.tu = gdzieJa(); nowaStad(true); } }, 'Jadę dalej', null, 25); }
}
// bez konta: same patrole ze Społeczności
let patTrwa = false;
async function pobierzPatrole() {
  if (!bezKonta() || patTrwa) return; patTrwa = true;
  try { const w = await api(`${wpisy('mapa')}?perPage=200&sort=-created&${filtr('rodzaj="patrol"')}`, 'GET', null, true); if (bezKonta()) wstaw(w.items.map(r => zBazyZ(r)).filter(Boolean), new Set()); synKiedy = Date.now(); } catch (e) { dz('patrole: ' + (e.kod || e.name)); } finally { patTrwa = false; }
}
// zdjęcia innych: miniatury z bazy, duże dopiero po dotknięciu
async function zdjeciaZBazy(z, pole) {
  try {
    const {token} = await api('files/token', 'POST'), adres = (n, m) => `${BAZA}/api/files/${z.cudze && wSpol(z.gr) ? 'mapa' : 'zgloszenia'}/${z.sid}/${encodeURIComponent(n)}?token=${token}${m ? '&thumb=200x200' : ''}`;
    z.foto.forEach((n, i) => { const g = document.createElement('button'), o = new Image(); g.type = 'button'; g.setAttribute('aria-label', 'Zdjęcie ' + (i + 1)); o.alt = ''; o.src = adres(n, true); g.append(o);
      g.onclick = async () => { try { const r = await fetch(adres(n)); if (!r.ok) throw 0; duzeZdjecie(z, i, await r.blob()); } catch { podpisz('Zdjęcie się nie wczytało'); } }; pole.append(g); });
  } catch { pole.textContent = 'Zdjęcia zobaczysz, gdy wróci zasięg'; }
}

/* ---------- trasy ---------- */
function zBazyT(r) {
  const d = r.przebieg, x = Number(r.km) * 1000; if (!d || !punktOk(d.start) || !Array.isArray(d.cele) || !d.cele.length || d.cele.length > 30 || !d.cele.every(punktOk) || !(x >= 0)) return null;
  const c = p => [p[0], p[1], ...(typeof p[2] === 'string' ? [p[2].slice(0, 60)] : [])];
  return {id: 'e' + r.id, sid: r.id, gr: r.grupa, dod: Date.parse(r.created) || 0, n: String(r.nazwa).slice(0, 40), kto: r.autor === ek.id ? '' : kto(r), kiedy: Date.parse(r.created) || 0, start: c(d.start), cele: d.cele.map(c), cel: Math.max(0, Math.min(100, Number(d.cel) || 0)), niepewne: d.niepewne !== false, powrot: ['petla', 'asfalt'].includes(d.powrot) ? d.powrot : '', wariant: Object.hasOwn(WARIANTY, d.wariant || '') ? d.wariant : '', metry: x, udzial: Math.max(0, Math.min(100, Number(d.udzial) || 0)), sekundy: Math.max(0, Number(d.sekundy) || 0), linia: []};
}
async function pobierzTrasy() {
  const l = await wszystkie('trasy', '', '&sort=-created&expand=autor', 1); if (!ek) return; const sa = new Map(l.map(r => [r.id, r]));
  let dosz = false; for (const r of l) if (r.autor === ek.id && !(kopiaDziala() && kop.us.trasy?.[r.klucz]) && !Object.values(ek.tr).some(w => w.sid === r.id)) { if (!trasy.some(t => t.id === r.klucz)) { const t = zBazyT(r); if (!t) continue; const {sid, gr, dod, kto, ...m} = t; trasy.push({...m, id: r.klucz}); dosz = true; } ek.tr[r.klucz] = {sid: r.id, g: r.grupa}; }
  if (dosz) zachowajTrasy();
  ek.trasy = l.filter(r => r.autor !== ek.id).map(zBazyT).filter(Boolean); for (const [k, w] of Object.entries(ek.tr)) if (!sa.has(w.sid)) delete ek.tr[k]; zachowajEk();
  if (!$('trasyDialog').contains(document.activeElement) || document.activeElement.tagName !== 'INPUT') pokazTrasy();
}
// g: numer grupy albo pusto, gdy zabieram trasę
async function dzielTrase(t, g) {
  const w = ek.tr[t.id];
  try {
    if (!g) { if (w) await api(`${wpisy('trasy')}/${w.sid}`, 'DELETE').catch(cicho404); delete ek.tr[t.id]; podpisz('Trasę widzisz znowu tylko Ty'); }
    else if (w) { await api(`${wpisy('trasy')}/${w.sid}`, 'PATCH', {grupa: g}); w.g = g; podpisz('Trasę widzi teraz: ' + nazwaGr(g)); }
    else {
      const l = bezDomu([t.start, ...t.cele], t.linia || [], t.powrot); if (!l) { podpisz('Cała trasa jest blisko domu, więc jej nie udostępniam', 4000); return; }
      const r = await api(wpisy('trasy'), 'POST', {nazwa: t.n, klucz: t.id, km: t.metry / 1000, km_gruntu: t.metry * t.udzial / 1e5, wycieczkowa: wycieczka(t), grupa: g, autor: ek.id, przebieg: {start: l[0], cele: l.slice(1), cel: t.cel, niepewne: t.niepewne, powrot: t.powrot || '', wariant: t.wariant || '', udzial: Math.round(t.udzial), sekundy: t.sekundy}});
      ek.tr[t.id] = {sid: r.id, g}; podpisz('Trasę widzi teraz: ' + nazwaGr(g));
    }
    zachowajEk();
  } catch (e) { dz('trasa: ' + (e.kod || e.name)); podpisz('Nie udało się. Spróbuj, gdy będzie zasięg', 3000); }
  pokazTrasy();
}
// ile nowości od ostatniego zajrzenia do grupy
const noweW = id => ek ? [...zgloszenia, ...ek.trasy].filter(x => x.cudze !== '' && x.gr === id && x.dod > (ek.widz[id] || 0)).length : 0;

if (BAZA) {
  const cyklicznie = () => { if (document.visibilityState === 'visible' && Date.now() - synKiedy > CO_ILE - 5000) synchronizuj(); };
  addEventListener('online', () => setTimeout(synchronizuj, 1500)); document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') setTimeout(cyklicznie, 800); });
  setInterval(cyklicznie, 30000); addEventListener('hashchange', zaprZLinku);
  // reszta skryptów musi się najpierw wczytać
  addEventListener('DOMContentLoaded', () => { wrocZLogowania(); zaprZLinku(); pokazGrupy(); setTimeout(synchronizuj, 1500); });
}
