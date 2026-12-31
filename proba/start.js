'use strict';
// Ekran startowy: garaż, pogoda, planowanie, zgłaszanie i powrót do przerwanej trasy. Leży na mapie, która wczytuje się pod spodem.
const TLO = 'gruntowkiproba-tlo', HASLO = 'gruntowkiproba-haslo', TLA = ['Świt w górach', 'Zima', 'Nocleg przy ognisku', 'Jesień'], TLO_CO = 25000;
// jedno hasło na każde otwarcie panelu, po kolei
const HASLA = ['Rusz w trasę. I pamiętaj o ekwipunku!', 'Lina jest? Łopata jest? No to jazda!', 'Ekwipunek spakowany? To w drogę!', 'Droga czeka. Ekwipunek też zabierz!', 'Zjedź z asfaltu. Tam jest ciekawiej.',
  'Bak pełny, mapa gotowa. Ruszamy!', 'Asfalt poczeka. Gruntówka nie!', 'Błoto się zmyje. Frajda zostanie.', 'Powoli, ale do celu.', 'Reduktor gotowy? To jedziemy!',
  'Zostaw po sobie tylko ślad opon.', 'Dobra ekipa, dobra droga. Jedziemy!', 'Najpierw sprawdź bród, potem gaz.', 'Ciśnienie w oponach sprawdzone? W drogę!', 'Kanapki są? Termos jest? Ruszamy!',
  'Im gorsza droga, tym lepszy dzień.', 'Szekla, lina, dobry humor. Komplet!', 'Kurz opadnie, wspomnienia zostaną.', 'Śmieci zabierz ze sobą, las odwdzięczy się widokiem.', 'Za zakrętem zawsze jest kolejna droga.'];
let tlo = wczytaj(TLO, null), tloTik = 0, hasloTik = 0;
tlo = {nr: Number.isInteger(tlo?.nr) && TLA[tlo.nr] ? tlo.nr : 0, stoi: !!tlo?.stoi};
const naStarcie = () => document.body.classList.contains('start');
const TRYBY = {auto: ['automatyczny', '<circle cx="24" cy="24" r="17" fill="none" stroke="currentColor" stroke-width="4.500"/><path d="M24 7a17 17 0 0 1 0 34Z" fill="currentColor"/>'],
  jasny: ['jasny', '<g fill="none" stroke="currentColor" stroke-width="4.500" stroke-linecap="round"><circle cx="24" cy="24" r="8" fill="currentColor"/><path d="M24 5v5M24 38v5M5 24h5M38 24h5M10.500 10.500l3.500 3.500M34 34l3.500 3.500M37.500 10.500 34 14M14 34l-3.500 3.500"/></g>'],
  ciemny: ['ciemny', '<path d="M20 6a19 19 0 1 0 22 24A16 16 0 0 1 20 6Z" fill="currentColor"/>']};

/* ---------- obrazek ---------- */
function pokazTlo(nr) {
  tlo.nr = nr; zachowaj(TLO, tlo); const [a, b] = $('startTlo').children, stary = b.classList.contains('widac') ? b : a, nowy = a.src ? stary === a ? b : a : a, zmien = () => { if (stary !== nowy) stary.classList.remove('widac'); nowy.classList.add('widac'); };
  nowy.onload = zmien; $('startTlo').classList.toggle('odRazu', !stary.src); nowy.src = `../tla/${nr + 1}.webp`; $('startObraz').textContent = TLA[nr]; $('startObraz').setAttribute('aria-label', `Obrazek: ${TLA[nr]}. Pokaż następny`); opiszTlo();
}
function opiszTlo() {
  $('startStoi').setAttribute('aria-checked', !tlo.stoi); clearInterval(tloTik);
  if (naStarcie() && !tlo.stoi && !bezRuchu.matches) tloTik = setInterval(() => { if (document.visibilityState === 'visible' && !document.querySelector('dialog[open]')) pokazTlo((tlo.nr + 1) % TLA.length); }, TLO_CO);
}
$('startWersja').textContent = `Wersja testowa ${WERSJA}`;
$('startObraz').onclick = () => pokazTlo((tlo.nr + 1) % TLA.length);
$('startStoi').onclick = () => { tlo.stoi = !tlo.stoi; zachowaj(TLO, tlo); opiszTlo(); };

