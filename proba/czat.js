'use strict';
// Czat we własnych grupach: dymki, załączniki, gotowe teksty, kciuki, przypięta wiadomość, „Przeczytali” i okienko w czasie jazdy.
// W telefonie trzymam ostatnie wiadomości i te, które czekają na zasięg. W bazie wiadomość znika po 90 dniach (terminy.js na serwerze).
const CZAT = 'gruntowkiproba-czat', CO_CZAT = 30000, CO_OTWARTY = 5000, ILE_CZATU = 60, GOTOWE = ['Jadę', 'Będę za 15 minut', 'Jestem na miejscu', 'Czekam', 'Utknąłem', 'Zawracam'];
// rozm: {kto: moje konto, kol: [wiadomość czekająca na wysłanie], w: {grupa: [wiadomości]}, widz: {grupa: data ostatniej przeczytanej}, nowe: {grupa: [nieprzeczytane]}, cisza: {grupa: true}, gr: {grupa: {przyp: {wpis, id, opis}, czyt: [[osoba, do]], mojC: mój wpis „przeczytane”, mojD: jego data}}}
// wiadomość: {id, u: autor, n: ksywka, tekst, zdj: nazwa pliku, m: [długość, szerokość], mn: nazwa miejsca, tn: nazwa trasy, to: opis trasy, c: data z bazy, k: [[wpis, osoba]]}; czekająca ma jeszcze g, t (trasa), foto i zle
const pustaRozm = () => ({kto: ek?.id || '', kol: [], w: {}, widz: {}, nowe: {}, cisza: {}, gr: {}});
let rozm = wczytaj(CZAT, null), czatG = '', czatIle = ILE_CZATU, czatTik = 0, czatTrwa = false, kolTrwa = false, dolC = null, naDole = true, obrazC = '', okienkoC = '';
if (!rozm || !ek || rozm.kto !== ek.id || !Array.isArray(rozm.kol)) rozm = pustaRozm();
// dłuższa historia zostaje na ekranie, a w telefonie tylko ostatnie wiadomości
const zachowajCzat = () => { rozm.kto = ek?.id || ''; zachowaj(CZAT, {...rozm, w: Object.fromEntries(Object.entries(rozm.w).map(([g, l]) => [g, l.slice(-ILE_CZATU)]))}); };
function bezCzatu() { for (const w of rozm.kol) if (w.foto) usunZdjecia(w.id); rozm = pustaRozm(); try { localStorage.removeItem(CZAT); } catch {} for (const u of zdjC.values()) URL.revokeObjectURL(u); zdjC.clear(); dolC = null; if ($('czatOkno').open) $('czatOkno').close(); }
const nowychC = g => rozm.nowe[g]?.length || 0, glosneC = g => rozm.cisza[g] ? 0 : nowychC(g), wJezdzie = () => srednia >= 1.5;
const coTo = w => w.tekst || (w.zdj || w.foto ? 'Zdjęcie' : w.tn ? 'Trasa: ' + w.tn : w.mn ? 'Miejsce na mapie' : '');

// zwykły napis na mapie jest pod otwartym oknem, więc w czacie komunikat pokazuję pod nagłówkiem
let stanTik = 0;
function napiszC(t, ms = 2500) { if (!$('czatOkno').open) { podpisz(t, ms); return; } $('czatStan').textContent = t; clearTimeout(stanTik); stanTik = setTimeout(() => { $('czatStan').textContent = ''; }, ms); }

