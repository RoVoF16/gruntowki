'use strict';
// Trasy zapisane pod nazwą: ułożona trasa czeka w telefonie, aż przyjdzie na nią dzień.
// trasa: {id, n: nazwa, kiedy, start, cele, cel, niepewne, powrot, metry, udzial, sekundy, linia: punkty co ok. 100 m, do ukrywania domu w linku}
const ZAPISANE = 'gruntowki-zapisane';
const punktOk = p => Array.isArray(p) && p.length >= 2 && Number.isFinite(p[0]) && Number.isFinite(p[1]);
let trasy = wczytaj(ZAPISANE, []);
trasy = (Array.isArray(trasy) ? trasy : []).filter(t => t && typeof t.id === 'string' && typeof t.n === 'string' && punktOk(t.start) && Array.isArray(t.cele) && t.cele.length && t.cele.every(punktOk));
const zapisana = () => trasy.find(t => t.id === plan.zapis);
let otwartaT = '';
function zachowajTrasy() {
  let ok = true; try { localStorage.setItem(ZAPISANE, JSON.stringify(trasy)); } catch { ok = false; }
  $('trasyMenu').lastChild.textContent = trasy.length ? `Zapisane trasy (${trasy.length})` : 'Zapisane trasy';
  pokazTrasy(); return ok;
}
function proponowanaNazwa() {
  const cel = plan.cele.findLast(c => c[2])?.[2], d = new Date(), n = (cel || `Trasa ${d.getDate()}.${String(d.getMonth() + 1).padStart(2, '0')}`).slice(0, 34);
  let k = 1; while (trasy.some(t => t.n === (k > 1 ? `${n} (${k})` : n))) k++; return k > 1 ? `${n} (${k})` : n;
}
// co najmniej 100 m między punktami, pierwszy i ostatni zostają
function rzadziej(l) {
  const o = [l[0]]; for (const p of l) if (metrow(p, o[o.length - 1]) >= 100) o.push(p);
  o.push(l[l.length - 1]); return o.map(p => p.map(x => +x.toFixed(5)));
}
$('planZapisz').onclick = () => {
  const z = zapisana(); $('trasaOknoTytul').textContent = z ? 'Zapisz zmiany' : 'Zapisz trasę'; $('trasaZapisz').textContent = z ? 'Zapisz zmiany' : 'Zapisz'; $('trasaJakoNowa').hidden = !z;
  $('trasaNazwa').value = z ? z.n : proponowanaNazwa(); $('trasaOkno').showModal(); $('trasaNazwa').select();
};
$('trasaFormularz').onsubmit = e => { e.preventDefault(); zapiszTrase(zapisana()); };
$('trasaJakoNowa').onclick = () => { if ($('trasaNazwa').value.trim() === zapisana()?.n) $('trasaNazwa').value = proponowanaNazwa(); zapiszTrase(null); };
function zapiszTrase(stara) {
  const w = plan.wynik; $('trasaOkno').close(); if (!w?.czesci || plan.liczy) { podpisz('Poczekaj, aż policzę trasę'); return; }
  const {zMapy, zapis, ...stan} = stanPlanu(), byly = trasy;
  const t = {...stan, id: stara?.id || Date.now().toString(36) + Math.random().toString(36).slice(2, 6), n: $('trasaNazwa').value.trim() || proponowanaNazwa(), kiedy: Date.now(), start: [...plan.skad].slice(0, 2), metry: Math.round(w.metry), udzial: w.udzial, sekundy: Math.round(w.sekundy), linia: rzadziej(w.czesci.flatMap(c => c.p))};
  trasy = stara ? trasy.map(x => x === stara ? t : x) : [...trasy, t];
  if (!zachowajTrasy()) { trasy = byly; zachowajTrasy(); podpisz('Pamięć telefonu jest pełna, trasa nie zapisana'); return; }
  // w trakcie jazdy trasa zostaje na mapie, a w domu znika i czeka na liście
  if (plan.przed?.jechal) { plan.zapis = t.id; zapisz(); otworzPlan(false); podpisz('Trasa zapisana'); return; }
  Object.assign(plan, {start: null, zMapy: false, cele: [], powrot: '', zapis: null}); przelicz(); otworzPlan(false);
  karta('Zapisana: ' + t.n, 'Jedź teraz', () => wezTrase(t, true), 'Później', null, 20);
}
function wezTrase(t, jedz) {
  if (plan.cele.length > 1 && !zapisana() && !confirm('Zastąpić obecną trasę? Nie jest zapisana.')) return;
  $('trasyDialog').open && $('trasyDialog').close(); zapamietaj();
  Object.assign(plan, {start: t.start, zMapy: true, cele: [...t.cele], cel: t.cel, niepewne: t.niepewne, powrot: t.powrot || '', zapis: t.id});
  otworzPlan(true); plan.jedzPo = !!jedz; przelicz(true);
}
function pokazTrasy() {
  const l = $('trasyLista'); l.replaceChildren(); $('trasyPusto').hidden = !!trasy.length;
  for (const t of [...trasy].sort((a, b) => b.kiedy - a.kiedy)) {
    const w = document.createElement('div'), g = document.createElement('button'), b = document.createElement('b'), i = document.createElement('i'), s = document.createElement('span'), otw = otwartaT === t.id;
    g.type = 'button'; g.className = 'wynik'; g.setAttribute('aria-expanded', otw); b.textContent = t.n; i.textContent = pl(t.metry / 1000, 1) + ' km';
    s.textContent = [`${Math.round(t.udzial)}% gruntówek`, 'ok. ' + godz(t.sekundy), t.powrot === 'petla' ? 'pętla' : t.powrot && 'powrót asfaltem', new Date(t.kiedy).toLocaleDateString('pl-PL')].filter(Boolean).join(', ');
    g.append(b, i, s); g.onclick = () => { otwartaT = otw ? '' : t.id; pokazTrasy(); }; w.append(g);
    if (otw) {
      const u = document.createElement('input'), a = document.createElement('div'); u.type = 'text'; u.maxLength = 40; u.value = t.n; u.setAttribute('aria-label', 'Nazwa trasy'); u.onchange = () => { t.n = u.value.trim() || t.n; zachowajTrasy(); };
      a.className = 'akcje'; a.append(guzikZ('Jedź', () => wezTrase(t, true), 'glowny'), guzikZ('Pokaż i popraw', () => wezTrase(t)), guzikZ('Wyślij ekipie', () => wyslijTrase(t, t.linia || [], `${t.n}: ${opisKm(t.metry, t.udzial)}`)),
        guzikZ('Usuń', () => { if (!confirm(`Usunąć trasę: ${t.n}?`)) return; trasy = trasy.filter(x => x !== t); zachowajTrasy(); }));
      w.append(u, a);
    }
    l.append(w);
  }
}
$('trasyMenu').onclick = () => { otwartaT = trasy.length === 1 ? trasy[0].id : ''; menu(false); pokazTrasy(); $('trasyDialog').showModal(); };
