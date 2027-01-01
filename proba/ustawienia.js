'use strict';
// Okienko ustawień oraz moje miejsca: dom, garaż i własne. Zapisane w telefonie, a po zalogowaniu także w kopii na koncie (kopia.js).
const USTAW = 'gruntowkiproba-ustawienia', MIEJSCA = 'gruntowkiproba-miejsca';
const ust = {paliwo: true, ocenaRadar: true, stromo: true, pytajNiepewne: true, obszary: true, przechyl: false, zapisJazdy: true, znacznik: 'strzalka', tryb: 'auto', pikPrzeszkoda: true, ostrzegaj: true, rada: true, podklad: 'mapa', zolte: true, czerwone: true, pokZgl: true, pokRad: true, pikPredkosc: true, pikRadar: true, pikTrasa: true, zapowiedz: true, glos: '', glosnosc: 'reczna', zoomSkret: true, zoomPredkosc: true, kolor: 'niebieska', przyciski: 'zwykle', ukryj: '500', ktoWidzi: 'spol', wieAnonim: false};
const UST0 = {...ust};
const wczytaj = (k, d) => { try { return JSON.parse(localStorage.getItem(k)) ?? d; } catch { return d; } };
const zachowaj = (k, w) => { try { localStorage.setItem(k, JSON.stringify(w)); } catch {} window.kopiaZmiana?.(k); };
for (const [k, w] of Object.entries(wczytaj(USTAW, {}))) if (typeof ust[k] === typeof w) ust[k] = w;

/* ---------- ustawienia ---------- */
function pokazUstawienia() {
  document.querySelectorAll('[data-ust]').forEach(b => { const w = ust[b.dataset.ust]; if (b.classList.contains('przel')) b.setAttribute('aria-checked', w); else b.setAttribute('aria-pressed', b.value === w); });
  document.body.classList.toggle('duze', ust.przyciski === 'duze');
}
document.querySelectorAll('[data-ust]').forEach(b => { b.onclick = () => {
  const k = b.dataset.ust; ust[k] = b.classList.contains('przel') ? !ust[k] : b.value;
  zachowaj(USTAW, ust); pokazUstawienia(); if (k === 'kolor') kolorujTrase(); if (k === 'tryb') zastosujTryb(); if (k === 'znacznik') rysujZnacznik(); if (k === 'przechyl') przechylZmiana(); if (k === 'paliwo') { odswiez(); pokazCel(); }
}; });
// polskie głosy z telefonu; przeglądarka nie mówi, który jest męski, więc wybiera się na słuch
function pokazGlosy() {
  const g = (mowa?.getVoices() || []).filter(v => /^pl/i.test(v.lang)), l = $('glosy'); l.replaceChildren();
  $('glosyOpis').textContent = g.length > 1 ? 'Który głos (dotknij, żeby posłuchać)' : 'Telefon ma tylko jeden polski głos. Kolejne można dodać w ustawieniach Androida, w mowie syntezowanej.';
  if (g.length < 2) return;
  const wybrany = g.find(v => v.voiceURI === ust.glos) || polski || g[0];
  g.slice(0, 8).forEach((v, i) => { const b = document.createElement('button'); b.type = 'button'; b.textContent = 'Głos ' + (i + 1); b.setAttribute('aria-pressed', v.voiceURI === wybrany.voiceURI);
    b.onclick = () => { ust.glos = v.voiceURI; zachowaj(USTAW, ust); pokazGlosy(); mowa.cancel(); powiedz('Za sto metrów w prawo.'); }; l.append(b); });
}
mowa?.addEventListener?.('voiceschanged', pokazGlosy);
$('ustawieniaMenu').onclick = () => { pokazGlosy(); pokazMiejsca(); $('ustawienia').showModal(); $('ustawienia').scrollTop = 0; };
document.querySelectorAll('[data-zamknij]').forEach(b => { b.onclick = () => b.closest('dialog').close(); });
pokazUstawienia();