/* ---------- baza ---------- */
const POLA_C = 'fields=' + encodeURIComponent(['id', 'grupa', 'autor', 'tekst', 'zdjecie', 'miejsce', 'miejsce_n', 'trasa_n', 'trasa_o', 'created', 'expand.autor.ksywka', 'expand.kciuki_via_wiadomosc.id', 'expand.kciuki_via_wiadomosc.kto'].join(','));
const lista1 = x => Array.isArray(x) ? x : x ? [x] : [], punktC = m => m && Math.abs(m.lon) <= 180 && Math.abs(m.lat) <= 90 && (m.lon || m.lat) ? [m.lon, m.lat] : null;
const zBazyC = r => ({id: r.id, u: r.autor, n: kto(r), tekst: String(r.tekst || '').slice(0, 1000), zdj: r.zdjecie || '', mn: r.miejsce_n ? String(r.miejsce_n).slice(0, 60) : '', m: r.miejsce_n ? punktC(r.miejsce) : null, tn: String(r.trasa_n || '').slice(0, 60), to: String(r.trasa_o || '').slice(0, 60), c: r.created, k: lista1(r.expand?.kciuki_via_wiadomosc).map(k => [k.id, k.kto])});
// bez nowych tabel w bazie (serwer jeszcze niezmieniony) czat po prostu milczy
const brakTabel = e => { if (!e.kod || e.kod === 401 || e.kod >= 500) throw e; dz('czat: ' + e.kod); return null; };
// lekkie pytanie o nowe wiadomości ze wszystkich grup naraz
async function sprawdzCzat() {
  if (!ek || czatTrwa) return; const gr = prywatne(), ja = ek; if (!gr.length) return; czatTrwa = true;
  try {
    for (const g of gr) if (!rozm.widz[g.id]) { const o = await api(`${wpisy('wiadomosci')}?perPage=1&sort=-created&${filtr(`grupa="${g.id}"`)}&fields=created`).catch(brakTabel); if (!o || ek !== ja) return; rozm.widz[g.id] = o.items[0]?.created || '2020-01-01 00:00:00.000Z'; }
    const w = await api(`${wpisy('wiadomosci')}?perPage=60&skipTotal=1&sort=-created&expand=autor&${POLA_C}&${filtr(`autor!="${ek.id}" && (${gr.map(g => `(grupa="${g.id}" && created>"${rozm.widz[g.id]}")`).join(' || ')})`)}`).catch(brakTabel); if (!w || ek !== ja) return;
    const byly = JSON.stringify(rozm.nowe), znane = new Set(Object.values(rozm.nowe).flat().map(x => x.id)); rozm.nowe = {};
    for (const r of [...w.items].reverse()) if (r.created > rozm.widz[r.grupa]) (rozm.nowe[r.grupa] ||= []).push(zBazyC(r));
    for (const g of Object.keys({...rozm.widz, ...rozm.w})) if (!gr.some(x => x.id === g)) for (const k of ['w', 'widz', 'cisza', 'gr']) delete rozm[k][g];
    const swieza = Object.entries(rozm.nowe).filter(([g, l]) => !rozm.cisza[g] && l.some(x => !znane.has(x.id))).map(([g]) => g)[0];
    if (byly !== JSON.stringify(rozm.nowe)) { zachowajCzat(); pokazGrupy(); } if (swieza) { okienkoC = swieza; pokazOkienkoC(); }
  } catch (e) { if (e.kod === 401) chmuraPozniej(100); } finally { czatTrwa = false; }
}
let pobC = false;
async function pobierzCzat() {
  const g = czatG, ja = ek; if (!g || !ek || pobC) return; pobC = true;
  try {
    const w = await api(`${wpisy('wiadomosci')}?perPage=${czatIle}&sort=-created&expand=autor,kciuki_via_wiadomosc&${POLA_C}&${filtr(`grupa="${g}"`)}`).catch(brakTabel); if (!w || ek !== ja) { if (!w) napiszC('Czat jeszcze nie działa na serwerze', 6000); return; }
    const r = await api(`${wpisy('grupy')}/${g}?expand=przeczytane_via_grupa,przypiete_via_grupa.wiadomosc`).catch(brakTabel); if (ek !== ja) return;
    const czyt = lista1(r?.expand?.przeczytane_via_grupa), pp = lista1(r?.expand?.przypiete_via_grupa)[0], pw = pp?.expand?.wiadomosc;
    rozm.w[g] = w.items.map(zBazyC).reverse(); rozm.wiecej = w.totalItems > w.items.length; rozm.gr[g] = {przyp: pw && {wpis: pp.id, id: pw.id, opis: coTo(zBazyC(pw)).slice(0, 200), m: zBazyC(pw).m}, czyt: czyt.filter(x => x.kto !== ek.id).map(x => [x.kto, x.do]), mojC: czyt.find(x => x.kto === ek.id)?.id || '', mojD: czyt.find(x => x.kto === ek.id)?.do || ''};
    zachowajCzat(); if (czatG === g) { rysujCzat(); await przeczytaneC(g); }
  } catch (e) { if (e.kod === 401) chmuraPozniej(100); else if (czatG === g) napiszC('Brak połączenia. Widzisz zapisane wiadomości', 6000); } finally { pobC = false; }
}
// „przeczytane” wysyłam tylko wtedy, gdy czat jest naprawdę na ekranie albo wiadomość została przeczytana na głos
async function przeczytaneC(g, do_) {
  if (!do_ && !($('czatOkno').open && czatG === g && document.visibilityState === 'visible')) return; do_ ||= rozm.w[g]?.at(-1)?.c; const x = rozm.gr[g] ||= {czyt: [], mojC: '', mojD: ''}; if (!do_ || !ek || do_ <= x.mojD && !nowychC(g)) return;
  if (do_ > (rozm.widz[g] || '')) rozm.widz[g] = do_; rozm.nowe[g] = (rozm.nowe[g] || []).filter(x => x.c > do_); if (!rozm.nowe[g].length) delete rozm.nowe[g]; zachowajCzat(); pokazGrupy();
  if (do_ <= x.mojD) return;
  try { if (x.mojC) await api(`${wpisy('przeczytane')}/${x.mojC}`, 'PATCH', {do: do_}); else x.mojC = (await api(wpisy('przeczytane'), 'POST', {grupa: g, kto: ek.id, do: do_})).id; x.mojD = do_; } catch (e) { if (e.kod) x.mojC = ''; }
}

