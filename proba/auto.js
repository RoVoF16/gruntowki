'use strict';
// Moje auta: opony, szerokość, wysokość i prześwit. Trasa omija drogi, na których wybrane auto by się nie zmieściło albo ugrzęzło.
// auto: {n: nazwa, opony: 'MT' | 'AT' | 'szosa', szer, wys, przes: centymetry, 0 = nie podano}
const AUTA = 'gruntowkiproba-auta', OPONY = {
  MT: 'Jedziesz wszędzie. Trasa omija tylko miejsca nie do przejechania.',
  AT: 'Trasa omija zgłoszone błoto, piach, głębokie koleiny, brody i śnieg, jeśli jest inna droga.',
  szosa: 'Tylko asfalt i drogi żwirowe. Trasa omija też zgłoszone koleiny, błoto, kamienie i uskoki.'};
const nowe = n => ({n, opony: 'AT', szer: 0, wys: 0, przes: 0, spal: 0, pal: 'benzyna', m: ''});
const zakres = (x, a, b) => x === 0 || Number.isInteger(x) && x >= a && x <= b, wymiar = x => zakres(x, 100, 400), przeswit = x => zakres(x, 8, 60);
let garaz = wczytaj(AUTA, null);
// spalanie w litrach na 100 km; ceny: moje własne, a bez nich średnia krajowa z podanego dnia (e-petrol przez benzynamapa.pl)
const CENY = {benzyna: 5.92, diesel: 6.94, lpg: 3.74}, CENY_Z = '29.12.2026', PALIWO = {benzyna: 'benzyny', diesel: 'oleju napędowego', lpg: 'LPG'};
const ulamek = (x, a, b) => x === 0 || Number.isFinite(x) && x >= a && x <= b, spalanie = x => ulamek(x, 1, 60), cena = x => ulamek(x, 1, 20);
// ta sama kontrola dla aut z telefonu i z kopii na koncie; dodać można 6, a po połączeniu dwóch telefonów bywa więcej
const naprawAuto = a => { if (!a || typeof a.n !== 'string' || !Object.hasOwn(OPONY, a.opony) || !wymiar(a.szer) || !wymiar(a.wys)) return false; if (!przeswit(a.przes)) a.przes = 0; if (!spalanie(a.spal)) a.spal = 0; if (!Object.hasOwn(CENY, a.pal)) a.pal = 'benzyna'; if (typeof a.m !== 'string') a.m = ''; return true; };
garaz = {auta: (Array.isArray(garaz?.auta) ? garaz.auta : []).filter(naprawAuto).slice(0, 12), nr: garaz?.nr};
garaz.ceny = Object.fromEntries(Object.keys(CENY).map(k => [k, 0])); { const c = wczytaj(AUTA, null)?.ceny; for (const k in CENY) if (c?.[k] && cena(c[k])) garaz.ceny[k] = c[k]; }
if (!garaz.auta.length) garaz.auta = [nowe('Moje auto')];
if (!garaz.auta[garaz.nr]) garaz.nr = 0;
const auto = () => garaz.auta[garaz.nr];
// zmiana auta zmienia trasę i to, które zgłoszenia ją blokują
function wybierzAuto(i) { if (i === garaz.nr || !garaz.auta[i]) return; garaz.nr = i; zmienioneAuto(); }
let oponyByly = auto().opony;
function zmienioneAuto() { if (!jazdaPo?.wTrasie && oponyByly !== auto().opony) suwakDlaAuta(); oponyByly = auto().opony; zachowaj(AUTA, garaz); pokazAuto(); rysujZgl(); ustawWarstwy(); window.pokazStart?.(); if (plan.cele.length && !jazdaPo?.wTrasie) przelicz(); else odswiez(); }
function pokazAuto() {
  const l = $('auta'), a = auto(), g = (t, f, p) => { const b = document.createElement('button'); b.type = 'button'; b.textContent = t; b.onclick = f; if (p != null) b.setAttribute('aria-pressed', p); return b; };
  l.replaceChildren(...garaz.auta.map((x, i) => g(x.n, () => { garaz.nr = i; zmienioneAuto(); }, i === garaz.nr)));
  if (garaz.auta.length < 6) l.append(g('Dodaj auto', () => { garaz.auta.push(nowe('Auto ' + (garaz.auta.length + 1))); garaz.nr = garaz.auta.length - 1; zmienioneAuto(); $('autoNazwa').focus(); $('autoNazwa').select(); }));
  $('autoNazwa').value = a.n; $('autoSzer').value = a.szer || ''; $('autoWys').value = a.wys || ''; $('autoPrzes').value = a.przes || ''; $('przeswit').hidden = a.opony === 'szosa'; $('autoBlad').hidden = true;
  document.querySelectorAll('[data-opony]').forEach(b => b.setAttribute('aria-pressed', b.dataset.opony === a.opony)); $('oponyOpis').textContent = OPONY[a.opony];
  $('autoUsun').hidden = garaz.auta.length < 2;
  document.querySelectorAll('[data-paliwo]').forEach(b => b.setAttribute('aria-pressed', b.dataset.paliwo === a.pal)); const przecinek = x => x ? pl(x, x % 1 ? x * 10 % 1 ? 2 : 1 : 0) : '';
  $('autoSpal').value = przecinek(a.spal); $('autoCena').value = przecinek(garaz.ceny[a.pal]); $('autoCena').placeholder = pl(CENY[a.pal], 2);
  $('cenaOpis').textContent = `Z tego liczę koszt paliwa przy planowaniu. Bez Twojej ceny biorę średnią krajową ${PALIWO[a.pal]}: ${pl(CENY[a.pal], 2)} zł z ${CENY_Z}. Darmowego źródła cen z okolicznych stacji jeszcze nie mam.`;
  $('autoKolor').value = a.kolor || ''; $('autoGrupy').setAttribute('aria-checked', !!a.dg); $('autoSpol').setAttribute('aria-checked', !!a.ds);
  $('autoSpisTytul').textContent = a.m || 'Wybierz auto ze spisu'; $('autoLusterka').hidden = !a.bezL;
}
// paliwo i koszt trasy; pusto, dopóki w garażu nie ma spalania
const paliwoNa = m => { const a = auto(), l = m / 1e5 * a.spal, zl = l * (garaz.ceny[a.pal] || CENY[a.pal]); return l && ust.paliwo ? {litry: pl(l, l < 10 ? 1 : 0) + ' l', zl: `${pl(Math.max(1, Math.round(zl)))} zł`} : null; };
const opisPaliwa = m => { const p = paliwoNa(m); return p ? `Paliwo: ok. ${p.litry} ${PALIWO[auto().pal]}, ${p.zl}` : ''; };
document.querySelectorAll('[data-opony]').forEach(b => { b.onclick = () => { auto().opony = b.dataset.opony; zmienioneAuto(); }; });
$('autoNazwa').onchange = e => { auto().n = e.target.value.trim().slice(0, 24) || auto().n; zmienioneAuto(); };
// przyjmuję centymetry albo metry: 186, 1,86 i 1.86 znaczą to samo
for (const [id, k] of [['autoSzer', 'szer'], ['autoWys', 'wys']]) $(id).onchange = e => {
  const t = e.target.value.replace(',', '.').replace(/[^\d.]/g, ''); let x = t ? Number(t) : 0; if (x < 10) x *= 100; x = Math.round(x);
  if (!wymiar(x)) { e.target.closest('.dwa').after($('autoBlad')); $('autoBlad').textContent = 'Podaj od 100 do 400 cm, na przykład 186.'; $('autoBlad').hidden = false; return; }
  auto()[k] = x; if (k === 'szer') delete auto().bezL; zmienioneAuto();
};
$('autoPrzes').onchange = e => {
  const t = e.target.value.replace(',', '.').replace(/[^\d.]/g, ''), x = Math.round(t ? Number(t) * (Number(t) < 1 ? 100 : 1) : 0);
  if (!przeswit(x)) { e.target.parentNode.after($('autoBlad')); $('autoBlad').textContent = 'Prześwit podaj od 8 do 60 cm, na przykład 22.'; $('autoBlad').hidden = false; return; }
  auto().przes = x; zmienioneAuto();
};
$('autoUsun').onclick = () => { if (!confirm(`Usunąć: ${auto().n}?`)) return; garaz.auta.splice(garaz.nr, 1); garaz.nr = 0; zmienioneAuto(); };
document.querySelectorAll('[data-paliwo]').forEach(b => { b.onclick = () => { auto().pal = b.dataset.paliwo; zmienioneAuto(); }; });
for (const [id, dobre, zle] of [['autoSpal', spalanie, 'Spalanie podaj od 1 do 60 litrów, na przykład 11,5.'], ['autoCena', cena, 'Cenę podaj od 1 do 20 zł, na przykład 6,89.']]) $(id).onchange = e => {
  const x = Number(e.target.value.replace(',', '.').replace(/[^\d.]/g, '')) || 0;
  if (!dobre(x)) { $('autoPaliwo').after($('autoBlad')); $('autoBlad').textContent = zle; $('autoBlad').hidden = false; return; }
  if (id === 'autoSpal') auto().spal = x; else garaz.ceny[auto().pal] = x; zmienioneAuto(); odswiez();
};
// kolor i widoczność idą do bazy przy najbliższej synchronizacji
$('autoKolor').onchange = e => { auto().kolor = e.target.value.trim().slice(0, 30); zachowaj(AUTA, garaz); chmuraPozniej(); };
for (const [id, k] of [['autoGrupy', 'dg'], ['autoSpol', 'ds']]) $(id).onclick = () => { auto()[k] = !auto()[k]; zachowaj(AUTA, garaz); pokazAuto(); chmuraPozniej(); };
$('autoLusterka').onclick = () => { const a = auto(); a.szer += 20; delete a.bezL; zmienioneAuto(); };

