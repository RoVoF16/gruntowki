'use strict';
// Zasady i prawa użytkownika: przyjęcie Regulaminu, informacja o anonimowych zgłoszeniach, zgłaszanie cudzych treści i pobranie swoich danych.
// REGULAMIN: wersja tekstów w regulamin.html i prywatnosc.html. Po ważnej zmianie tekstu podnieś ją tutaj: każdy zobaczy wtedy okno „Nowe zasady”.
const REGULAMIN = '2027-01-01';
// PRYWATNOSC: gdy zmienia się sam opis danych, a Regulamin nie; podnieś ją i popraw okno prywOkno w index.html, a każdy zobaczy je raz
const PRYWATNOSC = '2027-01-02';

/* ---------- Regulamin i zapis zgód ---------- */
// konto sprzed Regulaminu: pytam raz, na ekranie startowym i na postoju
let regPozniej = false;
function pytajORegulamin() {
  if (regPozniej || !ek?.n || ek.reg === REGULAMIN || !naStarcie() || srednia >= 1.5 || document.querySelector('dialog[open]')) return;
  $('noweOnline').setAttribute('aria-checked', !ek.ukryj); $('noweOkno').showModal(); $('noweOkno').scrollTop = 0;
}
// zamknięte bez odpowiedzi: zapytam przy następnym otwarciu apki
$('noweOkno').addEventListener('cancel', () => { regPozniej = true; });
$('noweOnline').onclick = e => { const b = e.currentTarget; b.setAttribute('aria-checked', b.getAttribute('aria-checked') !== 'true'); };
$('noweTak').onclick = () => { ek.reg = REGULAMIN; ek.zgody.push(['regulamin', REGULAMIN, true]); ek.ukryj = $('noweOnline').getAttribute('aria-checked') !== 'true'; zachowajEk(); $('noweOkno').close(); podpisz('Dziękuję. Zapisane'); synchronizuj(); };
$('noweNie').onclick = () => { $('noweOkno').close(); wyloguj(); podpisz('Wylogowano. Dane zostają w telefonie', 4000); };
const zgodaK = tak => { if (ek) { ek.zgody.push(['kopia', REGULAMIN, tak]); zachowajEk(); } };
// każda zgoda i każde jej cofnięcie to osobny wpis z datą z serwera
async function wyslijZgody() {
  while (ek?.zgody.length) {
    const ja = ek, [dokument, wersja, zgoda] = ek.zgody[0];
    try {
      // ponowne logowanie nie dokłada drugiego takiego samego wpisu
      const jest = dokument === 'regulamin' && (await api(`${wpisy('zgody')}?perPage=1&${filtr(`dokument="regulamin" && wersja="${wersja}"`)}`)).items[0];
      if (!jest) await api(wpisy('zgody'), 'POST', {uzytkownik: ja.id, dokument, wersja, zgoda});
    } catch (e) { if (e.kod !== 400) throw e; dz('zgoda odrzucona'); }
    if (ek !== ja) return; ek.zgody.shift(); zachowajEk();
  }
}

/* ---------- kto widzi moje przeszkody ---------- */
const KTO_WIDZI = () => [['spol', 'Społeczność'], ...(prywatne().length ? [['grupa', krotko(prywatne()[0].n)]] : []), ['ja', 'Tylko ja']];
// dotychczasowe zgłoszenia zostają tam, gdzie są
function ustawKtoWidzi(v) { if (v === ust.ktoWidzi) return; for (const z of zgloszenia) if (!z.cudze && z.t && z.dla === undefined) z.dla = domyslnieDla(z.t); ust.ktoWidzi = v; zachowaj(USTAW, ust); zapiszZgl(); }
// raz na konto: przy pierwszym zgłoszeniu dla Społeczności, a w czasie jazdy dopiero po zatrzymaniu
let anonimZ = null;
function anonimInfo(z) { if (ek && !ust.wieAnonim && z.t && wSpol(dlaKogo(z))) { anonimZ = z; pokazAnonim(); } }
function pokazAnonim() {
  if (!anonimZ || srednia >= 1.5 || document.querySelector('dialog[open]')) return; const z = anonimZ; anonimZ = null;
  const gotowe = () => { ust.wieAnonim = true; zachowaj(USTAW, ust); if ($('anonimOkno').open) $('anonimOkno').close(); };
  $('anonimWybor').hidden = true; $('anonimZmien').hidden = $('anonimDobrze').hidden = false; $('anonimDobrze').onclick = gotowe;
  $('anonimZmien').onclick = () => {
    $('anonimZmien').hidden = $('anonimDobrze').hidden = true; $('anonimWybor').hidden = false;
    $('anonimWybor').replaceChildren(...KTO_WIDZI().map(([v, n]) => { const b = guzikZ(v === 'spol' ? 'Społeczność, bez ksywki' : n, () => { ustawKtoWidzi(v); z.dla = domyslnieDla(z.t); zapiszZgl(); gotowe(); podpisz('Zapisane. Widzi: ' + nazwaGr(z.dla).toLowerCase(), 3000); }); b.setAttribute('aria-pressed', v === ust.ktoWidzi); return b; }));
  };
  $('anonimOkno').showModal();
}
setInterval(() => { pokazAnonim(); pytajORegulamin(); if (ek?.n && ek.reg === REGULAMIN && ek.pryw !== PRYWATNOSC && naStarcie() && srednia < 1.5 && !document.querySelector('dialog[open]')) pokazPryw(); }, 5000);