/* ---------- wysyłanie ---------- */
// wiadomość najpierw trafia do kolejki w telefonie, więc brak zasięgu niczego nie gubi; klucz chroni przed wysłaniem jej dwa razy
function dodajC(g, d) { if (!ek) return; const {plik, ...w} = d, id = 'c' + Date.now().toString(36) + Math.random().toString(36).slice(2, 8); const dalej = () => { rozm.kol.push({id, g, u: ek.id, n: ek.n, kiedy: Date.now(), ...w, ...(plik && {foto: true})}); zachowajCzat(); naDole = true; rysujCzat(); oproznijC(); }; if (plik) zBazy('readwrite', s => s.put([plik], id)).then(dalej, () => napiszC('Nie udało się zapisać zdjęcia')); else dalej(); }
async function oproznijC() {
  if (kolTrwa || !ek) return; kolTrwa = true; const ja = ek;
  try {
    for (let w; (w = rozm.kol.find(x => !x.zle)) && ek === ja;) {
      if (!prywatne().some(g => g.id === w.g)) { if (!ek.gr.length) break; usunZKol(w); continue; }
      const d = {grupa: w.g, autor: ek.id, klucz: w.id, tekst: w.tekst || '', ...(w.m && {miejsce: {lon: w.m[0], lat: w.m[1]}, miejsce_n: w.mn}), ...(w.t && {trasa: w.t, trasa_n: w.tn, trasa_o: w.to})}; let b = d;
      if (w.foto) { const [p] = await wezZdjecia(w.id); if (!p) { usunZKol(w); continue; } b = new FormData(); b.append('@jsonPayload', JSON.stringify(d)); b.append('zdjecie', new File([p], 'zdjecie.jpg', {type: 'image/jpeg'})); }
      try { await api(wpisy('wiadomosci'), 'POST', b); } catch (e) {
        if (!e.kod || e.kod === 401 || e.kod >= 500) throw e;
        // odpowiedź zginęła po drodze, a wiadomość już jest w bazie
        const jest = await api(`${wpisy('wiadomosci')}?perPage=1&fields=id&${filtr(`autor="${ek.id}" && klucz="${w.id}"`)}`).catch(brakTabel); if (!jest?.items.length) { dz('wiadomość odrzucona: ' + e.kod); w.zle = true; zachowajCzat(); rysujCzat(); continue; }
      }
      if (ek !== ja) return; usunZKol(w); await pobierzCzat();
    }
  } catch (e) { if (e.kod === 401) chmuraPozniej(100); } finally { kolTrwa = false; rysujCzat(); }
}
function usunZKol(w) { rozm.kol = rozm.kol.filter(x => x !== w); if (w.foto) usunZdjecia(w.id); zachowajCzat(); }
async function zmienC(f, zle = 'Nie udało się. Spróbuj, gdy będzie zasięg') { try { await f(); } catch (e) { dz('czat: ' + (e.kod || e.name)); napiszC(zle, 3000); } await pobierzCzat(); }

