'use strict';
// Powitanie przy pierwszym otwarciu.
const WITAJ = 'gruntowkiproba-witaj';
function witaj() { $('witajIphone').hidden = !IPHONE || ZAINSTALOWANA; $('witajStart').textContent = ostatni ? 'Zamknij' : 'Zaczynamy'; $('witaj').showModal(); $('witaj').scrollTop = 0; }
$('witajStart').onclick = () => { zachowaj(WITAJ, 1); $('witaj').close(); if (nasluch == null) ruszGps(); };
$('witaj').addEventListener('close', () => zachowaj(WITAJ, 1));
$('witajMenu').onclick = () => { menu(false); witaj(); };
// kto już używał apki, ma zapisany licznik kilometrów i powitania nie potrzebuje
if (!wczytaj(WITAJ, 0) && !wczytaj(LICZNIK, null) && !wracaZLogowania()) najpierwBeta(witaj);