/* ---------- zgłaszanie cudzych treści ---------- */
const POWODY = {nieprawda: 'Nieprawda albo zagrożenie', dane: 'Czyjeś dane lub wizerunek', obrazliwe: 'Obraźliwe', bezprawne: 'Niezgodne z prawem', inne: 'Inne'};
const mogeZglosic = z => !!(ek && z.cudze && z.sid && srednia < 1.5);
function zglosTresc(czego, numer, opis) {
  let powod = ''; $('trescCo').textContent = ({zgloszenie: 'Wpis', zdjecie: 'Zdjęcie', trasa: 'Trasa', osoba: 'Osoba', wiadomosc: 'Wiadomość'}[czego]) + ': ' + opis; $('trescOpis').value = '';
  const rysuj = () => { $('trescPowody').replaceChildren(...Object.entries(POWODY).map(([k, n]) => { const b = guzikZ(n, () => { powod = k; rysuj(); }); b.setAttribute('aria-pressed', k === powod); return b; })); $('trescWyslij').disabled = !powod; };
  rysuj(); $('trescWyslij').onclick = () => {
    if (!ek || !powod) return; ek.tresci.push({czego, numer, powod, opis: [opis, $('trescOpis').value.trim()].filter(Boolean).join('\n').slice(0, 1000)}); zachowajEk(); $('trescOkno').close();
    wyslijTresci().then(() => podpisz('Dziękuję. Sprawdzę to i odpiszę, co zrobiłem', 4000), () => podpisz('Zgłoszenie czeka w telefonie. Wyślę je, gdy będzie zasięg', 4000));
  };
  $('trescOkno').showModal(); $('trescOkno').scrollTop = 0;
}
let treTrwa = false;
async function wyslijTresci() {
  if (treTrwa) return; treTrwa = true;
  try { while (ek?.tresci.length) { const ja = ek; try { await api(wpisy('zgloszenia_tresci'), 'POST', {...ek.tresci[0], zglaszajacy: ja.id, stan: 'nowe'}); } catch (e) { if (e.kod !== 400) throw e; dz('zgłoszenie treści odrzucone'); } if (ek !== ja) return; ek.tresci.shift(); zachowajEk(); } } finally { treTrwa = false; }
}