/* ---------- moje miejsca ---------- */
const poprawne = m => m && typeof m.n === 'string' && (m.p === null || Array.isArray(m.p) && m.p.length === 2 && m.p.every(Number.isFinite));
let miejsca = wczytaj(MIEJSCA, []); miejsca = Array.isArray(miejsca) ? miejsca.filter(poprawne) : [];
for (const n of ['Garaż', 'Dom']) if (!miejsca.some(m => m.n === n)) miejsca.unshift({n, p: null});
const STALE = ['Dom', 'Garaż'];
let ustawiane = null, wskazuje = null;      // miejsce w okienku i miejsce, które czeka na palec na mapie
function pokazMiejsca() {
  const guzik = (t, klasa, f, opis) => { const g = document.createElement('button'); g.type = 'button'; g.textContent = t; if (klasa) g.className = klasa; if (opis) g.setAttribute('aria-label', opis); g.onclick = f; return g; };
  const l = $('miejsca'); l.replaceChildren();
  for (const m of miejsca) {
    const g = guzik('', 'miejsce', () => m.p ? jedzDo(m) : ustawMiejsce(m)), b = document.createElement('b'), s = document.createElement('span');
    b.textContent = m.n; s.textContent = m.p ? 'ułóż trasę' : 'ustaw miejsce'; g.append(b, s); l.append(g);
  }
  l.append(guzik('Dodaj miejsce', '', () => ustawMiejsce({n: '', p: null})));
  const u = $('miejscaLista'); u.replaceChildren();
  for (const m of miejsca) {
    const w = document.createElement('div'), b = document.createElement('b'); b.textContent = m.n; w.append(b, guzik(m.p ? 'Zmień' : 'Ustaw', '', () => ustawMiejsce(m), `${m.p ? 'Zmień' : 'Ustaw'}: ${m.n}`));
    if (m.p) w.append(guzik('Usuń', '', () => { if (STALE.includes(m.n)) m.p = null; else miejsca = miejsca.filter(x => x !== m); zmienioneMiejsca(); }, 'Usuń: ' + m.n));
    u.append(w);
  }
}
function zmienioneMiejsca() { zachowaj(MIEJSCA, miejsca); pokazMiejsca(); odswiez(); }
function ustawMiejsce(m) {
  ustawiane = m; const nowe = !m.n;
  $('miejsceTytul').textContent = nowe ? 'Nowe miejsce' : `Gdzie jest ${m.n.toLowerCase()}?`;
  if (!STALE.includes(m.n) && !nowe) $('miejsceTytul').textContent = m.n;
  $('miejsceNazwaPole').hidden = !nowe; $('miejsceNazwa').value = ''; $('miejsceBlad').hidden = true;
  $('miejsceTu').disabled = !ostatni; $('miejsceTu').textContent = ostatni ? 'Tu, gdzie jestem' : 'Tu, gdzie jestem (włącz GPS)';
  $('miejsceOkno').showModal();
}
function nazwane() {
  if (ustawiane.n) return true;
  const n = $('miejsceNazwa').value.trim().slice(0, 24), zajeta = miejsca.some(m => m.n.toLowerCase() === n.toLowerCase());
  $('miejsceBlad').hidden = !!n && !zajeta; $('miejsceBlad').textContent = zajeta ? 'Masz już miejsce o tej nazwie.' : 'Wpisz nazwę miejsca.';
  if (!n || zajeta) { $('miejsceNazwa').focus(); return false; }
  ustawiane = {n, p: null}; return true;
}
function zapiszMiejsce(m, p) { m.p = p.map(x => +x.toFixed(6)); if (!miejsca.includes(m)) miejsca.push(m); zmienioneMiejsca(); podpisz('Zapisane: ' + m.n); }
$('miejsceTu').onclick = () => { if (!nazwane()) return; zapiszMiejsce(ustawiane, gdzieJa()); $('miejsceOkno').close(); };
$('miejsceMapa').onclick = () => {
  if (!nazwane()) return;
  wskazuje = ustawiane; $('miejsceOkno').close(); if ($('ustawienia').open) $('ustawienia').close(); menu(false); if (plan.otwarty) otworzPlan(false);
  sledz = false; $('wroc').setAttribute('aria-pressed', false);
  $('wskazTekst').textContent = `Przytrzymaj palec na mapie tam, gdzie jest: ${wskazuje.n}`; $('wskaz').hidden = false;
};
$('wskazAnuluj').onclick = () => { wskazuje = null; $('wskaz').hidden = true; };
// przytrzymanie palca: najpierw czekające miejsce, a dopiero bez niego punkt trasy
function zlapMiejsce(p) {
  if (!wskazuje) return false;
  navigator.vibrate?.(30); const m = wskazuje; wskazuje = null; $('wskaz').hidden = true; zapiszMiejsce(m, p); return true;
}
function jedzDo(m) {
  if (plan.cele.length > 1 && !confirm(`Zastąpić obecną trasę dojazdem do: ${m.n}?`)) return;
  zapamietaj(); Object.assign(plan, {zapis: null, start: null, zMapy: false, cele: [[m.p[0], m.p[1], m.n]], powrot: ''}); otworzPlan(true); przelicz(true);
}

/* ---------- strefa prywatności ---------- */
// w wysyłanym linku punkty blisko domu i garażu zastępuję miejscem na trasie poza strefą; null = nie ma czego wysłać
function bezDomu(punkty, linia, powrot) {
  const r = +ust.ukryj, dom = miejsca.filter(m => STALE.includes(m.n) && m.p).map(m => m.p);
  const jawny = q => dom.every(d => Math.hypot((q[0] - d[0]) * JX, (q[1] - d[1]) * JY) >= r);
  if (!r || punkty.every(jawny)) return punkty;
  const o = punkty.filter((q, i) => i === 0 || i === punkty.length - 1 || jawny(q));
  const pierwszy = linia.find(jawny), ostatniP = linia.findLast(jawny); if (!pierwszy) return null;
  if (!jawny(o[0])) o[0] = pierwszy;
  if (!jawny(o[o.length - 1])) { if (powrot && o.length > 2) o.pop(); else o[o.length - 1] = ostatniP; }
  return o[0] === o[o.length - 1] ? null : o;
}
pokazMiejsca();
