'use strict';
// Ekran w Jeepie (ESP32) przez Bluetooth: wysyłam skręty, odbieram cel. Widoczne tylko na koncie właściciela (ksywki się nie powtarzają).
// Bez połączenia nic się tu nie dzieje. Jeepowi wysyłam skręt, metry i godzinę dojazdu, nigdy położenia.
// Wejście pilnuje ESP: kod z jego ekranu daje klucz, a potem telefon za każdym razem odpowiada na losowe pytanie (HMAC).
const JEEP = 'gruntowkiproba-jeep', JEEP_CZYJ = 'RoVo';
const JEEP_USL = '7a1e0001-5c4b-4d57-8a27-6a6565707776', JEEP_DO = '7a1e0002-5c4b-4d57-8a27-6a6565707776', JEEP_OD = '7a1e0003-5c4b-4d57-8a27-6a6565707776';
// stan: '' bez połączenia, 'laczy', 'kod' czeka na kod, 'jest'
const jeep = {stan: '', dev: null, pisz: null, od: null, pytanie: '', klucz: '', skret: null, kolejka: Promise.resolve(), chce: false, prob: 0, tik: 0};
const jeepMoj = () => typeof ek !== 'undefined' && ek?.n === JEEP_CZYJ && !!navigator.bluetooth;
const jeepHex = b => [...new Uint8Array(b)].map(x => x.toString(16).padStart(2, '0')).join('');
async function jeepHmac(klucz, t) {
  const u = new TextEncoder(), k = await crypto.subtle.importKey('raw', u.encode(klucz), {name: 'HMAC', hash: 'SHA-256'}, false, ['sign']);
  return jeepHex(await crypto.subtle.sign('HMAC', k, u.encode(t)));
}

/* ---------- połączenie ---------- */
function jeepStan(s) { jeep.stan = s; jeepPokaz(); }
// po kolei, bo Bluetooth nie przyjmuje dwóch zapisów naraz
function jeepWyslij(t) {
  const p = jeep.pisz; if (!p) return Promise.resolve();
  return jeep.kolejka = jeep.kolejka.then(() => jeep.pisz === p && p.writeValueWithResponse(new TextEncoder().encode(t))).catch(e => dz('jeep zapis: ' + e.name));
}
async function jeepPolacz() {
  if (jeep.stan === 'laczy') return; if (jeep.stan === 'jest') { jeepRozlacz(); return; }
  if (jeep.stan === 'kod') { jeepPytajKod(''); return; }
  try {
    if (!jeep.dev) jeepUzyj(await navigator.bluetooth.requestDevice({filters: [{services: [JEEP_USL]}]}));
  } catch (e) { if (e.name !== 'NotFoundError') { dz('jeep wybór: ' + e.name); podpisz('Włącz Bluetooth i spróbuj jeszcze raz', 4000); } return; }
  jeep.chce = true; jeep.prob = 0; await jeepWejdz();
}
function jeepUzyj(d) {
  jeep.dev = d;
  d.addEventListener('gattserverdisconnected', () => {
    jeep.pisz = null; if ($('jeepKodOkno').open) $('jeepKodOkno').close(); jeepStan(''); dz('jeep: rozłączony');
    if (jeep.chce) jeepPonow();
  });
}
// po zgubieniu połączenia próbuję sam, coraz rzadziej; po 10 próbach czekam na dotknięcie
function jeepPonow() { clearTimeout(jeep.tik); if (jeep.prob++ < 10) jeep.tik = setTimeout(jeepWejdz, Math.min(30000, 2000 * jeep.prob)); else { jeep.chce = false; jeep.dev = null; jeepPokaz(); } }
async function jeepWejdz() {
  if (!jeep.chce || jeep.stan) return; jeepStan('laczy');
  try {
    const u = await (await jeep.dev.gatt.connect()).getPrimaryService(JEEP_USL), od = await u.getCharacteristic(JEEP_OD), pisz = await u.getCharacteristic(JEEP_DO);
    od.addEventListener('characteristicvaluechanged', e => jeepOdbierz(new TextDecoder().decode(e.target.value)));
    jeep.kolejka = Promise.resolve(); jeep.pisz = pisz; jeep.od = od; await od.startNotifications();
    // pytanie czytam, a nie czekam na nie, bo mogło przyjść, zanim zacząłem słuchać
    const t = new TextDecoder().decode(await od.readValue()); if (jeep.stan === 'laczy' && t[0] === 'L') jeepOdbierz(t);
  } catch (e) {
    dz('jeep: ' + e.name); jeep.pisz = null; if (jeep.dev?.gatt.connected) { jeep.dev.gatt.disconnect(); return; }
    jeepStan(''); if (jeep.chce) jeepPonow(); if (jeep.prob === 1) podpisz('Nie widzę Jeepa. Próbuję dalej…', 3000);
  }
}
function jeepRozlacz() { jeep.chce = false; clearTimeout(jeep.tik); jeep.dev?.gatt.disconnect(); jeep.pisz = null; jeepStan(''); }

