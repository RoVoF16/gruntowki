# Gruntówki

Nawigacja terenówką po legalnych drogach gruntowych Dolnego Śląska: https://rovof16.github.io/gruntowki/

Teraz: **ekran dzienny**. Mapa z cieniowaniem terenu, drogi pokolorowane według tego, czy wolno nimi jechać, prędkość, wysokość i nachylenie. Położenie zostaje w telefonie i nigdzie nie jest wysyłane.

- `app.js`: cała logika
- `drogi-klasy.json`: drogi gruntowe okolic Ślęży i Wrocławia, podzielone na `wolno`, `niepewna`, `zakaz` oraz `g` (ziemia) i `z` (żwir)
- `predkosc.json`: ograniczenia prędkości na asfaltach (OpenStreetMap)
- Drogi: BDOT10k (GUGiK) i OpenStreetMap (ODbL). Podkład: OpenFreeMap, © OpenMapTiles. Rzeźba: Tilezen Terrain Tiles (EU-DEM, SRTM)

Zielona linia na mapie nie gwarantuje, że wolno wjechać. W terenie decydują znaki.
