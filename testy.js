'use strict';
// Powitanie przy pierwszym otwarciu i uwagi od testujących. Uwaga idzie tam, gdzie wskaże ją piszący; apka sama niczego nie wysyła.
const WITAJ = 'gruntowki-witaj', IPHONE = /iPhone|iPad|iPod/.test(navigator.userAgent), ZAINSTALOWANA = navigator.standalone || matchMedia('(display-mode:standalone)').matches;
$('wersja').textContent = `Wersja ${WERSJA}`;
function witaj() { $('witajIphone').hidden = !IPHONE || ZAINSTALOWANA; $('witajStart').textContent = ostatni ? 'Zamknij' : 'Zaczynamy'; $('witaj').showModal(); $('witaj').scrollTop = 0; }
$('witajStart').onclick = () => { zachowaj(WITAJ, 1); $('witaj').close(); if (nasluch == null) ruszGps(); };
$('witaj').addEventListener('close', () => zachowaj(WITAJ, 1));
$('witajMenu').onclick = () => { menu(false); witaj(); };
// kto już używał apki, ma zapisany licznik kilometrów i powitania nie potrzebuje
if (!wczytaj(WITAJ, 0) && !wczytaj(LICZNIK, null)) witaj();

$('uwagaMenu').onclick = () => { menu(false); $('uwagaMiejsce').disabled = !ostatni; $('uwagaMiejsce').setAttribute('aria-checked', !!ostatni); $('uwaga').showModal(); };
$('uwagaMiejsce').onclick = e => { const b = e.currentTarget; b.setAttribute('aria-checked', b.getAttribute('aria-checked') !== 'true'); };
function tekstUwagi() {
  const w = plan.wynik, c = ostatni?.coords, z = $('uwagaMiejsce').getAttribute('aria-checked') === 'true' && c;
  return [`Gruntówki, wersja ${WERSJA}`, $('uwagaTekst').value.trim() || '(bez opisu)', '', new Date().toLocaleString('pl-PL', {dateStyle: 'short', timeStyle: 'short'}),
    z && `Miejsce: https://www.google.com/maps?q=${c.latitude.toFixed(5)},${c.longitude.toFixed(5)} (dokładność ${Math.round(c.accuracy)} m)`,
    w?.czesci && `Trasa: ${opisKm(w.metry, w.udzial)}, ${jazdaPo?.wTrasie ? 'w trakcie jazdy' : 'nie jadę'}`, `Auto: opony ${auto().opony}${auto().przes ? `, prześwit ${auto().przes} cm` : ''}`,
    `Ekran: ${innerWidth}×${innerHeight}, ${ZAINSTALOWANA ? 'z ekranu głównego' : 'w przeglądarce'}`, `Telefon: ${navigator.userAgent}`].filter(x => x !== false && x != null).join('\n');
}
$('uwagaWyslij').onclick = async () => {
  const text = tekstUwagi();
  try { if (navigator.share) await navigator.share({text}); else { await navigator.clipboard.writeText(text); podpisz('Skopiowane, wklej w wiadomości'); } } catch (e) { if (e?.name === 'AbortError') return; try { await navigator.clipboard.writeText(text); podpisz('Skopiowane, wklej w wiadomości'); } catch { return; } }
  $('uwagaTekst').value = ''; $('uwaga').close();
};
