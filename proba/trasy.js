'use strict';
// Zapisane trasy i historia przejazdów. Historia: każda trasa, którą ktoś pojechał, sama z nazwą celu i datą. Zapisane: wycieczki (gruntówki, pętle,
// trasy z kilkoma punktami), rozpoznane same, oraz każda trasa zapisana przyciskiem.
// trasa: {id, n: nazwa, kiedy, start, cele, cel, niepewne, powrot, wariant, metry, udzial, sekundy, linia: rzadkie punkty, do ukrywania domu w linku}
const ZAPISANE = 'gruntowkiproba-zapisane', HISTORIA = 'gruntowkiproba-historia', ILE_HISTORII = 200;
const punktOk = p => Array.isArray(p) && p.length >= 2 && Number.isFinite(p[0]) && Number.isFinite(p[1]);
const dobraTrasa = t => t && typeof t.id === 'string' && typeof t.n === 'string' && punktOk(t.start) && Array.isArray(t.cele) && t.cele.length > 0 && t.cele.every(punktOk), wczytajTrasy = k => { const l = wczytaj(k, []); return (Array.isArray(l) ? l : []).filter(dobraTrasa); };
let trasy = wczytajTrasy(ZAPISANE), historia = wczytajTrasy(HISTORIA), zakladkaT = 'zapisane';
// wycieczka: co najmniej 30% gruntówek, pętla albo powrót, albo trzy własne punkty
const wycieczka = t => t.udzial >= 30 || !!t.powrot || t.cele.length >= 3, kluczT = t => JSON.stringify([t.cele.map(c => c.slice(0, 2)), t.powrot || '']);
const zapisana = () => trasy.find(t => t.id === plan.zapis);
let otwartaT = '';
function zachowajHistorie() { let ok = true; try { localStorage.setItem(HISTORIA, JSON.stringify(historia)); } catch { ok = false; } window.kopiaZmiana?.(HISTORIA); pokazTrasy(); return ok; }
function zachowajTrasy() {
  let ok = true; try { localStorage.setItem(ZAPISANE, JSON.stringify(trasy)); } catch { ok = false; } window.kopiaZmiana?.(ZAPISANE);
  $('trasyMenu').lastChild.textContent = trasy.length ? `Zapisane trasy (${trasy.length})` : 'Zapisane trasy';
  pokazTrasy(); return ok;
}
function proponowanaNazwa(t = plan) {
  const cel = t.cele.findLast(c => c[2])?.[2], d = new Date(t.kiedy || Date.now()), n = (cel || `Trasa ${d.getDate()}.${String(d.getMonth() + 1).padStart(2, '0')}`).slice(0, 34);
  let k = 1; while (trasy.some(t => t.n === (k > 1 ? `${n} (${k})` : n))) k++; return k > 1 ? `${n} (${k})` : n;
}
// co najmniej 100 m między punktami, pierwszy i ostatni zostają
function rzadziej(l, co = 100) {
  const o = [l[0]]; for (const p of l) if (metrow(p, o[o.length - 1]) >= co) o.push(p);
  o.push(l[l.length - 1]); return o.map(p => p.map(x => +x.toFixed(5)));
}
$('planZapisz').onclick = () => {
  const z = zapisana(); $('trasaOknoTytul').textContent = z ? 'Zapisz zmiany' : 'Zapisz trasę'; $('trasaZapisz').textContent = z ? 'Zapisz zmiany' : 'Zapisz'; $('trasaJakoNowa').hidden = !z;
  $('trasaNazwa').value = z ? z.n : proponowanaNazwa(); $('trasaOkno').showModal(); $('trasaNazwa').select();
};
$('trasaFormularz').onsubmit = e => { e.preventDefault(); zapiszTrase(zapisana()); };
$('trasaJakoNowa').onclick = () => { if ($('trasaNazwa').value.trim() === zapisana()?.n) $('trasaNazwa').value = proponowanaNazwa(); zapiszTrase(null); };
function nowyWpis(n, id, co) {
  const w = plan.wynik, {zMapy, zapis, ...stan} = stanPlanu();
  return {...stan, id: id || Date.now().toString(36) + Math.random().toString(36).slice(2, 6), n, kiedy: Date.now(), start: [...plan.skad].slice(0, 2), metry: Math.round(w.metry), udzial: w.udzial, sekundy: Math.round(w.sekundy), linia: rzadziej(w.czesci.flatMap(c => c.p), co)};
}
const wyczyscPlan = () => { Object.assign(plan, {start: null, zMapy: false, cele: [], powrot: '', zapis: null}); if (auto().opony === 'szosa') plan.cel = 0; przelicz(); };
// cel bez nazwy (punkt z mapy) nazywam od najbliższej miejscowości; listę miejsc trzeba wczytać, więc nazwa przychodzi po chwili
async function nazwijCel(t, zapis) {
  const c = t.cele[t.cele.length - 1]; if (t.cele.findLast(q => q[2])) return;
  try {
    let naj = null, ile = 15000;
    for (const w of (await wezSpis()).get(nazwaK(c[0], c[1])) || []) {
      const {k, d} = await wezPlik(w + '/miejsca.json');
      for (const [r, n, , x, y] of d) if (/^m[123]$/.test(k[r])) { const m = metrow([x / 1e5, y / 1e5], c) / {m1: 3, m2: 1.6, m3: 1}[k[r]]; if (m < ile) { ile = m; naj = n; } }
    }
    if (naj) { t.n = (t.powrot === 'petla' ? 'Pętla: ' : '') + naj; zapis(); }
  } catch {}
}
function doHistorii() {
  const t = nowyWpis(plan.cele.findLast(c => c[2])?.[2] || proponowanaNazwa(), null, 500), l = historia;
  historia = [...historia, t].slice(-ILE_HISTORII); if (!zachowajHistorie()) { historia = l; zachowajHistorie(); return; }
  nazwijCel(t, zachowajHistorie);
}
// wycieczka sama trafia do zapisanych, chyba że już tam jest
function zapamietajWycieczke() {
  const kl = kluczT(plan), ta = trasy.find(t => kluczT(t) === kl); if (ta) return ta;
  const t = nowyWpis(proponowanaNazwa()), l = trasy; if (!wycieczka(t)) return null;
  trasy = [...trasy, t]; if (!zachowajTrasy()) { trasy = l; zachowajTrasy(); return null; }
  nazwijCel(t, zachowajTrasy); return t;
}
// woła to jedz.js, gdy zaczynam jechać po trasie; dalsza jazda do tego samego celu to nadal ten sam przejazd
function zapiszPrzejazd() {
  if (!plan.wynik?.czesci || !plan.cele.length) return;
  const o = historia[historia.length - 1], cel = l => l[l.length - 1].slice(0, 2).join();
  if (o && Date.now() - o.kiedy < 6 * 3600e3 && cel(o.cele) === cel(plan.cele)) { if (kluczT(o) !== kluczT(plan)) { o.cele = [...plan.cele]; zachowajHistorie(); } return; }
  doHistorii(); const t = zapamietajWycieczke(); if (t && !plan.zapis) { plan.zapis = t.id; zapisz(); }
}
// koniec prowadzenia niczego nie usuwa: trasa jest w historii albo, jako wycieczka, w zapisanych; oddaje, gdzie jej szukać
function odlozTrase() {
  let gdzie = '';
  if (plan.wynik?.czesci && !plan.liczy) { const kl = kluczT(plan); const z = zapisana(); gdzie = z && kluczT(z) === kl || zapamietajWycieczke() ? 'w zapisanych trasach' : 'w historii tras'; if (gdzie === 'w historii tras' && !historia.some(t => kluczT(t) === kl)) doHistorii(); }
  mowa?.cancel(); wyczyscPlan(); return gdzie;
}
$('trasaZakoncz').onclick = () => { menu(false); koniecJazdy(); const g = odlozTrase(); podpisz('Trasa zakończona' + (g ? `. Jest ${g}` : '')); };
function zapiszTrase(stara) {
  const w = plan.wynik; $('trasaOkno').close(); if (!w?.czesci || plan.liczy) { podpisz('Poczekaj, aż policzę trasę'); return; }
  const byly = trasy, t = nowyWpis($('trasaNazwa').value.trim() || proponowanaNazwa(), stara?.id);
  trasy = stara ? trasy.map(x => x === stara ? t : x) : [...trasy, t];
  if (!zachowajTrasy()) { trasy = byly; zachowajTrasy(); podpisz('Pamięć telefonu jest pełna, trasa nie zapisana'); return; }
  navigator.storage?.persist?.().catch(() => {}); pobierzMape(w.czesci.flatMap(c => c.p));
  // w trakcie jazdy trasa zostaje na mapie, a w domu znika i czeka na liście
  if (plan.przed?.jechal) { plan.zapis = t.id; zapisz(); otworzPlan(false); podpisz('Trasa zapisana'); return; }
  wyczyscPlan(); otworzPlan(false);
  karta('Zapisana: ' + t.n, 'Jedź', () => wezTrase(t, true), 'Później', null, 20);
}
function wezTrase(t, jedz) {
  if (plan.cele.length > 1 && !zapisana() && !confirm('Zastąpić obecną trasę? Nie jest zapisana.')) return;
  $('trasyDialog').open && $('trasyDialog').close(); zapamietaj();
  // z historii jadę zwykle z innego miejsca niż wtedy, więc start jest tam, gdzie stoję
  const stad = historia.includes(t) && !t.powrot && ostatni;
  Object.assign(plan, {start: stad ? null : t.start, zMapy: !stad, cele: [...t.cele], cel: t.cel, niepewne: t.niepewne, powrot: t.powrot || '', wariant: t.wariant || '', zapis: trasy.includes(t) ? t.id : null});
  otworzPlan(true); plan.jedzPo = !!jedz; przelicz(true, true);
}
function pokazTrasy() {
  if (zakladkaT === 'grupy' && !ek) zakladkaT = 'zapisane';
  const l = $('trasyLista'), hist = zakladkaT === 'historia', eki = zakladkaT === 'grupy', lista = hist ? historia : eki ? ek.trasy : trasy; l.replaceChildren(); $('trasyPusto').hidden = !!lista.length;
  $('trasyPusto').textContent = eki ? 'Nikt jeszcze nie udostępnił trasy. Swoją pokażesz grupie w zakładce „Zapisane”.' : hist ? 'Historia jest pusta. Każda trasa, którą pojedziesz, zapisze się tu sama.' : 'Nie masz jeszcze zapisanych tras. Ułóż trasę i dotknij „Zapisz”. Wycieczki po gruntówkach zapisują się same.';
  document.querySelectorAll('#trasyZakladki button').forEach(b => { b.setAttribute('aria-pressed', b.value === zakladkaT); b.hidden = b.value === 'grupy' && !ek; const n = b.value === 'historia' ? historia.length : b.value === 'grupy' ? ek?.trasy.length : trasy.length; b.textContent = ({historia: 'Historia', grupy: 'Od grup'}[b.value] || 'Zapisane') + (n ? ` (${n})` : ''); });
  $('trasyWyczysc').hidden = !hist || !historia.length; $('trasyOpis').hidden = eki;
  for (const t of [...lista].sort((a, b) => b.kiedy - a.kiedy)) {
    const w = document.createElement('div'), g = document.createElement('button'), b = document.createElement('b'), i = document.createElement('i'), s = document.createElement('span'), otw = otwartaT === t.id, d = new Date(t.kiedy);
    g.type = 'button'; g.className = 'wynik'; g.setAttribute('aria-expanded', otw); b.textContent = t.n; i.textContent = pl(t.metry / 1000, 1) + ' km';
    s.textContent = [eki && `od: ${t.kto}, ${nazwaGr(t.gr)}`, !hist && !eki && ek?.tr[t.id] && 'widzi: ' + nazwaGr(ek.tr[t.id].g), hist && d.toLocaleString('pl-PL', {day: 'numeric', month: 'numeric', year: 'numeric', hour: '2-digit', minute: '2-digit'}), Math.round(t.udzial) ? `${Math.round(t.udzial)}% gruntówek` : 'asfalt', 'ok. ' + godz(t.sekundy), t.powrot === 'petla' ? 'pętla' : t.powrot && 'powrót asfaltem', !hist && d.toLocaleDateString('pl-PL')].filter(Boolean).join(', ');
    g.append(b, i, s); g.onclick = () => { otwartaT = otw ? '' : t.id; pokazTrasy(); }; w.append(g);
    if (otw) {
      const a = document.createElement('div'); a.className = 'akcje';
      if (t.jazda) { const d = document.createElement('div'); d.className = 'jazdaDane'; d.append(...kafelkiJazdy(t.jazda)); w.append(d); a.append(guzikZ('Pokaż ślad', () => pokazSlad(t))); }
      a.append(guzikZ(hist ? 'Jedź znowu' : 'Jedź', () => wezTrase(t, true), 'glowny'), guzikZ('Pokaż i popraw', () => wezTrase(t)), ...(eki ? [] : [guzikZ('Wyślij link', () => wyslijTrase(t, t.linia || [], `${t.n}: ${opisKm(t.metry, t.udzial)}`))]));
      if (eki) { a.append(guzikZ('Zapisz u siebie', () => { trasy = [...trasy, {...t, id: Date.now().toString(36) + 'e', kiedy: Date.now()}]; zachowajTrasy(); podpisz('Zapisane: ' + t.n); }), guzikZ('Zgłoś trasę', () => zglosTresc('trasa', t.sid, t.n))); w.append(a); l.append(w); continue; }
      if (hist) a.append(guzikZ('Zapisz na stałe', () => { trasy = [...trasy, {...t, id: t.id + 'z', kiedy: Date.now()}]; zachowajTrasy(); podpisz('Zapisane: ' + t.n); }), guzikZ('Usuń', () => { historia = historia.filter(x => x !== t); zachowajHistorie(); }));
      else {
        const u = document.createElement('input'); u.type = 'text'; u.maxLength = 40; u.value = t.n; u.setAttribute('aria-label', 'Nazwa trasy'); u.onchange = () => { t.n = u.value.trim() || t.n; zachowajTrasy(); }; w.append(u);
        if (ek) w.append(wyborKto(ek.tr[t.id]?.g || '', v => dzielTrase(t, v)));
        a.append(guzikZ('Usuń', () => { if (!confirm(`Usunąć trasę: ${t.n}?`)) return; if (ek?.tr[t.id]) dzielTrase(t, ''); trasy = trasy.filter(x => x !== t); zachowajTrasy(); }));
      }
      w.append(a);
    }
    l.append(w);
  }
}
document.querySelectorAll('#trasyZakladki button').forEach(b => { b.onclick = () => { zakladkaT = b.value; otwartaT = ''; pokazTrasy(); }; });
$('trasyWyczysc').onclick = () => { if (!confirm(`Usunąć całą historię, wszystkie przejazdy: ${historia.length}? Zapisane trasy zostaną.`)) return; historia = []; try { localStorage.removeItem(HISTORIA); } catch {} window.kopiaZmiana?.(HISTORIA); pokazTrasy(); };
$('trasyMenu').onclick = () => { zakladkaT = 'zapisane'; otwartaT = trasy.length === 1 ? trasy[0].id : ''; menu(false); pokazTrasy(); $('trasyDialog').showModal(); $('trasyDialog').scrollTop = 0; };
// do wersji 23 zakończona trasa czekała na liście jako „Ostatnia trasa”
function przeniesOstatnia() {
  for (const t of trasy.filter(t => t.auto)) { delete t.auto; const n = t.cele.findLast(c => c[2])?.[2]; if (wycieczka(t)) { t.n = n || proponowanaNazwa(t); nazwijCel(t, zachowajTrasy); } else { trasy = trasy.filter(x => x !== t); t.n = n || proponowanaNazwa(t); historia.push(t); zachowajHistorie(); nazwijCel(t, zachowajHistorie); } }
}