/* ---------- spis aut ---------- */
// auta.json: marka → model → [od roku, do roku (0 = nadal), szerokość bez lusterek, wysokość], w centymetrach
let spisAut = null;
const opcje = (s, l, pusta) => { s.replaceChildren(...[['', pusta], ...l].map(([v, t]) => { const o = document.createElement('option'); o.value = v; o.textContent = t; return o; })); s.disabled = !l.length; };
function otworzGaraz() {
  pokazAuto(); $('garazOkno').showModal(); $('garazOkno').scrollTop = 0; $('autoSpis').open = !auto().m && !auto().szer;
  spisAut ||= fetch('../auta.json').then(o => { if (!o.ok) throw 0; return o.json(); }).then(d => { opcje($('spisMarka'), Object.keys(d).map(x => [x, x]), 'Wybierz markę'); return d; }).catch(() => { spisAut = null; $('spisOpis').textContent = 'Spis się nie wczytał. Otwórz garaż jeszcze raz z zasięgiem albo wpisz wymiary sam.'; });
}
const lata = ([a, b]) => b ? a === b ? String(a) : `${a}–${b}` : `od ${a}`;
$('spisMarka').onchange = async e => { const d = await spisAut; opcje($('spisModel'), Object.keys(d?.[e.target.value] || {}).map(x => [x, x]), 'Wybierz model'); opcje($('spisLata'), [], 'Wybierz rocznik'); };
$('spisModel').onchange = async e => { const l = (await spisAut)?.[$('spisMarka').value]?.[e.target.value] || []; opcje($('spisLata'), l.map((x, i) => [i, lata(x)]), 'Wybierz rocznik'); if (l.length === 1) { $('spisLata').value = 0; $('spisLata').onchange(); } };
$('spisLata').onchange = async () => {
  const marka = $('spisMarka').value, model = $('spisModel').value, x = $('spisLata').value === '' ? null : (await spisAut)?.[marka]?.[model]?.[$('spisLata').value]; if (!x) return;
  const a = auto(), pelna = `${marka} ${model}`, stara = a.m.replace(/, .*$/, '').slice(0, 24);
  // własnej nazwy nie ruszam, zmieniam tylko domyślną albo tę z poprzedniego wyboru
  if (/^(Moje auto|Auto \d)$/.test(a.n) || stara && a.n === stara) a.n = pelna.slice(0, 24);
  Object.assign(a, {m: `${pelna}, ${lata(x)}`, szer: x[2], wys: x[3], bezL: true}); $('autoSpis').open = false; zmienioneAuto();
};
$('garazMenu').onclick = () => { menu(false); otworzGaraz(); };