// L<pytanie> nowe pytanie, OK, NIE<pytanie> zły klucz albo kod, D<nazwa> cel z Jeepa
async function jeepOdbierz(t) {
  if (t[0] === 'L' || t.startsWith('NIE')) {
    const p = t.slice(t[0] === 'L' ? 1 : 3); if (p === jeep.pytanie && t[0] === 'L' && jeep.stan !== 'laczy') return; jeep.pytanie = p;
    const k = t[0] === 'L' ? wczytaj(JEEP, '') : ''; if (k) { await jeepWyslij('A' + await jeepHmac(k, p)); return; }
    const byl = jeep.stan === 'kod'; jeepStan('kod'); jeepPytajKod(byl ? 'Ten kod nie pasuje. Sprawdź ekran w Jeepie.' : '');
  } else if (t === 'OK') {
    if (jeep.klucz) { zachowaj(JEEP, jeep.klucz); jeep.klucz = ''; }
    jeep.prob = 0; if ($('jeepKodOkno').open) $('jeepKodOkno').close(); jeepStan('jest'); podpisz('Połączono z Jeepem'); dz('jeep: połączony'); jeepNadaj();
  } else if (t[0] === 'D' && jeep.stan === 'jest') {
    // powiadomienie bywa ucięte do 20 znaków, więc całą nazwę czytam
    try { t = new TextDecoder().decode(await jeep.od.readValue()); } catch {}
    if (t[0] === 'D') jeepCel(t.slice(1, 61).trim());
  }
}
function jeepPytajKod(blad) { $('jeepKodBlad').textContent = blad; $('jeepKodBlad').hidden = !blad; $('jeepKod').value = ''; if (!$('jeepKodOkno').open) $('jeepKodOkno').showModal(); $('jeepKod').focus(); }
$('jeepKodFormularz').onsubmit = async e => {
  e.preventDefault(); const k = $('jeepKod').value.replace(/\D/g, ''); if (k.length !== 6) { jeepPytajKod('Kod ma 6 cyfr.'); return; }
  const p = jeep.pytanie; jeep.klucz = await jeepHmac(k, 'klucz' + p); await jeepWyslij('P' + await jeepHmac(k, p));
};
$('jeepKodAnuluj').onclick = () => { $('jeepKodOkno').close(); jeepRozlacz(); };

/* ---------- skręty ---------- */
// woła to pokazSkret w jedz.js, czyli Jeep widzi dokładnie to samo co okienko na mapie
window.jeepSkret = (s, d, opis, potem) => { jeep.skret = s && {t: s.t, kat: Math.round(s.kat || 0), nr: Math.round(s.m || 0), d: d ? Math.round(d) : s.t === 'zawroc' || opis ? -1 : 0, opis: opis || (s.t === 'niepewna' ? 'niepewna droga' : opisz(s)), potem: potem ? 'potem ' + opisz(potem) : ''}; jeepNadaj(); };
function jeepNadaj() {
  // w tle strona nie dostaje GPS, więc milczę, a Jeep po 3 sekundach sam skasuje strzałkę
  if (jeep.stan !== 'jest' || document.visibilityState !== 'visible') return;
  const s = jeep.skret, j = jazdaPo?.wTrasie ? jazdaPo : null, zost = j ? j.dl - j.gdzie : 0, czysc = t => String(t).replace(/[|\n]/g, ' ').slice(0, 48);
  const t = !s || plan.otwarty ? 'N-' : Date.now() - ostatniCzas > 15000 ? 'NG' : 'N' + [s.t, s.kat, s.nr, s.d, Math.round(zost), j ? new Date(Date.now() + j.w.sekundy * zost / j.dl * 1000).toLocaleTimeString('pl-PL', {hour: '2-digit', minute: '2-digit'}) : '', czysc(s.opis), czysc(s.potem)].join('|');
  // czekający zapis wystarczy jeden, następny weźmie nowsze dane
  if (jeep.czeka) return; jeep.czeka = true; jeepWyslij(t).finally(() => { jeep.czeka = false; });
}

