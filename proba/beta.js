'use strict';
// Beta testy: powitanie przed logowaniem, lista rzeczy do sprawdzenia i wysyłanie uwag z dziennikiem.
const BETA = 'gruntowkiproba-beta', UWAGI = 'gruntowkiproba-uwagi', MAIL = 'gruntowki.app@gmail.com';
$('wersja').textContent = `Wersja ${WERSJA}, próbna (beta)`;
// okienko przeglądarki w Messengerze, Facebooku albo Instagramie: Google nie pozwala się w nim logować
const W_APCE = /FBAN|FBAV|FB_IAB|Messenger|Instagram/i.test(navigator.userAgent); $('betaWApce').textContent = `Google nie pozwala logować się w okienku Messengera, Facebooka ani Instagrama. Dotknij menu w rogu i wybierz otwarcie w przeglądarce ${IPHONE ? 'Safari' : 'Chrome'}, a potem zaloguj się tam.`;
function otworzBeta(blad) {
  if (!BAZA) return; const o = $('betaOkno'), z = mamZapr();
  $('betaBlad').hidden = !blad; $('betaBlad').textContent = blad || ''; $('betaZapr').hidden = !z || !!ek; $('betaIphone').hidden = !IPHONE || !!ZAINSTALOWANA || !!ek; $('betaWApce').hidden = !W_APCE || !!ek; $('betaWejscie').hidden = !!ek; $('betaDalej').hidden = !ek;
  menu(false); if (!o.open) o.showModal(); o.scrollTop = 0;
}
$('betaGoogle').onclick = zaloguj; $('betaDalej').onclick = () => $('betaOkno').close();
$('betaBez').onclick = () => { zachowaj(BETA, WERSJA); $('betaOkno').close(); };
$('betaOkno').addEventListener('close', () => { zachowaj(BETA, WERSJA); poBecie(); });
$('betaMenu').onclick = () => otworzBeta(); $('betaBladOtworz').onclick = () => { $('betaOkno').close(); otworzUwage(); };
document.querySelectorAll('[data-zaloguj]').forEach(b => { b.onclick = () => { b.closest('dialog')?.close(); otworzBeta(); }; });
// powitanie i pytanie o auto czekają, aż zamknie się okno beta testera
let poBecie = () => {};
const najpierwBeta = f => { if ($('betaOkno').open) { const p = poBecie; poBecie = () => { p(); poBecie = () => {}; f(); }; } else f(); };
if (BAZA && !ek && !wczytaj(BETA, 0) && !wracaZLogowania()) otworzBeta();

