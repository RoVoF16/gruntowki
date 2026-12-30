'use strict';
// Dziennik apki: ostatnie błędy i zdarzenia, trzymane w telefonie. Wychodzi stąd tylko razem z uwagą, którą sam wyślesz. Położenia, haseł i kluczy nie zapisuję.
const IPHONE = /iPhone|iPad|iPod/.test(navigator.userAgent), ZAINSTALOWANA = navigator.standalone || matchMedia('(display-mode:standalone)').matches;
const DZIENNIK = 'gruntowkiproba-dziennik', ILE_DZ = 250;
let dziennik = [], dzTik = 0, dzOst = '', dzRazy = 0;
try { dziennik = JSON.parse(localStorage.getItem(DZIENNIK)) || []; if (!Array.isArray(dziennik)) dziennik = []; } catch {}
const czyscDz = t => String(t).replace(/eyJ[\w.-]+/g, '[klucz]').replace(/([?&#](?:code|state|kod|zapros|z|t)=)[^\s&'"]+/g, '$1[…]').replace(/-?\d{1,3}[.,]\d{3,}/g, '[…]').replace(/[\w.+-]+@[\w-]+\.[\w.]+/g, '[mail]').slice(0, 300);
function dz(t) {
  t = czyscDz(t); const teraz = new Date().toLocaleString('sv-SE').slice(5);
  // ten sam błąd w kółko zajmuje jedną linijkę
  if (t === dzOst && dziennik.length) dziennik[dziennik.length - 1] = `${teraz} ${t} (×${++dzRazy})`; else { dzOst = t; dzRazy = 1; dziennik.push(`${teraz} ${t}`); if (dziennik.length > ILE_DZ) dziennik.splice(0, dziennik.length - ILE_DZ); }
  clearTimeout(dzTik); dzTik = setTimeout(zapiszDz, 800);
}
function zapiszDz() { try { localStorage.setItem(DZIENNIK, JSON.stringify(dziennik)); } catch {} }
addEventListener('error', e => { if (e.message) dz(`BŁĄD ${e.message} (${String(e.filename).split('/').pop()}:${e.lineno}:${e.colno})`); else if (e.target?.src || e.target?.href) dz('nie wczytało się: ' + String(e.target.src || e.target.href).split('/').pop().split('?')[0]); }, true);
addEventListener('unhandledrejection', e => dz('BŁĄD ' + (e.reason?.stack || e.reason?.message || e.reason)));
addEventListener('offline', () => dz('brak zasięgu')); addEventListener('online', () => dz('jest zasięg'));
document.addEventListener('visibilitychange', () => { dz(document.visibilityState === 'visible' ? 'apka na wierzchu' : 'apka w tle'); if (document.visibilityState === 'hidden') zapiszDz(); });
addEventListener('pagehide', zapiszDz);