/* ---------- panel ---------- */
function pokazStart() {
  if (!naStarcie()) return; if (typeof pokazGrupy === 'function') pokazGrupy();
  const p = trwajacy(), jest = plan.cele.length && !p?.koniec, w = plan.wynik?.czesci && !plan.liczy ? plan.wynik : null, km = grunt / 1000;
  $('startAuto').textContent = auto().n;
  $('startGlowne').classList.toggle('trasa', !!jest); $('startDalej').hidden = !jest;
  if (jest) { $('startDalejTytul').textContent = p ? 'Jedź dalej' : 'Jedź'; $('startDalejOpis').textContent = nazwaTrasy() + (p ? `, zostało ${kmPo(p.zost)}` : w ? `, ${kmPo(w.metry)}` : ''); }
  $('startKm').textContent = km < 1 ? '' : pl(Math.floor(km)) + ' km'; $('startKmOpis').textContent = km < 1 ? 'Tu policzę kilometry przejechane gruntówkami' : 'gruntówkami już za Tobą';
  $('startTrasy').lastChild.textContent = trasy.length ? `Zapisane trasy (${trasy.length})` : 'Zapisane trasy';
  const [n, rys] = TRYBY[ust.tryb] || TRYBY.auto; $('startTryb').innerHTML = `<svg viewBox="0 0 48 48" aria-hidden="true">${rys}</svg>`; $('startTryb').setAttribute('aria-label', `Wygląd mapy: ${n}. Zmień`);
  pokazPogode(); pokazMapy();
}
const kmPo = m => pl(m / 1000, m < 10000 ? 1 : 0) + ' km', nazwaTrasy = () => krotko(zapisana()?.n || plan.cele.findLast(c => c[2])?.[2] || 'Twoja trasa');
function otworzStart() {
  if (plan.otwarty) otworzPlan(false); document.body.classList.add('start');
  const nr = (wczytaj(HASLO, -1) + 1) % HASLA.length || 0; zachowaj(HASLO, nr); $('startHaslo').textContent = HASLA[nr];
  pokazTlo(tlo.nr); pokazStart(); $('panel').scrollTop = 0; odswiezPogode();
}
function zamknijStart() { document.body.classList.remove('start'); clearInterval(tloTik); if (nasluch == null) ruszGps(); }
// o auto pytam raz, przy otwarciu apki, i tylko wtedy, gdy jest z czego wybierać; później zmienia się je w garażu
function ktoreAuto() {
  if (garaz.auta.length < 2) return;
  $('ktoreLista').replaceChildren(...garaz.auta.map((a, i) => { const b = document.createElement('button'); b.type = 'button'; b.textContent = a.n; b.setAttribute('aria-pressed', i === garaz.nr); b.onclick = () => { $('ktoreOkno').close(); wybierzAuto(i); }; return b; }));
  $('ktoreOkno').showModal();
}
// nowa trasa z panelu: poprzednia nie ginie, tylko trafia do historii albo do zapisanych
function nowaZPanelu() {
  let prob = 0; const dalej = () => { if (plan.cele.length && plan.liczy && prob++ < 40) { $('startHaslo').textContent = 'Chwila, odkładam poprzednią trasę…'; setTimeout(dalej, 250); return; } zamknijStart(); if (plan.cele.length) odlozTrase(); otworzPlan(true); };
  dalej();
}
$('startGaraz').onclick = () => otworzGaraz();
$('startPlanuj').onclick = nowaZPanelu;
$('startMapa').onclick = () => { zamknijStart(); if (ostatni) $('wroc').onclick(); };
$('startZglos').onclick = () => { zamknijStart(); $('zglosPrzycisk').onclick(); };
$('startDalej').onclick = () => { zamknijStart(); jedzDalej(); };
$('startTrasy').onclick = () => $('trasyMenu').onclick();
$('startUstaw').onclick = () => $('ustawieniaMenu').onclick();
$('startTryb').onclick = () => {
  const l = Object.keys(TRYBY); ust.tryb = l[(l.indexOf(ust.tryb) + 1) % l.length]; zachowaj(USTAW, ust); pokazUstawienia(); zastosujTryb(); pokazStart();
  const h = $('startHaslo'), bylo = h.dataset.bylo || h.textContent; h.dataset.bylo = bylo; h.textContent = {auto: 'Mapa sama ściemnia się po zachodzie', jasny: 'Mapa zawsze jasna', ciemny: 'Mapa zawsze ciemna'}[ust.tryb];
  clearTimeout(hasloTik); hasloTik = setTimeout(() => { h.textContent = bylo; delete h.dataset.bylo; }, 2500);
};
$('startMenu').onclick = $('dom').onclick = () => { menu(false, true); otworzStart(); };
$('ustawienia').addEventListener('close', pokazStart); $('garazOkno').addEventListener('close', pokazStart); $('trasyDialog').addEventListener('close', pokazStart);
setInterval(() => { if (naStarcie() && document.visibilityState === 'visible') { odswiezPogode(); pokazPogode(); } }, 60000);

/* ---------- otwarcie apki ---------- */
zastosujTryb();
{
  const p = trwajacy();
  // strona odświeżyła się w trakcie jazdy: prowadzę dalej bez pytania; tak samo bez panelu otwieram linki
  if (p && !p.koniec && Date.now() - p.kiedy < 3 * 60000) { document.body.classList.remove('start'); jedzDalej(); }
  else if (naStarcie() && $('przerwana').hidden && !plan.otwarty) { otworzStart(); if (!wracaZLogowania()) addEventListener('DOMContentLoaded', () => najpierwBeta(ktoreAuto)); }
  else document.body.classList.remove('start');
}