/* ---------- uwagi ---------- */
let zrzut = null;
function otworzUwage() {
  menu(false); $('uwagaMiejsce').disabled = !ostatni; $('uwagaMiejsce').setAttribute('aria-checked', 'false'); zrzut = null; $('uwagaZrzut').textContent = 'Dołącz zrzut ekranu';
  $('uwagaDoKogo').textContent = ek ? 'Uwaga trafi prosto do Romka. Bez zasięgu zaczeka w telefonie i wyśle się sama.' : `Nie jesteś zalogowany, więc uwaga pójdzie mailem na ${MAIL}. Zrzut ekranu dołącz wtedy sam do maila.`;
  $('uwagaZrzut').hidden = !ek; $('uwagaWyslij').textContent = ek ? 'Wyślij' : 'Otwórz maila'; $('uwagaPodglad').open = false; $('uwagaDziennikTekst').textContent = [...dziennik].reverse().join('\n') || 'Dziennik jest pusty.';
  if (!$('uwaga').open) $('uwaga').showModal();
}
$('uwagaMenu').onclick = otworzUwage;
for (const n of ['uwagaMiejsce', 'uwagaDziennik']) $(n).onclick = e => { const b = e.currentTarget; b.setAttribute('aria-checked', b.getAttribute('aria-checked') !== 'true'); };
const wlaczone = n => $(n).getAttribute('aria-checked') === 'true';
$('uwagaZrzut').onclick = () => { $('zrzutPlik').value = ''; $('zrzutPlik').click(); };
$('zrzutPlik').onchange = async e => { const p = e.target.files[0]; if (!p) return; try { zrzut = await zmniejsz(p); $('uwagaZrzut').textContent = 'Zrzut dołączony. Zmień'; } catch { podpisz('Nie umiem odczytać tego obrazka'); } };
const telefon = () => `${innerWidth}×${innerHeight}, ${ZAINSTALOWANA ? 'z ekranu głównego' : 'w przeglądarce'}, ${navigator.userAgent}`;
function tekstUwagi() {
  const w = plan.wynik, c = ostatni?.coords;
  return [$('uwagaTekst').value.trim(), '', wlaczone('uwagaMiejsce') && c && `Miejsce: https://www.google.com/maps?q=${c.latitude.toFixed(5)},${c.longitude.toFixed(5)} (dokładność ${Math.round(c.accuracy)} m)`,
    w?.czesci && `Trasa: ${opisKm(w.metry, w.udzial)}, ${jazdaPo?.wTrasie ? 'w trakcie jazdy' : 'nie jadę'}`, `Auto: opony ${auto().opony}${auto().przes ? `, prześwit ${auto().przes} cm` : ''}`].filter(x => x !== false && x != null).join('\n').trim();
}
$('uwagaWyslij').onclick = async () => {
  if (!$('uwagaTekst').value.trim()) { $('uwagaTekst').focus(); $('uwagaBlad').hidden = false; return; } $('uwagaBlad').hidden = true;
  const tekst = tekstUwagi(), log = wlaczone('uwagaDziennik') ? dziennik.join('\n') : '';
  if (!ek) {
    // mail ma ograniczoną długość, więc idzie do niego koniec dziennika
    const t = `${tekst}\n\nWersja ${WERSJA}. ${telefon()}${log ? '\n\nDziennik:\n' + log.slice(-1100) : ''}`; location.href = `mailto:${MAIL}?subject=${encodeURIComponent(`Gruntówki ${WERSJA}: błąd`)}&body=${encodeURIComponent(t)}`; $('uwaga').close(); return;
  }
  const u = {id: 'uwaga' + Date.now().toString(36), tekst: tekst.slice(0, 2000), dziennik: log.slice(-29000), telefon: telefon().slice(0, 400), wersja: Math.floor(WERSJA), zrzut: !!zrzut};
  if (zrzut) await zBazy('readwrite', s => s.put([zrzut], u.id)).catch(() => { u.zrzut = false; });
  zachowaj(UWAGI, [...wczytaj(UWAGI, []), u]); if (!wczytaj(UWAGI, []).some(x => x.id === u.id)) { podpisz('Pamięć telefonu jest pełna'); return; }
  $('uwagaTekst').value = ''; $('uwaga').close(); podpisz('Dziękuję. Wysyłam…', 3000);
  await wyslijUwagi().then(ile => podpisz(ile ? 'Uwaga wysłana. Dzięki!' : 'Uwaga czeka na wysłanie', 3000)).catch(() => podpisz('Uwaga czeka w telefonie. Wyślę ją, gdy będzie zasięg', 4000));
};
let uwTrwa = false;
// jedna po drugiej; z telefonu znika dopiero po przyjęciu przez bazę
async function wyslijUwagi() {
  if (!ek || uwTrwa) return 0; uwTrwa = true; let ile = 0;
  try {
    for (let l; ek && (l = wczytaj(UWAGI, [])).length;) {
      const {id, zrzut: jest, ...u} = l[0]; let b = {...u, autor: ek.id};
      if (jest) { const f = await wezZdjecia(id).catch(() => []); if (f[0]) { const d = new FormData(); for (const k in b) d.append(k, b[k]); d.append('zrzut', new File([f[0]], 'zrzut.jpg', {type: 'image/jpeg'})); b = d; } }
      // wpisu, którego baza nie przyjmie nigdy, nie ponawiam bez końca
      try { await api(wpisy('uwagi'), 'POST', b); ile++; } catch (e) { if (e.kod !== 400) throw e; dz('uwaga odrzucona'); }
      zachowaj(UWAGI, wczytaj(UWAGI, []).filter(x => x.id !== id)); if (jest) usunZdjecia(id);
    }
  } finally { uwTrwa = false; }
  return ile;
}
dz(`start, wersja ${WERSJA}, ${ZAINSTALOWANA ? 'z ekranu głównego' : 'w przeglądarce'}`);
