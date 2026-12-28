# Gruntówki

Nawigacja terenówką po legalnych drogach gruntowych Dolnego Śląska: https://rovof16.github.io/gruntowki/

Teraz: **ekran dzienny, układanie trasy i prowadzenie**. Mapa z cieniowaniem terenu, drogi pokolorowane według tego, czy wolno nimi jechać, prędkość, wysokość i nachylenie. Przytrzymanie palca na mapie stawia punkt trasy, a suwak ustala, ile ma być gruntówek. Położenie zostaje w telefonie i nigdzie nie jest wysyłane.

- `app.js`: mapa, GPS, licznik
- `radary.js`: czerwony licznik, piknięcia, fotoradary; `radary.json`: radary i odcinkowe pomiary (OpenStreetMap)
- `jedz.js`: prowadzenie po trasie, okienko ze skrętem i głos
- `ustawienia.js`: okienko ustawień, dom i garaż, ukrywanie okolicy domu w linku
- `plan.js`: układanie trasy na ekranie, `trasa.js`: liczenie trasy w telefonie, `siec.bin`: sieć dróg
- `drogi-klasy.json`: drogi gruntowe okolic Ślęży i Wrocławia, podzielone na `wolno`, `niepewna`, `zakaz` oraz `g` (ziemia) i `z` (żwir)
- `predkosc.json`: ograniczenia prędkości na asfaltach (OpenStreetMap)
- Drogi: BDOT10k (GUGiK) i OpenStreetMap (ODbL). Podkład: OpenFreeMap, © OpenMapTiles. Rzeźba: Tilezen Terrain Tiles (EU-DEM, SRTM)

Zielona linia na mapie nie gwarantuje, że wolno wjechać. W terenie decydują znaki.