/* ---------- pobranie moich danych ---------- */
const CRC = Uint32Array.from({length: 256}, (_, n) => { for (let k = 0; k < 8; k++) n = n & 1 ? 0xedb88320 ^ n >>> 1 : n >>> 1; return n >>> 0; });
// zwykły ZIP bez ściskania: otworzy go każdy telefon i komputer. pliki: [[nazwa, Uint8Array]]
function zip(pliki) {
  const cz = [], spis = []; let gdzie = 0; const d = new Date(), czas = d.getHours() << 11 | d.getMinutes() << 5 | d.getSeconds() >> 1, dzien = d.getFullYear() - 1980 << 9 | d.getMonth() + 1 << 5 | d.getDate();
  const nag = (sygn, pola) => { const b = new DataView(new ArrayBuffer(4 + pola.reduce((s, [r]) => s + r, 0))); b.setUint32(0, sygn, true); let i = 4; for (const [r, w] of pola) { if (r === 2) b.setUint16(i, w, true); else b.setUint32(i, w, true); i += r; } return new Uint8Array(b.buffer); };
  for (const [n, t] of pliki) {
    const nazwa = new TextEncoder().encode(n); let c = ~0; for (const x of t) c = CRC[(c ^ x) & 255] ^ c >>> 8; c = ~c >>> 0;
    const wspolne = [[2, 0x800], [2, 0], [2, czas], [2, dzien], [4, c], [4, t.length], [4, t.length], [2, nazwa.length], [2, 0]], g = nag(0x04034b50, [[2, 20], ...wspolne]);
    cz.push(g, nazwa, t); spis.push(nag(0x02014b50, [[2, 20], [2, 20], ...wspolne, [2, 0], [2, 0], [2, 0], [4, 0], [4, gdzie]]), nazwa); gdzie += g.length + nazwa.length + t.length;
  }
  const ile = spis.reduce((s, x) => s + x.length, 0); return new Blob([...cz, ...spis, nag(0x06054b50, [[2, 0], [2, 0], [2, pliki.length], [2, pliki.length], [4, ile], [4, gdzie], [2, 0]])], {type: 'application/zip'});
}
let pobTrwa = false;
async function pobierzDane() {
  if (pobTrwa || !ek) return; pobTrwa = true; podpisz('Zbieram Twoje dane…', 60000); const ja = ek;
  try {
    const moje = f => filtr(`${f}="${ja.id}"`).slice(7), dane = {pobrano: new Date().toISOString(), konto: await api(`${wpisy('users')}/${ja.id}`)};
    for (const [t, f] of [['czlonkostwa', 'uzytkownik'], ['obecnosc', 'uzytkownik'], ['zgody', 'uzytkownik'], ['zgloszenia', 'autor'], ['trasy', 'autor'], ['auta', 'wlasciciel'], ['kopie', 'uzytkownik'], ['uwagi', 'autor'], ['zgloszenia_tresci', 'zglaszajacy'], ['wiadomosci', 'autor'], ['kciuki', 'kto'], ['przeczytane', 'kto'], ['przypiete', 'kto'], ['zaproszenia_osob', 'kto'], ['zaproszenia_osob', 'kogo']]) dane[dane[t] ? t + '_do_mnie' : t] = await wszystkie(t, decodeURIComponent(moje(f)), '', 50);
    const enc = new TextEncoder(), pliki = [], {token} = await api('files/token', 'POST'); let brak = 0;
    for (const [t, l] of [['zgloszenia', r => r.zdjecia || []], ['uwagi', r => r.zrzut ? [r.zrzut] : []], ['wiadomosci', r => r.zdjecie ? [r.zdjecie] : []]]) for (const r of dane[t]) for (const n of l(r)) {
      try { const o = await fetch(`${BAZA}/api/files/${t}/${r.id}/${encodeURIComponent(n)}?token=${token}`, {cache: 'no-store'}); if (!o.ok) throw 0; pliki.push([`zdjecia/${r.id}/${n}`, new Uint8Array(await o.arrayBuffer())]); } catch { brak++; }
    }
    pliki.unshift(['CZYTAJ.txt', enc.encode(`Twoje dane z Gruntówek, pobrane ${new Date().toLocaleString('pl-PL')}.\n\ndane.json: wszystko, co baza trzyma o Twoim koncie. Otworzysz go w każdym edytorze tekstu.\nzdjecia: zdjęcia ze zgłoszeń i z czatu oraz zrzuty ekranu z uwag, w folderach z numerem wpisu.\n${brak ? `\nNie udało się pobrać zdjęć: ${brak}. Spróbuj jeszcze raz przy lepszym zasięgu.\n` : ''}\nPytania: gruntowki.app@gmail.com\n`)], ['dane.json', enc.encode(JSON.stringify(dane, null, 1))]);
    const a = document.createElement('a'), u = URL.createObjectURL(zip(pliki)); a.href = u; a.download = 'gruntowki-moje-dane.zip'; a.click(); setTimeout(() => URL.revokeObjectURL(u), 60000); podpisz(brak ? `Zapisane, ale bez zdjęć: ${brak}` : 'Zapisane w pobranych plikach', 4000);
  } catch (e) { dz('moje dane: ' + (e.kod || e.name)); podpisz('Nie udało się. Spróbuj, gdy będzie zasięg', 4000); } finally { pobTrwa = false; }
}
