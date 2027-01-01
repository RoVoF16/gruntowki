'use strict';
// Okno „Grupy”: moja grupa, Społeczność, zakładanie, zapraszanie, szukanie i moje konto. Dane trzyma i wysyła chmura.js.
const LUDZIE = '<circle cx="17" cy="16" r="7"/><path d="M4 40c0-9 5-13 13-13s13 4 13 13M31 10a7 7 0 0 1 0 13M35 28c6 1 9 5 9 12"/>', WEJSCIA = {otwarta: ['Otwarta', 'Każdy ją znajdzie i wejdzie od razu.'], prosba: ['Na prośbę', 'Każdy ją znajdzie, a Ty przyjmujesz.'], ukryta: ['Ukryta', 'Wchodzi się tylko z zaproszenia.']};
let gw = {co: 'glowny'}, gwBlad = '', gwTrwa = false, znalezione = null;
const T = (tag, klasa, ...dzieci) => { const e = document.createElement(tag); if (klasa) e.className = klasa; e.append(...dzieci.flat().filter(x => x !== false && x != null && x !== '')); return e; };
const P = (t, f, klasa) => guzikZ(t, f, klasa), rys = (d, w = 4) => { const s = T('span', 'rys'); s.innerHTML = `<svg viewBox="0 0 48 48" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="${w}" stroke-linejoin="round" stroke-linecap="round">${d}</svg>`; return s; };
// zaproszenia, na które jeszcze nie odpowiedziałem, i nowości grupy razem z czatem
const doMnie = () => (ek?.zap || []).filter(z => z.kogo === ek.id && z.stan === 'czeka'), nowosci = id => noweW(id) + glosneC(id);
const bezOgonkow = t => t.toLowerCase().replaceAll('ł', 'l').normalize('NFD').replace(/[\u0300-\u036f]/g, '');
const osoby = n => n === 1 ? '1 osoby' : `${n} osób`;
function otworzGrupy(w = {co: 'glowny'}) {
  if (!BAZA) return; if (!ek) { otworzBeta(); return; } menu(false); gwBlad = ''; idzDo(ek.n ? w : {co: 'ksywka'}); if (!$('grupyOkno').open) $('grupyOkno').showModal(); if (Date.now() - synKiedy > 20000) synchronizuj();
}
const otworzKsywke = () => otworzGrupy({co: 'ksywka'});
function idzDo(w) { gw = w; gwBlad = ''; rysujGrupy(); $('grupyOkno').scrollTop = 0; }
// czynność na grupie: jedna naraz, z komunikatem, a po niej świeży stan z bazy
async function zrob(f, blad = 'Nie udało się. Sprawdź zasięg i spróbuj jeszcze raz.', potem) {
  if (gwTrwa) return; gwTrwa = true; gwBlad = ''; rysujGrupy();
  try { const w = await f(); if (ek) { await pobierzGrupy(); await pobierzLudzi(); } if (potem) gw = potem(w); }
  catch (e) { dz(`grupy: ${e.kod || e.name} ${e.message}`); gwBlad = !e.kod ? 'Brak połączenia. Spróbuj, gdy będzie zasięg.' : typeof blad === 'function' ? blad(e) : blad; }
  gwTrwa = false; zachowajEk(); pokazGrupy(true); chmuraPozniej(300);
}
// napisy na ekranie startowym i w menu; samo okno tylko wtedy, gdy nikt w nim nie pisze
function pokazGrupy(teraz) {
  if (!BAZA) { $('startGrupy').hidden = $('grupyMenu').hidden = true; return; } const bez = !ek, g = prywatne()[0], sp = spolecznosc(), zapr = doMnie(), nowe = zapr.length + moje().reduce((s, x) => s + nowosci(x.id), 0) + moje().filter(szefuje).reduce((s, x) => s + x.ludzie.filter(l => l.stan === 'prosba').length, 0);
  document.body.classList.toggle('bezKonta', bez); $('startGrupy').hidden = false;
  $('startGrupyOpis').textContent = bez ? 'Dostępne po zalogowaniu' : !ek.n ? 'Dokończ zakładanie konta' : zapr.length ? `${zapr[0].n} zaprasza do: ${krotko(zapr[0].gn)}` : [g && `${krotko(g.n)}: ${g.online} online`, sp && `Społeczność: ${sp.online} online`].filter(Boolean).join(', ') || 'Łączę się…';
  $('startGrupyIle').hidden = !nowe; $('startGrupyIle').textContent = nowe; $('startZaloguj').hidden = !bez; $('grupyOtworz').disabled = bez; $('grupyMenu').disabled = bez; $('grupyMenuIle').hidden = !nowe; $('grupyMenuIle').textContent = nowe; $('zalogujMenu').hidden = !bez;
  if ($('grupyOkno').open) { if (!ek) $('grupyOkno').close(); else if (teraz || !['INPUT', 'TEXTAREA'].includes(document.activeElement?.tagName) || !$('grupyOkno').contains(document.activeElement)) rysujGrupy(); }
}
function rysujGrupy() {
  if (!ek) return; const o = $('grupyTresc'), [tytul, wstecz, ...tresc] = (EKRANY[gw.co] || EKRANY.glowny)();
  $('grupyTytul').textContent = tytul; $('grupyWstecz').hidden = !wstecz; $('grupyWstecz').onclick = () => idzDo(wstecz); $('grupyGotowe').hidden = gw.co === 'ksywka' && !ek.n;
  o.replaceChildren(...tresc.flat(2).filter(Boolean)); if (gwBlad) { const b = T('p', 'zlyT', gwBlad); b.setAttribute('role', 'alert'); o.prepend(b); } o.classList.toggle('trwa', gwTrwa);
}
const pole = (napis, wart, max, id, reszta = {}) => { const i = Object.assign(document.createElement('input'), {type: 'text', value: wart, maxLength: max, id, autocomplete: 'off', ...reszta}); return T('label', 'poleG', napis, i); };
const wybierak = (l, teraz, f, opis) => { const w = T('div', 'wybor', l.map(([v, n]) => { const b = P(n, () => f(v)); b.setAttribute('aria-pressed', v === teraz); return b; })); w.setAttribute('role', 'group'); w.setAttribute('aria-label', opis); return w; };
const przelacznik = (n, stan, f) => { const b = P('', f, 'przel'); b.setAttribute('role', 'switch'); b.setAttribute('aria-checked', !!stan); b.append(T('i'), n); return b; };