/* ---------- cel z Jeepa ---------- */
// nazwę znajduje moja wyszukiwarka; najpierw „Moje miejsca”, na przykład Dom
async function jeepCel(nazwa) {
  // Ślęża to nie Ślęza: dokładna pisownia wygrywa z bliższym miejscem
  const dokladna = l => l.find(m => m.n.toLowerCase() === nazwa.toLowerCase()) || l[0];
  if (!nazwa) return; const q = uprosc(nazwa), moje_ = miejsca.find(m => uprosc(m.n) === q); let m = moje_?.p ? {n: moje_.n, p: moje_.p} : null;
  if (!m && !moje_) try { const b = await bazaNaJuz(), r = rodzajZ(q); m = (r && najblizsze(b, r.r, r.reszta)[0]) || dokladna(poNazwie(b, q, nazwa.toLowerCase())) || (await adresy(b, q))[0] || null; } catch (e) { dz('jeep cel: ' + e.name); }
  const tu = gdzieJa(), jest = !!plan.cele.length, zamknij = f => () => { $('jeepCelOkno').close(); if (naStarcie()) zamknijStart(); f(); };
  $('jeepCelNazwa').textContent = m ? m.n : nazwa; $('jeepCelOpis').textContent = m ? [m.gdzie, tu && `${metryDo(metrow(m.p, tu))} w linii prostej`].filter(Boolean).join(', ') : moje_ ? 'To miejsce nie jest jeszcze ustawione. Zrobisz to w Ustawieniach, Moje miejsca.' : 'Nie znalazłem takiego miejsca.';
  $('jeepCelJedz').hidden = !m; $('jeepCelDodaj').hidden = !m || !jest; $('jeepCelJedz').textContent = jest ? 'Jedź tylko tu' : 'Jedź';
  $('jeepCelJedz').onclick = zamknij(() => jedzDo(m)); $('jeepCelDodaj').onclick = zamknij(() => dodajPoDrodze([...m.p, m.n]));
  $('jeepCelInne').onclick = zamknij(() => { $('szukajPole').value = nazwa; otworzSzukanie(); });
  if (!$('jeepCelOkno').open) $('jeepCelOkno').showModal(); mow(m ? `Jeep: ${m.n}.` : 'Jeep: nie znalazłem tego miejsca.');
}

/* ---------- przyciski ---------- */
function jeepPokaz() {
  const moj = jeepMoj(), t = {laczy: 'Szukam Jeepa…', kod: 'Wpisz kod z Jeepa', jest: 'Jeep połączony'}[jeep.stan] || 'Połącz z Jeepem';
  for (const id of ['startJeep', 'jeepMenu']) { const b = $(id); b.hidden = !moj; b.lastChild.textContent = t; b.setAttribute('aria-pressed', jeep.stan === 'jest'); }
  if (!moj && jeep.dev) { jeepRozlacz(); jeep.dev = null; }
}
$('startJeep').onclick = $('jeepMenu').onclick = jeepPolacz;
// co sekundę: konto mogło się zmienić, a Jeep musi wiedzieć, że dalej tu jestem
setInterval(() => { if ($('startJeep').hidden === jeepMoj()) jeepPokaz(); jeepNadaj(); }, 1000);
addEventListener('DOMContentLoaded', async () => {
  jeepPokaz(); if (!jeepMoj() || !wczytaj(JEEP, '')) return;
  // tylko gdy Chrome pamięta urządzenia: łączę bez pytania
  try { const d = (await navigator.bluetooth.getDevices?.())?.[0]; if (d && !jeep.dev) { jeepUzyj(d); jeep.chce = true; jeepWejdz(); } } catch {}
});