/* ---------- okno ---------- */
function otworzCzat(g) {
  if (!ek || !prywatne().some(x => x.id === g)) return; if (ek.pryw !== PRYWATNOSC) { pokazPryw(() => otworzCzat(g)); return; }
  menu(false); if (czatG !== g) { dolC = null; $('czatPole').value = ''; } czatG = g; czatIle = ILE_CZATU; naDole = true; obrazC = ''; okienkoC = ''; $('czatStan').textContent = '';
  if (!$('czatOkno').open) $('czatOkno').showModal(); wysokoscC(); rysujCzat(); rosnij(); pobierzCzat(); oproznijC(); clearInterval(czatTik); czatTik = setInterval(() => { if (document.visibilityState === 'visible') pobierzCzat(); }, CO_OTWARTY);
}
$('czatOkno').addEventListener('close', () => { clearInterval(czatTik); czatG = ''; if ($('grupyOkno').open) pokazGrupy(true); });
$('czatWstecz').onclick = () => $('czatOkno').close();
// klawiatura zasłania dół strony, więc okno ma wysokość tego, co naprawdę widać
function wysokoscC() { const v = window.visualViewport; if (!$('czatOkno').open || !v) return; $('czatOkno').style.height = Math.round(v.height) + 'px'; $('czatOkno').style.top = Math.round(v.offsetTop) + 'px'; if (naDole) $('czatLista').scrollTop = 1e7; }
window.visualViewport?.addEventListener('resize', wysokoscC); window.visualViewport?.addEventListener('scroll', wysokoscC);
$('czatLista').addEventListener('scroll', e => { const l = e.currentTarget; naDole = l.scrollHeight - l.scrollTop - l.clientHeight < 60; }, {passive: true});
const DZIEN_C = t => { const d = new Date(t), dzis = new Date(), w = new Date(Date.now() - DOBA); return d.toDateString() === dzis.toDateString() ? 'Dzisiaj' : d.toDateString() === w.toDateString() ? 'Wczoraj' : d.toLocaleDateString('pl-PL', {weekday: 'long', day: 'numeric', month: 'long'}); };
const godzC = t => new Date(t).toLocaleTimeString('pl-PL', {hour: '2-digit', minute: '2-digit'}), czasC = w => w.c ? Date.parse(w.c) : w.kiedy, KCIUK = '<path d="M6 21h8v21H6zM14 23l9-17c4 0 6 3 5 7l-2 7h12c3 0 5 3 4 6l-3 12c-1 3-3 4-6 4H14"/>', PINEZKA = '<path d="M24 44S9 29 9 19a15 15 0 0 1 30 0c0 10-15 25-15 25Z"/><circle cx="24" cy="19" r="5"/>', SZLAK = '<circle cx="10" cy="38" r="5"/><circle cx="38" cy="10" r="5"/><path d="M15 38h16a8 8 0 0 0 0-16H17a7 7 0 0 1 0-12h16"/>', GWOZDZ = '<path d="M17 6h14M20 6v14l-7 8h22l-7-8V6M24 28v15"/>';
const ksywkaC = (g, u) => u === ek?.id ? 'Ty' : grupa(g)?.ludzie.find(l => l.u === u)?.n || 'Ktoś';
function rysujCzat() {
  const g = grupa(czatG); if (!$('czatOkno').open) return; if (!g || !ek) { $('czatOkno').close(); return; }
  const l = rozm.w[g.id] || [], czeka = rozm.kol.filter(w => w.g === g.id), x = rozm.gr[g.id] || {czyt: []}, cicho = !!rozm.cisza[g.id];
  $('czatTytul').textContent = g.n; $('czatIlu').textContent = `${g.online} online z ${osoby(g.osob)}`; $('czatCisza').setAttribute('aria-pressed', cicho); $('czatCisza').setAttribute('aria-label', cicho ? 'Włącz powiadomienia z tego czatu' : 'Wycisz ten czat');
  $('czatPrzyp').hidden = !x.przyp; if (x.przyp) { $('czatPrzypTekst').textContent = x.przyp.opis; $('czatPrzypUsun').hidden = !szefuje(g); }
  pasekPisaniaC();
  const obraz = JSON.stringify([l, czeka, x.czyt, czatIle, g.ludzie.length, new Date().getDate()]); if (obraz === obrazC) return; obrazC = obraz;
  const o = $('czatLista'), bylo = o.scrollHeight - o.scrollTop; let dzien = ''; const dymki = [];
  if (rozm.wiecej && l.length >= czatIle && czatIle < 480) dymki.push(P('Pokaż starsze', () => { czatIle += ILE_CZATU; naDole = false; pobierzCzat(); }, 'starszeC'));
  if (l.length + czeka.length < 8) dymki.push(T('p', 'podpowiedzC', l.length + czeka.length ? 'Przytrzymaj wiadomość, żeby dać kciuk, przypiąć ją albo usunąć.' : 'Nikt jeszcze nic nie napisał. Wiadomości widzi tylko ta grupa, a po 90 dniach znikają.'));
  const ostMoja = l.findLast(w => w.u === ek.id);
  for (const w of [...l, ...czeka]) {
    const t = czasC(w), d = DZIEN_C(t), ja = w.u === ek.id; if (d !== dzien) { dzien = d; dymki.push(T('p', 'dzienC', d)); }
    const b = T('div', 'dymek' + (ja ? ' moj' : '') + (w.zle ? ' zly' : '')); b.dataset.id = w.id; b.tabIndex = 0; b.append(T('span', 'ktoC', ja ? godzC(t) : `${w.n}, ${godzC(t)}`));
    if (w.zdj || w.foto) { const f = T('button', 'fotoC'), i = new Image(); f.type = 'button'; f.setAttribute('aria-label', 'Otwórz zdjęcie'); i.alt = ''; f.append(i); f.onclick = () => duzeC(w); obrazekC(w, i); b.append(f); }
    if (w.tekst) b.append(T('span', 'tekstC', w.tekst));
    if (w.mn) b.append(zalacznikC(PINEZKA, w.mn, gdzieJa() && w.m ? metryDo(metrow(w.m, gdzieJa())) + ' stąd' : 'Pokaż na mapie', () => naMapeC(w)));
    if (w.tn) b.append(zalacznikC(SZLAK, w.tn, w.to, () => trasaC(w)));
    if (w.k?.length) { const k = P('', () => zmienC(() => kciukC(w)), 'kciukC' + (w.k.some(y => y[1] === ek.id) ? ' dalem' : '')); k.append(rys(KCIUK), String(w.k.length)); k.setAttribute('aria-label', 'Kciuki: ' + w.k.map(y => ksywkaC(g.id, y[1])).join(', ')); b.append(k); }
    przytrzymaj(b, () => opcjeC(w)); dymki.push(b);
    if (!w.c) dymki.push(T('p', 'stanC', w.zle ? 'Nie wysłano. Przytrzymaj, żeby spróbować jeszcze raz.' : navigator.onLine ? 'Wysyłam…' : 'Czeka na zasięg'));
    else if (w === ostMoja) { const cz = x.czyt.filter(([, do_]) => do_ >= w.c).map(([u]) => ksywkaC(g.id, u)); dymki.push(T('p', 'stanC', cz.length ? 'Przeczytali: ' + cz.join(', ') : 'Wysłane')); }
  }
  o.replaceChildren(...dymki); o.scrollTop = naDole ? 1e7 : o.scrollHeight - bylo;
}
const zalacznikC = (d, n, o, f) => { const b = P('', f, 'zalC'); b.append(rys(d), T('span', '', T('b', '', n), o && T('i', '', o))); return b; };
// dłuższe przytrzymanie palcem, prawy przycisk myszy albo Enter
function przytrzymaj(el, f) {
  let t = 0, x0 = 0, y0 = 0, bylo = false; const koniec = () => clearTimeout(t);
  el.addEventListener('pointerdown', e => { bylo = false; x0 = e.clientX; y0 = e.clientY; clearTimeout(t); if (e.button) return; t = setTimeout(() => { bylo = true; navigator.vibrate?.(30); f(); }, 450); });
  el.addEventListener('pointermove', e => { if (Math.hypot(e.clientX - x0, e.clientY - y0) > 10) koniec(); }); for (const n of ['pointerup', 'pointercancel', 'pointerleave']) el.addEventListener(n, koniec);
  el.addEventListener('click', e => { if (bylo) { e.stopPropagation(); e.preventDefault(); bylo = false; } }, true); el.addEventListener('contextmenu', e => { e.preventDefault(); koniec(); if (!bylo) { bylo = e.pointerType === 'touch'; f(); } }); el.addEventListener('keydown', e => { if (e.key === 'Enter' && e.target === el) f(); });
}
function arkusz(tytul, guziki, opis) { const a = $('czatArkusz'); $('czatArkuszTytul').textContent = tytul; $('czatArkuszTresc').replaceChildren(...[opis && T('p', 'drobne', opis), ...guziki.filter(Boolean).map(([n, f, kl]) => P(n, () => { a.close(); f(); }, kl))].filter(Boolean)); if (!a.open) a.showModal(); a.scrollTop = 0; }
async function kciukC(w) { const m = w.k?.find(y => y[1] === ek.id); await (m ? api(`${wpisy('kciuki')}/${m[0]}`, 'DELETE') : api(wpisy('kciuki'), 'POST', {wiadomosc: w.id, kto: ek.id})); }
function opcjeC(w) {
  const g = grupa(czatG), ja = w.u === ek.id, x = rozm.gr[czatG]?.przyp; if (!g) return;
  if (!w.c) { arkusz('Wiadomość jeszcze nie wysłana', [w.zle && ['Spróbuj jeszcze raz', () => { delete w.zle; zachowajCzat(); obrazC = ''; rysujCzat(); oproznijC(); }, 'tak'], ['Usuń', () => { usunZKol(w); rysujCzat(); }]]); return; }
  const dalem = w.k.some(y => y[1] === ek.id);
  arkusz(ja ? 'Twoja wiadomość' : w.n, [[dalem ? 'Cofnij kciuk' : 'Daj kciuk', () => zmienC(() => kciukC(w)), 'tak'], w.tekst && ['Skopiuj tekst', () => navigator.clipboard.writeText(w.tekst).then(() => napiszC('Skopiowane'), () => napiszC('Nie udało się skopiować'))],
    szefuje(g) && (x?.id === w.id ? ['Odepnij', odepnijC] : ['Przypnij na górze', () => zmienC(() => x ? api(`${wpisy('przypiete')}/${x.wpis}`, 'PATCH', {wiadomosc: w.id, kto: ek.id}) : api(wpisy('przypiete'), 'POST', {grupa: g.id, wiadomosc: w.id, kto: ek.id}))]),
    !ja && ['Zgłoś wiadomość', () => zglosTresc('wiadomosc', w.id, `${w.n}: ${coTo(w)}`.slice(0, 300))], (ja || szefuje(g)) && ['Usuń wszystkim', () => { if (confirm('Usunąć tę wiadomość? Zniknie u całej grupy.')) zmienC(() => api(`${wpisy('wiadomosci')}/${w.id}`, 'DELETE').catch(cicho404)); }, 'czerw']], w.k.length ? 'Kciuki: ' + w.k.map(y => ksywkaC(g.id, y[1])).join(', ') : '');
}
function odepnijC() { const x = rozm.gr[czatG]?.przyp; if (x) zmienC(() => api(`${wpisy('przypiete')}/${x.wpis}`, 'DELETE').catch(cicho404)); }
$('czatPrzypUsun').onclick = odepnijC;
$('czatPrzypIdz').onclick = () => { const x = rozm.gr[czatG]?.przyp, e = x && $('czatLista').querySelector(`[data-id="${x.id}"]`); if (e) { naDole = false; e.scrollIntoView({block: 'center'}); e.classList.add('mignij'); setTimeout(() => e.classList.remove('mignij'), 1500); } else if (x) arkusz('Przypięte', [x.m && ['Pokaż na mapie', () => naMapeC({m: x.m, mn: x.opis})]], x.opis); };
$('czatCisza').onclick = () => { if (rozm.cisza[czatG]) delete rozm.cisza[czatG]; else rozm.cisza[czatG] = true; zachowajCzat(); rysujCzat(); pokazGrupy(); napiszC(rozm.cisza[czatG] ? 'Czat wyciszony: bez okienek i cyferki' : 'Powiadomienia z czatu włączone', 2500); };