function kafelGrupy(g, klasa) {
  const n = nowosci(g.id) + (szefuje(g) ? g.ludzie.filter(l => l.stan === 'prosba').length : 0);
  const b = P('', () => { idzDo({co: 'grupa', id: g.id}); }, 'kafelG ' + klasa); b.append(T('span', 'kG1', T('span', '', T('b', '', klasa === 'moja' ? 'Moja grupa' : 'Społeczność'), T('i', '', klasa === 'moja' ? g.n : 'Wszyscy, którzy mają konto')), n > 0 && T('em', '', `${n} ${n === 1 ? 'nowa' : n < 5 ? 'nowe' : 'nowych'}`)), T('span', 'kG2', T('span', '', T('b', '', String(g.online)), ` online z ${osoby(g.osob)}`), rys('<path d="M17 8l16 16-16 16"/>', 5))); return b;
}
const EKRANY = {
  glowny() {
    const [g, ...inne] = prywatne(), sp = spolecznosc(), czeka = ek.gr.filter(x => x.stan === 'prosba'), doW = doWyslania(); let moja;
    if (g) moja = kafelGrupy(g, 'moja'); else { moja = P('', () => idzDo({co: 'nowa', wejscie: 'ukryta'}), 'kafelG moja pusta'); moja.append(T('span', 'kG1', T('span', '', T('b', '', 'Moja grupa'), T('i', '', 'Nie masz jeszcze grupy. Załóż ją i zaproś znajomych.'))), T('span', 'kG2', T('span', '', 'Załóż grupę'), rys('<path d="M24 9v30M9 24h30"/>', 6))); }
    return ['Grupy', null, doMnie().map(z => T('div', 'prosbyG', T('b', '', `${z.n} zaprasza do: ${z.gn}`), T('div', 'dwa', P('Dołącz', () => zrob(() => api(wpisy('czlonkostwa'), 'POST', {grupa: z.g, uzytkownik: ek.id, rola: 'czlonek', stan: 'czlonek'}), 'To zaproszenie już nie działa.', () => ({co: 'grupa', id: z.g})), 'tak'), P('Odrzuć', () => zrob(() => api(`${wpisy('zaproszenia_osob')}/${z.id}`, 'PATCH', {stan: 'odmowa'})))))), moja, sp ? kafelGrupy(sp, 'spol') : T('p', 'drobne', 'Łączę ze Społecznością…'),
      inne.map(x => wierszG(x.n, `${x.online} online z ${osoby(x.osob)}`, () => idzDo({co: 'grupa', id: x.id}), nowosci(x.id))), czeka.map(x => wierszG(x.n, 'Prośba wysłana, czeka na przyjęcie', () => { if (confirm('Wycofać prośbę?')) zrob(() => api(`${wpisy('czlonkostwa')}/${x.cz}`, 'DELETE')); })),
      T('h3', '', 'Inne'), T('div', 'dwa', P('Znajdź grupę', () => { znalezione = null; idzDo({co: 'szukaj'}); }), P('Załóż nową grupę', () => idzDo({co: 'nowa', wejscie: 'ukryta'}))), wierszG(ek.n, 'Moje konto: ksywka, widoczność, wylogowanie', () => idzDo({co: 'konto'})),
      T('p', 'drobne', synBlad || (doW ? `Do wysłania: ${doW}` : synKiedy ? `Wszystko wysłane. Sprawdzone ${dawno(synKiedy)}.` : 'Łączę się z bazą…'))];
  },
  grupa() {
    const g = grupa(gw.id); if (!g) return EKRANY.glowny(); const sp = g.r === 'spolecznosc', szef = szefuje(g), zal = g.zal === ek.id, ludzie = g.ludzie.filter(l => l.stan === 'czlonek').sort((a, b) => b.online - a.online || a.n.localeCompare(b.n, 'pl')), prosby = szef ? g.ludzie.filter(l => l.stan === 'prosba') : [], zabl = szef ? g.ludzie.filter(l => l.stan === 'zablokowany') : [], zg = zgloszenia.filter(z => zywe(z) && (z.cudze ? z.gr === g.id : dlaKogo(z) === g.id)).length, tr = ek.trasy.filter(t => t.gr === g.id).length;
    ek.widz[g.id] = Date.now(); zachowajEk(); const czl = (l, d) => () => zrob(() => api(`${wpisy('czlonkostwa')}/${l.cz}`, 'PATCH', d)), wyrzuc = l => zrob(() => api(`${wpisy('czlonkostwa')}/${l.cz}`, 'DELETE'));
    const osoba = l => {
      const otw = gw.kto === l.u, moge = szef && l.u !== ek.id && l.u !== g.zal && (zal || l.rola !== 'pomocnik'), inny = l.u !== ek.id, w = T('div', 'osobaG'), b = P('', inny ? () => { gw.kto = otw ? '' : l.u; rysujGrupy(); } : null, 'osobaGb'); if (!inny) b.disabled = true; else b.setAttribute('aria-expanded', otw);
      b.append(...[!sp && T('span', 'kropkaG' + (l.online ? ' jest' : '')), T('span', 'ktoG', T('b', '', l.n + (l.u === ek.id ? ' (Ty)' : '')), T('i', '', [!sp && (l.online ? 'online' : ''), l.u === g.zal ? 'założyciel' : l.rola === 'pomocnik' && 'pomocnik', ...l.auta].filter(Boolean).join(' · '))), inny && rys(otw ? '<path d="m12 30 12-12 12 12"/>' : '<path d="m12 18 12 12 12-12"/>', 5)].filter(Boolean)); w.append(b);
      if (otw) w.append(T('div', 'akcje', P('Zgłoś osobę', () => zglosTresc('osoba', l.u, l.n)), moge && zal && P(l.rola === 'pomocnik' ? 'Odbierz pomocnika' : 'Zrób pomocnikiem', czl(l, {rola: l.rola === 'pomocnik' ? 'czlonek' : 'pomocnik'})), moge && zal && !sp && P('Przekaż mu grupę', () => { if (confirm(`Od teraz grupą będzie rządzić ${l.n}. Przekazać?`)) zrob(() => api(`${wpisy('grupy')}/${g.id}`, 'PATCH', {zalozyciel: l.u})); }), moge && P('Usuń z grupy', () => { if (confirm(`Usunąć z grupy: ${l.n}?`)) wyrzuc(l); }, 'czerw'), moge && P('Zablokuj', () => { if (confirm(`Zablokować: ${l.n}? Nie wróci do grupy nawet z zaproszeniem.`)) czl(l, {stan: 'zablokowany', ...(zal && {rola: 'czlonek'})})(); }))); return w;
    };
    return [sp ? 'Społeczność' : g.n, {co: 'glowny'}, T('p', 'licznikG', T('b', '', String(g.online)), ` online z ${osoby(g.osob)}`), sp && T('p', 'drobne', 'Jest tu każdy, kto ma konto. Przeszkody, zakazy i patrole trafiają tutaj same, bez ksywki autora. Inaczej ustawisz to w „Moje konto” albo przy zgłoszeniu.'),
      prosby.length && T('div', 'prosbyG', T('b', '', 'Chcą dołączyć'), prosby.map(l => T('div', 'prosbaG', T('span', '', l.n), P('Przyjmij', czl(l, {stan: 'czlonek'}), 'tak'), P('Odrzuć', () => wyrzuc(l))))),
      !sp && T('div', 'czatG', P('Czat', () => otworzCzat(g.id), 'glowny'), nowychC(g.id) > 0 && T('em', 'ileG', String(nowychC(g.id)))),
      szef && (sp ? P('Zaproś testera', () => otworzKod(g.id), 'glowny') : P('Zaproś do grupy', () => idzDo({co: 'zapros', id: g.id}), 'szeroki')),
      T('div', 'dwa', P(`Zgłoszenia (${zg})`, () => { $('grupyOkno').close(); otworzListe('', g.id); }), P(`Trasy (${tr})`, () => { $('grupyOkno').close(); zakladkaT = 'grupy'; otwartaT = ''; pokazTrasy(); $('trasyDialog').showModal(); })),
      T('h3', '', 'Osoby'), ludzie.length ? ludzie.map(osoba) : T('p', 'drobne', 'Lista się wczytuje.'), zabl.length && [T('h3', '', 'Zablokowani'), zabl.map(l => T('div', 'prosbaG', T('span', '', l.n), P('Odblokuj', () => wyrzuc(l))))],
      szef && !sp && zaprG(g).length && [T('h3', '', 'Zaproszeni'), zaprG(g).map(z => T('div', 'prosbaG', T('span', '', ksywkaS(z.kogo), T('i', '', z.stan === 'odmowa' ? 'zaproszenie odrzucone' : 'czeka na odpowiedź')), z.stan === 'czeka' && P('Cofnij', () => zrob(() => api(`${wpisy('zaproszenia_osob')}/${z.id}`, 'DELETE').catch(cicho404)))))],
      zal && !sp && [T('h3', '', 'Ustawienia grupy'), pole('Nazwa', g.n, 40, 'gNazwa', {onchange: e => { const n = e.target.value.trim(); if (n.length >= 3 && n !== g.n) zrob(() => api(`${wpisy('grupy')}/${g.id}`, 'PATCH', {nazwa: n})); }}), T('p', 'opisG', 'Kto może wejść'), wybierak(Object.entries(WEJSCIA).map(([k, [n]]) => [k, n]), g.w, v => zrob(() => api(`${wpisy('grupy')}/${g.id}`, 'PATCH', {wejscie: v})), 'Kto może wejść'), T('p', 'drobne', WEJSCIA[g.w][1])],
      !sp && zal && g.osob > 1 && T('p', 'drobne', 'Żeby wyjść, najpierw przekaż komuś grupę: dotknij osoby na liście.'), !sp && !(zal && g.osob > 1) && P(zal ? 'Usuń grupę' : 'Wyjdź z grupy', () => { if (confirm(zal ? `Usunąć grupę: ${g.n}? Tego nie da się cofnąć.` : `Wyjść z grupy: ${g.n}? Twoje zgłoszenia i trasy znikną z niej, a zostaną u Ciebie. Wiadomości z czatu skasują się na stałe.`)) zrob(() => api(zal ? `${wpisy('grupy')}/${g.id}` : `${wpisy('czlonkostwa')}/${g.cz}`, 'DELETE'), undefined, () => ({co: 'glowny'})); }, 'szeroki cichy'), zal && !sp && g.osob > 1 && P('Usuń całą grupę', () => { if (confirm(`Usunąć grupę ${g.n} wszystkim, ${osoby(g.osob)}? Tego nie da się cofnąć.`)) zrob(() => api(`${wpisy('grupy')}/${g.id}`, 'DELETE'), undefined, () => ({co: 'glowny'})); }, 'szeroki cichy')];
  },
  // szukam wśród osób ze Społeczności, czyli wszystkich z kontem; lista jest już w telefonie, więc działa od razu
  zapros() {
    const g = grupa(gw.id); if (!g) return EKRANY.glowny(); const lista = T('div', 'listaZ'), wGrupie = new Map(g.ludzie.map(l => [l.u, l.stan])), zapr = new Map(zaprG(g).map(z => [z.kogo, z.stan]));
    const rysuj = () => {
      const q = bezOgonkow((gw.q || '').trim()), l = q.length < 2 ? [] : (spolecznosc()?.ludzie || []).filter(o => o.stan === 'czlonek' && o.u !== ek.id && o.n !== 'Bez ksywki' && bezOgonkow(o.n).includes(q)).sort((a, b) => bezOgonkow(b.n).startsWith(q) - bezOgonkow(a.n).startsWith(q) || a.n.localeCompare(b.n, 'pl'));
      lista.replaceChildren(...(q.length < 2 ? [T('p', 'drobne', 'Wpisz co najmniej 2 litery ksywki.')] : !l.length ? [T('p', '', 'Nie ma takiej osoby. Jeśli nie ma jeszcze konta, zaproś ją linkiem.')] : l.slice(0, 20).map(o => {
        const st = wGrupie.get(o.u) === 'czlonek' ? 'jesteście razem' : wGrupie.get(o.u) === 'zablokowany' ? 'zablokowana osoba' : wGrupie.get(o.u) === 'prosba' ? 'prosi o przyjęcie' : zapr.get(o.u) === 'czeka' ? 'zaproszenie czeka' : zapr.get(o.u) === 'odmowa' ? 'odrzucone' : o.bz ? 'nie przyjmuje zaproszeń' : '';
        return T('div', 'prosbaG', T('span', '', o.n), st ? T('em', zapr.has(o.u) || wGrupie.get(o.u) === 'czlonek' ? '' : 'nie', st) : P('Zaproś', () => zrob(async () => { await api(wpisy('zaproszenia_osob'), 'POST', {grupa: g.id, kto: ek.id, kogo: o.u, stan: 'czeka'}); podpisz(`Zaproszenie wysłane: ${o.n}`, 2500); }, 'Nie można teraz zaprosić tej osoby.'), 'tak'));
      })));
    }; rysuj();
    return ['Zaproś do grupy', {co: 'grupa', id: g.id}, pole('Ksywka', gw.q || '', 24, 'gOsoba', {type: 'search', enterKeyHint: 'search', oninput: e => { gw.q = e.target.value; rysuj(); }, onkeydown: e => { if (e.key === 'Enter') e.target.blur(); }}), lista, T('p', 'drobne', 'Zaproszona osoba zobaczy zaproszenie, gdy otworzy apkę, i sama zdecyduje, czy dołącza.'), P('Zaproś kodem lub linkiem', () => otworzKod(g.id), 'szeroki')];
  },
  kod() {
    const g = grupa(gw.id), z = gw.zap; if (!g) return EKRANY.glowny(); const wstecz = {co: g.r === 'spolecznosc' ? 'grupa' : 'zapros', id: g.id}; if (!z) return ['Zaproszenie', wstecz, T('p', 'drobne', 'Przygotowuję zaproszenie…')]; const l = linkZapr(g.id, z.kod), q = T('div', 'qrG'); q.innerHTML = qrSvg(l);
    return ['Zaproszenie', wstecz, T('p', '', g.r === 'spolecznosc' ? 'Kto zeskanuje ten kod aparatem albo otworzy link, założy konto i wejdzie do Społeczności.' : `Kto zeskanuje ten kod aparatem albo otworzy link, wejdzie do grupy „${g.n}”.`), q, P('Wyślij link', async () => { try { if (navigator.share) await navigator.share({title: 'Gruntówki', text: g.r === 'spolecznosc' ? 'Zapraszam do testów Gruntówek' : `Zapraszam do grupy ${g.n} w Gruntówkach`, url: l}); else { await navigator.clipboard.writeText(l); podpisz('Link skopiowany'); } } catch {} }, 'glowny'), P('Skopiuj link', () => navigator.clipboard.writeText(l).then(() => podpisz('Link skopiowany'), () => podpisz('Nie udało się skopiować')), 'szeroki'),
      P('Unieważnij i zrób nowy link', () => { if (confirm('Stary kod i link przestaną działać. Osoby w grupie zostaną.')) zrob(() => api(`${wpisy('zaproszenia')}/${z.id}`, 'PATCH', {kod: losowyKod()}), undefined, k => ({co: 'kod', id: g.id, zap: k})); }, 'szeroki cichy'), T('p', 'drobne', 'Kto nie ma konta, założy je przy logowaniu przez Google.')];
  },
  nowa() {
    return ['Nowa grupa', {co: 'glowny'}, pole('Nazwa grupy', gw.nazwa || '', 40, 'gNowa', {placeholder: 'Na przykład: Ekipa Ślęża', oninput: e => { gw.nazwa = e.target.value; }}), T('p', 'opisG', 'Kto może wejść'), wybierak(Object.entries(WEJSCIA).map(([k, [n]]) => [k, n]), gw.wejscie, v => { gw.wejscie = v; rysujGrupy(); }, 'Kto może wejść'), T('p', 'drobne', WEJSCIA[gw.wejscie][1]),
      P('Załóż grupę', () => {
        const n = (gw.nazwa || '').trim(), w = gw.wejscie; if (n.length < 3) { gwBlad = 'Nazwa musi mieć co najmniej 3 znaki.'; rysujGrupy(); return; }
        zrob(async () => { const g = await api(wpisy('grupy'), 'POST', {nazwa: n, rodzaj: 'prywatna', wejscie: w, zalozyciel: ek.id}); await api(wpisy('czlonkostwa'), 'POST', {grupa: g.id, uzytkownik: ek.id, rola: 'czlonek', stan: 'czlonek'}); return g; }, undefined, g => ({co: 'grupa', id: g.id}));
      }, 'glowny')];
  },
  szukaj() {
    const szukaj = () => { const q = $('gSzukaj').value.trim().replace(/["\\]/g, ''); gw.q = q; zrob(async () => { znalezione = (await wszystkie('grupy', `rodzaj != "spolecznosc"${q ? ` && nazwa ~ "${q}"` : ''}`, '&sort=nazwa', 1)).slice(0, 40); }); };
    const f = T('form', 'szukajG', pole('Nazwa grupy', gw.q || '', 40, 'gSzukaj', {type: 'search', enterKeyHint: 'search'}), Object.assign(T('button', 'tak', 'Szukaj'), {type: 'submit'})); f.onsubmit = e => { e.preventDefault(); szukaj(); };
    const mam = new Set(ek.gr.map(g => g.id)); return ['Znajdź grupę', {co: 'glowny'}, f, T('p', 'drobne', 'Ukrytych grup tu nie ma. Do nich wchodzi się z zaproszenia.'), znalezione && (znalezione.length ? znalezione.map(g => T('div', 'prosbaG', T('span', '', g.nazwa, T('i', '', WEJSCIA[g.wejscie]?.[0] || '')), mam.has(g.id) ? T('em', '', grupa(g.id).stan === 'prosba' ? 'czeka' : 'jesteś') :
      P(g.wejscie === 'otwarta' ? 'Dołącz' : 'Poproś', () => zrob(() => api(wpisy('czlonkostwa'), 'POST', {grupa: g.id, uzytkownik: ek.id, rola: 'czlonek', stan: g.wejscie === 'otwarta' ? 'czlonek' : 'prosba'}), 'Nie można teraz wejść do tej grupy.'), 'tak'))) : T('p', '', 'Nie ma takiej grupy.'))];
  },
  ksywka() {
    const pierwsza = !ek.n; return [pierwsza ? 'Twoja ksywka' : 'Zmień ksywkę', pierwsza ? null : {co: 'konto'}, T('p', '', 'Tak będą Cię widzieć inni. Imienia, nazwiska i maila nie pokazuję nikomu.'), pole('Ksywka, od 3 do 24 znaków', gw.wart ?? ek.n, 24, 'gKsywka', {oninput: e => { gw.wart = e.target.value; }, onkeydown: e => { if (e.key === 'Enter') $('gKsywkaOk').click(); }}),
      Object.assign(P(pierwsza ? 'Gotowe' : 'Zmień', () => {
        const n = $('gKsywka').value.trim().replace(/\s+/g, ' '); if (n.length < 3) { gwBlad = 'Ksywka musi mieć co najmniej 3 znaki.'; rysujGrupy(); return; }
        zrob(async () => { ktoJa(await api(`${wpisy('users')}/${ek.id}`, 'PATCH', {ksywka: n})); }, e => e.kod === 400 ? 'Ta ksywka jest już zajęta. Wybierz inną.' : 'Nie udało się. Spróbuj jeszcze raz.', () => { if (pierwsza) $('grupyOkno').close(); return {co: pierwsza ? 'glowny' : 'konto'}; });
      }, 'glowny'), {id: 'gKsywkaOk'}), pierwsza && T('p', 'drobne', 'Od razu należysz do Społeczności. Widzisz zgłoszenia innych, a oni Twoje, wszystkie bez ksywek.')];
  },
  konto() {
    return ['Moje konto', {co: 'glowny'}, wierszG(ek.n, 'Dotknij, żeby zmienić ksywkę', () => idzDo({co: 'ksywka'})), przelacznik('Pokazuj grupie, że mam otwartą apkę', !ek.ukryj, () => zrob(async () => { ek.ukryj = !ek.ukryj; })), T('p', 'drobne', 'Miejsca, w którym jesteś, nikt nie zobaczy, dopóki sam nie wyślesz go na czacie.'),
      przelacznik('Można mnie zapraszać do grup', !ek.bz, () => zrob(async () => { ktoJa(await api(`${wpisy('users')}/${ek.id}`, 'PATCH', {bez_zaproszen: !ek.bz})); })),
      T('p', 'opisG', 'Kto widzi moje przeszkody i patrole'), wybierak(KTO_WIDZI(), ust.ktoWidzi, v => { ustawKtoWidzi(v); rysujGrupy(); }, 'Kto widzi moje przeszkody i patrole'), T('p', 'drobne', 'Dotyczy nowych zgłoszeń. W Społeczności nikt nie zobaczy, że są Twoje, a patrole widać w niej też bez konta. Starsze zmienisz na liście zgłoszeń.'),
      kopiaJest() && przelacznik('Kopia moich danych na koncie', !kop.wyl && !kop.stop && !kop.pytaj, przelaczKopie), kopiaJest() && Object.assign(T('p', 'drobne', opisK()), {id: 'kopiaStan'}),
      P('Które auto pokazać innym', () => { $('grupyOkno').close(); otworzGaraz(); }, 'szeroki'), P('Pobierz moje dane', pobierzDane, 'szeroki'), T('div', 'dwa', P('Prywatność', () => { location.href = 'prywatnosc.html'; }), P('Regulamin', () => { location.href = 'regulamin.html'; })), P('Wyloguj się', () => { if (confirm('Wylogować? Zgłoszenia i trasy zostaną w telefonie, a do zalogowania będzie widać tylko patrole.')) { wyloguj(); podpisz('Wylogowano'); } }, 'szeroki'),
      P('Usuń konto', () => { if (!confirm('Usunąć konto na stałe? Z bazy znikną Twoje zgłoszenia, zdjęcia, wiadomości, trasy, auta i kopia danych. W telefonie zostaną. Twoją grupę przejmie pomocnik albo osoba, która jest w niej najdłużej.')) return; zrob(async () => { await api(`${wpisy('users')}/${ek.id}`, 'DELETE'); wyloguj(); bezKopii(); podpisz('Konto usunięte', 4000); }); }, 'szeroki cichy')];
  }
};
const zaprG = g => (ek.zap || []).filter(z => z.g === g.id && z.kogo !== ek.id), ksywkaS = u => spolecznosc()?.ludzie.find(l => l.u === u)?.n || 'Ktoś';
function otworzKod(id) { gw = {co: 'kod', id}; zrob(() => wezKod(id), undefined, k => ({co: 'kod', id, zap: k})); }
const wierszG = (n, o, f, ile) => { const b = P('', f, 'wierszG'); b.append(T('span', '', T('b', '', n), T('i', '', o)), ile ? T('em', '', String(ile)) : '', rys('<path d="M17 8l16 16-16 16"/>', 5)); return b; };
const losowyKod = () => [...crypto.getRandomValues(new Uint8Array(24))].map(x => 'abcdefghijklmnopqrstuvwxyz0123456789'[x % 36]).join('');
const wezKod = async g => (await wszystkie('zaproszenia', `grupa="${g}"`))[0] || api(wpisy('zaproszenia'), 'POST', {grupa: g});
$('grupyOtworz').onclick = $('grupyMenu').onclick = () => otworzGrupy(); $('startZaloguj').onclick = $('zalogujMenu').onclick = () => otworzBeta();
$('grupyOkno').addEventListener('close', () => pokazGrupy()); pokazGrupy();
