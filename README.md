# Gruntówki

Nawigacja terenówką po legalnych drogach gruntowych Dolnego Śląska: https://rovof16.github.io/gruntowki/

Teraz: **ekran dzienny, układanie trasy i prowadzenie**. Mapa z cieniowaniem terenu, drogi pokolorowane według tego, czy wolno nimi jechać, prędkość, wysokość i nachylenie. Przytrzymanie palca na mapie stawia punkt trasy, a suwak ustala, ile ma być gruntówek. Ułożoną trasę można zapisać pod nazwą i pojechać nią kiedy indziej. Zapisane trasy, zgłoszenia i ustawienia nie opuszczają telefonu, dopóki sam ich nie wyślesz. Położenie zostaje w telefonie i nigdzie nie jest wysyłane.

- `app.js`: mapa, GPS, licznik
- `radary.js`: czerwony licznik, piknięcia, fotoradary; `radary.json`: radary i odcinkowe pomiary (OpenStreetMap)
- `jedz.js`: prowadzenie po trasie, okienko ze skrętem i głos
- `ustawienia.js`: okienko ustawień, dom i garaż, ukrywanie okolicy domu w linku
- `szukaj.js`: wyszukiwarka miejsc i adresów oraz kafelek „Warto zobaczyć” przy miejscowościach, działa w telefonie (`d2/miejsca.json`, `d2/adresy.json`, `d2/a_X_Y.json`)
- `auto.js`: moje auta: opony, szerokość, wysokość i prześwit; trasa omija drogi za niskie i za wąskie (`d2/wymiary.json`) oraz zgłoszenia wyższe niż prześwit
- `trasy.js`: trasy zapisane pod nazwą i ostatnia zakończona, tylko w telefonie
- `testy.js`: powitanie i uwagi od testujących
- `sw.js`: działanie bez zasięgu; zapisuje też podkład mapy i rzeźbę, także zawczasu wzdłuż trasy
- `zdjecia.js`: zdjęcia do zgłoszeń, tylko w telefonie (IndexedDB)
- `zgloszenia.js`: zgłaszanie przeszkód, ostrzeżenia w czasie jazdy, warstwy mapy (zdjęcia lotnicze: Geoportal, GUGiK)
- `plan.js`: układanie trasy na ekranie, `trasa.js`: liczenie trasy w telefonie, `d2/siec.bin`: sieć dróg
- `d2/`: dane całego Dolnego Śląska z 28.12.2026. `wolno.json`: gminne drogi gruntowe; `X_Y.json`: kafelki 0,2° × 0,125° z drogami `niepewna` i `zakaz` (`g` ziemia, `z` żwir) oraz ograniczeniami prędkości na asfaltach (`p`); `spis.json`: lista kafelków. `dzialki.json`: ogródki działkowe, na nich nie pokazuję dróg gruntowych. Dane pochodne OpenStreetMap na licencji ODbL
- Drogi: BDOT10k (GUGiK) i OpenStreetMap (ODbL). Podkład: OpenFreeMap, © OpenMapTiles. Rzeźba: Tilezen Terrain Tiles (EU-DEM, SRTM)

Zielona linia na mapie nie gwarantuje, że wolno wjechać. W terenie decydują znaki.