/* ---------- zdjęcia, miejsca, trasy z wiadomości ---------- */
const zdjC = new Map(); let tokenC = null;
async function plikC(w, maly) {
  if (w.foto) return (await wezZdjecia(w.id))[0];
  if (!tokenC || Date.now() - tokenC.kiedy > 60000) tokenC = {t: (await api('files/token', 'POST')).token, kiedy: Date.now()};
  const r = await fetch(`${BAZA}/api/files/wiadomosci/${w.id}/${encodeURIComponent(w.zdj)}?token=${tokenC.t}${maly ? '&thumb=480x0' : ''}`); if (!r.ok) throw 0; return r.blob();
}
const wTokuC = new Map();
async function obrazekC(w, i) {
  const u = zdjC.get(w.id); if (u) { i.src = u; return; } if (!wTokuC.has(w.id)) wTokuC.set(w.id, plikC(w, true).then(b => { const a = URL.createObjectURL(b); zdjC.set(w.id, a); return a; }).finally(() => wTokuC.delete(w.id)));
  try { i.src = await wTokuC.get(w.id); i.onload = () => { if (naDole) $('czatLista').scrollTop = 1e7; }; } catch { i.replaceWith('Zdjęcie wczyta się, gdy wróci zasięg'); }
}
async function duzeC(w) {
  try {
    const b = await plikC(w), o = $('zdjecieDuze'), plik = new File([b], 'zdjecie.jpg', {type: 'image/jpeg'}); o.alt = 'Zdjęcie z czatu'; o.src = URL.createObjectURL(b); $('zdjecieOkno').onclose = () => { URL.revokeObjectURL(o.src); o.removeAttribute('src'); };
    $('zdjecieWyslij').hidden = !navigator.canShare?.({files: [plik]}); $('zdjecieWyslij').onclick = () => navigator.share({files: [plik]}).catch(() => {}); $('zdjecieUsun').hidden = true; $('zdjecieZglos').hidden = true; $('zdjecieOkno').showModal();
  } catch { napiszC('Zdjęcie się nie wczytało'); }
}
function naMapeZ() { $('czatOkno').close(); if ($('grupyOkno').open) $('grupyOkno').close(); if (naStarcie()) zamknijStart(); if (plan.otwarty) otworzPlan(false); }
function naMapeC(w) { if (!w.m) return; naMapeZ(); pokazMiejsce({n: w.mn, p: w.m}); }
async function trasaC(w) {
  let t = null; try { const r = await api(`${wpisy('wiadomosci')}/${w.id}?expand=autor`); if (r.trasa) t = zBazyT({...r, przebieg: r.trasa, nazwa: r.trasa_n, km: r.trasa.km}); } catch { napiszC('Trasa otworzy się, gdy będzie zasięg', 3000); return; } if (!t) { napiszC('Nie umiem odczytać tej trasy'); return; }
  const u = () => { const n = {...t, id: Date.now().toString(36) + 'c', kiedy: Date.now()}; delete n.gr; delete n.kto; delete n.sid; delete n.dod; return n; };
  arkusz(w.tn, [['Zobacz na mapie', () => { naMapeZ(); wezTrase(u()); }, 'tak'], ['Zapisz u siebie', () => { trasy = [...trasy, u()]; zachowajTrasy(); napiszC('Zapisane: ' + t.n); }]], w.to);
}

