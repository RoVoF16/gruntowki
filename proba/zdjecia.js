'use strict';
// Zdjęcia do zgłoszeń. Leżą w bazie w telefonie (IndexedDB), zmniejszone; w linku ich nie ma, a po zalogowaniu wysyła je chmura.js.
// klucz: id zgłoszenia, wartość: lista zdjęć; w samym zgłoszeniu jest tylko ich liczba (zdj)
const ILE_ZDJEC = 4, BOK = 1600;
let bazaZdj = null;
const zBazy = (tryb, f) => (bazaZdj ||= new Promise((ok, zle) => {
  const o = indexedDB.open('gruntowkiproba', 1); o.onupgradeneeded = () => o.result.createObjectStore('zdjecia'); o.onsuccess = () => ok(o.result); o.onerror = () => { bazaZdj = null; zle(o.error); };
})).then(b => new Promise((ok, zle) => { const t = b.transaction('zdjecia', tryb), w = f(t.objectStore('zdjecia')); t.oncomplete = () => ok(w.result); t.onerror = t.onabort = () => zle(t.error); }));
const wezZdjecia = id => zBazy('readonly', s => s.get(id)).then(l => l || []);
const usunZdjecia = id => zBazy('readwrite', s => s.delete(id)).catch(() => {});
async function zapiszZdjecia(z, l) { if (l.length) await zBazy('readwrite', s => s.put(l, z.id)); else await usunZdjecia(z.id); z.zdj = l.length; z.zdjW = (z.zdjW || 0) + 1; zapiszZgl(); }

// zdjęcie z aparatu ma kilka megabajtów, więc zmniejszam; przy okazji znika z niego zapisane położenie
async function zmniejsz(plik) {
  const u = URL.createObjectURL(plik), o = new Image();
  try {
    o.src = u; await o.decode();
    const k = Math.min(1, BOK / Math.max(o.naturalWidth, o.naturalHeight)), c = document.createElement('canvas'); c.width = Math.round(o.naturalWidth * k); c.height = Math.round(o.naturalHeight * k);
    c.getContext('2d').drawImage(o, 0, 0, c.width, c.height);
    const b = await new Promise(r => c.toBlob(r, 'image/jpeg', .8)); if (!b) throw 0; return b;
  } finally { URL.revokeObjectURL(u); }
}
let doZdjecia = null;
// samo „wybierz obraz” na części telefonów nie pokazuje aparatu, dlatego aparat i galeria są osobno
function zrobZdjecie(z, aparat) { doZdjecia = z.id; const p = $('zdjeciePlik'); p.value = ''; p.multiple = !aparat; if (aparat) p.setAttribute('capture', 'environment'); else p.removeAttribute('capture'); p.click(); }
$('zdjeciePlik').onchange = async e => {
  const pliki = [...e.target.files], z = zgloszenia.find(x => x.id === doZdjecia); if (!pliki.length || !z) return;
  podpisz('Zapisuję zdjęcie…');
  try {
    const l = await wezZdjecia(z.id), wolne = ILE_ZDJEC - l.length;
    for (const p of pliki.slice(0, wolne)) l.push(await zmniejsz(p));
    await zapiszZdjecia(z, l); navigator.storage?.persist?.().catch?.(() => {});
    podpisz(pliki.length > wolne ? `Najwyżej ${ILE_ZDJEC} zdjęcia do jednego zgłoszenia` : 'Zdjęcie dodane');
  } catch { podpisz('Nie udało się zapisać zdjęcia'); }
};
// miniatury w otwartym zgłoszeniu na liście
async function pokazZdjecia(z, pole) {
  if (!z.zdj) return;
  try {
    (await wezZdjecia(z.id)).forEach((b, i) => {
      const g = document.createElement('button'), o = new Image(); g.type = 'button'; g.setAttribute('aria-label', 'Zdjęcie ' + (i + 1)); o.alt = ''; o.src = URL.createObjectURL(b); o.onload = () => URL.revokeObjectURL(o.src);
      g.append(o); g.onclick = () => duzeZdjecie(z, i, b); pole.append(g);
    });
  } catch {}
}
function duzeZdjecie(z, i, b) {
  const o = $('zdjecieDuze'), plik = new File([b], 'zgloszenie.jpg', {type: 'image/jpeg'}); o.alt = nazwaZ(z); o.src = URL.createObjectURL(b);
  $('zdjecieOkno').onclose = () => { URL.revokeObjectURL(o.src); o.removeAttribute('src'); };
  $('zdjecieWyslij').hidden = !navigator.canShare?.({files: [plik]});
  $('zdjecieWyslij').onclick = () => navigator.share({files: [plik], text: nazwaZ(z)}).catch(() => {});
  $('zdjecieUsun').hidden = !!z.cudze || !z.zdj;
  $('zdjecieUsun').onclick = async () => { if (!confirm('Usunąć to zdjęcie?')) return; $('zdjecieOkno').close(); const l = await wezZdjecia(z.id); l.splice(i, 1); await zapiszZdjecia(z, l); };
  $('zdjecieZglos').hidden = !mogeZglosic(z); $('zdjecieZglos').onclick = () => { $('zdjecieOkno').close(); zglosTresc('zdjecie', z.sid, `zdjęcie ${i + 1}, ${nazwaZ(z)}`); };
  $('zdjecieOkno').showModal();
}
