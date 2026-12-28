'use strict';
// Moje auta: opony, szerokość i wysokość. Trasa omija drogi, na których wybrane auto by się nie zmieściło albo ugrzęzło.
// auto: {n: nazwa, opony: 'MT' | 'AT' | 'szosa', szer, wys: centymetry, 0 = nie podano}
const AUTA = 'gruntowki-auta', OPONY = {
  MT: 'Jedziesz wszędzie. Trasa omija tylko miejsca nie do przejechania.',
  AT: 'Trasa omija zgłoszone błoto, piach, głębokie koleiny, brody i śnieg, jeśli jest inna droga.',
  szosa: 'Tylko asfalt i drogi żwirowe. Trasa omija też zgłoszone koleiny, błoto, kamienie i uskoki.'};
const nowe = n => ({n, opony: 'AT', szer: 0, wys: 0});
const wymiar = x => x === 0 || Number.isInteger(x) && x >= 100 && x <= 400;
let garaz = wczytaj(AUTA, null);
garaz = {auta: (Array.isArray(garaz?.auta) ? garaz.auta : []).filter(a => a && typeof a.n === 'string' && Object.hasOwn(OPONY, a.opony) && wymiar(a.szer) && wymiar(a.wys)).slice(0, 6), nr: garaz?.nr};
if (!garaz.auta.length) garaz.auta = [nowe('Moje auto')];
if (!garaz.auta[garaz.nr]) garaz.nr = 0;
const auto = () => garaz.auta[garaz.nr];
// zmiana auta zmienia trasę i to, które zgłoszenia ją blokują
function zmienioneAuto() { zachowaj(AUTA, garaz); pokazAuto(); rysujZgl(); if (plan.cele.length && !jazdaPo?.wTrasie) przelicz(); }
function pokazAuto() {
  const l = $('auta'), a = auto(), g = (t, f, p) => { const b = document.createElement('button'); b.type = 'button'; b.textContent = t; b.onclick = f; if (p != null) b.setAttribute('aria-pressed', p); return b; };
  l.replaceChildren(...garaz.auta.map((x, i) => g(x.n, () => { garaz.nr = i; zmienioneAuto(); }, i === garaz.nr)));
  if (garaz.auta.length < 6) l.append(g('Dodaj auto', () => { garaz.auta.push(nowe('Auto ' + (garaz.auta.length + 1))); garaz.nr = garaz.auta.length - 1; zmienioneAuto(); $('autoNazwa').focus(); $('autoNazwa').select(); }));
  $('autoNazwa').value = a.n; $('autoSzer').value = a.szer || ''; $('autoWys').value = a.wys || ''; $('autoBlad').hidden = true;
  document.querySelectorAll('[data-opony]').forEach(b => b.setAttribute('aria-pressed', b.dataset.opony === a.opony)); $('oponyOpis').textContent = OPONY[a.opony];
  $('autoUsun').hidden = garaz.auta.length < 2;
}
document.querySelectorAll('[data-opony]').forEach(b => { b.onclick = () => { auto().opony = b.dataset.opony; zmienioneAuto(); }; });
$('autoNazwa').onchange = e => { auto().n = e.target.value.trim().slice(0, 24) || auto().n; zmienioneAuto(); };
// przyjmuję centymetry albo metry: 186, 1,86 i 1.86 znaczą to samo
for (const [id, k] of [['autoSzer', 'szer'], ['autoWys', 'wys']]) $(id).onchange = e => {
  const t = e.target.value.replace(',', '.').replace(/[^\d.]/g, ''); let x = t ? Number(t) : 0; if (x < 10) x *= 100; x = Math.round(x);
  if (!wymiar(x)) { $('autoBlad').textContent = 'Podaj od 100 do 400 cm, na przykład 186.'; $('autoBlad').hidden = false; return; }
  auto()[k] = x; zmienioneAuto();
};
$('autoUsun').onclick = () => { if (!confirm(`Usunąć: ${auto().n}?`)) return; garaz.auta.splice(garaz.nr, 1); garaz.nr = 0; zmienioneAuto(); };