/* ---------- pisanie ---------- */
function pasekPisaniaC() {
  const j = wJezdzie(); $('czatPisz').hidden = j; $('czatJazda').hidden = !j; $('czatGotowe').hidden = j; if (j) { document.activeElement === $('czatPole') && $('czatPole').blur(); $('czatCzytaj').hidden = !rozm.w[czatG]?.some(w => w.u !== ek?.id); }
  $('czatDol').hidden = j || !dolC; if (dolC) $('czatDolTekst').textContent = dolC.plik ? 'Zdjęcie gotowe do wysłania' : dolC.tn ? 'Trasa: ' + dolC.tn : dolC.mn;
}
function rosnij() { const p = $('czatPole'); p.style.height = 'auto'; p.style.height = Math.min(132, p.scrollHeight + 4) + 'px'; $('czatWyslij').disabled = !p.value.trim() && !dolC; }
$('czatPole').addEventListener('input', rosnij); $('czatPole').addEventListener('focus', () => { naDole = true; setTimeout(wysokoscC, 300); });
$('czatPisz').onsubmit = e => { e.preventDefault(); const t = $('czatPole').value.trim(); if (!t && !dolC || wJezdzie()) return; dodajC(czatG, {tekst: t.slice(0, 1000), ...dolC}); dolC = null; $('czatPole').value = ''; rosnij(); rysujCzat(); $('czatPole').focus(); };
$('czatPole').addEventListener('keydown', e => { if (e.key === 'Enter' && !e.shiftKey && matchMedia('(hover:hover)').matches) { e.preventDefault(); $('czatPisz').requestSubmit(); } });
$('czatDolUsun').onclick = () => { dolC = null; rosnij(); pasekPisaniaC(); };
function dolacz(d) { dolC = d; if (!$('czatOkno').open) return; rosnij(); pasekPisaniaC(); }
for (const t of GOTOWE) { const b = document.createElement('button'); b.type = 'button'; b.textContent = t; b.onclick = () => t === 'Utknąłem' ? arkusz('Utknąłem', [['Wyślij z miejscem, w którym jestem', async () => { const g = czatG, p = await tuC(); if (p && zgodaDomC(p)) dodajC(g, {tekst: t, m: p, mn: 'Tu jestem'}); }, 'tak'], ['Wyślij bez miejsca', () => dodajC(czatG, {tekst: t})]], 'Wiadomość zobaczy cała grupa.') : dodajC(czatG, {tekst: t}); $('czatGotowe').append(b); }
// miejsce z GPS: świeże z mapy albo jednorazowe pytanie do telefonu
const tuC = () => ostatni && Date.now() - ostatni.timestamp < (wJezdzie() ? 15000 : 120000) ? Promise.resolve(gdzieJa()) : new Promise(ok => { napiszC('Szukam, gdzie jesteś…', 15000); navigator.geolocation.getCurrentPosition(p => { napiszC('Mam miejsce'); ok([p.coords.longitude, p.coords.latitude]); }, () => { napiszC('GPS nie odpowiada. Wskaż miejsce na mapie', 4000); ok(null); }, {enableHighAccuracy: true, timeout: 15000, maximumAge: 30000}); });
const zgodaDomC = p => !przyDomu(p) || confirm('To miejsce jest blisko Twojego domu albo garażu. Wysłać je grupie?'), kropkaC = p => p.slice(0, 2).map(x => +x.toFixed(6));
$('czatPlus').onclick = () => arkusz('Co dołączyć?', [['Zrób zdjęcie', () => fotkaC(true)], ['Zdjęcie z galerii', () => fotkaC(false)], ['Miejsce, w którym jestem', async () => { const p = await tuC(); if (p && zgodaDomC(p)) dolacz({m: kropkaC(p), mn: 'Tu jestem'}); }], ['Miejsce wskazane na mapie', wskazC], ['Trasa z zapisanych', wybierzTraseC]], 'Na zdjęciach bez obcych twarzy i tablic rejestracyjnych.');
function fotkaC(aparat) { const p = $('czatPlik'); p.value = ''; if (aparat) p.setAttribute('capture', 'environment'); else p.removeAttribute('capture'); p.click(); }
$('czatPlik').onchange = async e => { const p = e.target.files[0]; if (!p) return; napiszC('Przygotowuję zdjęcie…'); try { dolacz({plik: await zmniejsz(p)}); napiszC('Zdjęcie dołączone'); } catch { napiszC('Nie umiem odczytać tego obrazka'); } };
function wskazC() {
  const g = czatG, tekst = $('czatPole').value; naMapeZ(); const wroc = d => { otworzCzat(g); $('czatPole').value = tekst; dolacz(d || null); rosnij(); };
  wskazNaMapie('Przytrzymaj palec na mapie w miejscu, które chcesz wysłać', p => wroc(zgodaDomC(p) ? {m: kropkaC(p), mn: 'Miejsce na mapie'} : null), () => wroc());
}
function wybierzTraseC() {
  const l = [...trasy].sort((a, b) => b.kiedy - a.kiedy); if (!l.length) { arkusz('Trasa z zapisanych', [['Dobrze', () => {}]], 'Nie masz jeszcze zapisanych tras. Ułóż trasę na mapie i dotknij „Zapisz”.'); return; }
  arkusz('Którą trasę wysłać?', l.map(t => [`${t.n}, ${pl(t.metry / 1000, 0)} km`, () => {
    const p = bezDomu([t.start, ...t.cele], t.linia || [], t.powrot); if (!p) { napiszC('Cała trasa jest blisko domu, więc jej nie wysyłam', 4000); return; }
    dolacz({tn: t.n.slice(0, 60), to: `${pl(t.metry / 1000, 0)} km, ${Math.round(t.udzial) ? Math.round(t.udzial) + '% gruntówek' : 'asfalt'}`, t: {start: p[0], cele: p.slice(1), cel: t.cel, niepewne: t.niepewne, powrot: t.powrot || '', wariant: t.wariant || '', udzial: Math.round(t.udzial), sekundy: t.sekundy, km: t.metry / 1000}});
  }]), 'Okolicę domu wycinam.');
}

/* ---------- w czasie jazdy ---------- */
function naGlosC(g, l) {
  const t = l.slice(-3).map(w => `${w.n} ${w.tekst ? 'pisze: ' + w.tekst.slice(0, 200) : w.zdj ? 'przysyła zdjęcie' : w.tn ? 'przysyła trasę ' + w.tn : 'przysyła miejsce na mapie'}.`).join(' '); if (t) powiedz(t); if (l.length) przeczytaneC(g, l.at(-1).c);
}
// małe okienko czeka, aż zniknie ważniejsze pytanie (przeszkoda, zjazd z trasy, zgłaszanie)
function pokazOkienkoC() {
  const g = grupa(okienkoC), l = rozm.nowe[okienkoC]; if (!g || !l?.length || rozm.cisza[okienkoC]) { okienkoC = ''; return; }
  if (!$('karta').hidden || !$('zglos').hidden || !$('pytanie').hidden || !$('wskaz').hidden || plan.otwarty || naStarcie() || document.querySelector('dialog[open]')) return; okienkoC = '';
  const n = l.length === 1 ? `${l[0].n}: nowa wiadomość` : `${krotko(g.n)}, nowe wiadomości: ${l.length}`;
  if (wJezdzie()) karta(n, 'Przeczytaj na głos', () => naGlosC(g.id, rozm.nowe[g.id] || l), 'Jadę', () => { dodajC(g.id, {tekst: 'Jadę'}); podpisz('Wysłane do grupy: Jadę', 2500); }, 15); else karta(n, 'Otwórz', () => otworzCzat(g.id), 'Później', null, 12);
}
$('czatCzytaj').onclick = () => { const l = (rozm.w[czatG] || []).filter(w => w.u !== ek.id); naGlosC(czatG, l.slice(-1)); }; $('czatJade').onclick = () => dodajC(czatG, {tekst: 'Jadę'});

/* ---------- jednorazowa informacja o prywatności ---------- */
function pokazPryw(potem) { $('prywOkno').onclose = null; $('prywDobrze').onclick = () => { ek.pryw = PRYWATNOSC; zachowajEk(); $('prywOkno').close(); potem?.(); }; if (!$('prywOkno').open) $('prywOkno').showModal(); }

if (BAZA) {
  setInterval(() => { if (document.visibilityState === 'visible') sprawdzCzat(); }, CO_CZAT); setInterval(() => { if (okienkoC) pokazOkienkoC(); if ($('czatOkno').open && $('czatPisz').hidden !== wJezdzie()) pasekPisaniaC(); }, 2000);
  addEventListener('online', () => setTimeout(() => { oproznijC(); sprawdzCzat(); }, 2000)); document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') setTimeout(() => { if (czatG) pobierzCzat(); else sprawdzCzat(); oproznijC(); }, 1000); });
}
