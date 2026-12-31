# Gruntówki

Nawigacja terenówką po legalnych drogach gruntowych Dolnego Śląska, Opolskiego, Lubuskiego i Wielkopolski: https://rovof16.github.io/gruntowki/

Teraz: **ekran dzienny, układanie trasy i prowadzenie**. Mapa z cieniowaniem terenu, drogi pokolorowane według tego, czy wolno nimi jechać, prędkość, wysokość i nachylenie. Przytrzymanie palca na mapie stawia punkt trasy, a suwak ustala, ile ma być gruntówek. Ułożoną trasę można zapisać pod nazwą i pojechać nią kiedy indziej. Zapisane trasy, zgłoszenia i ustawienia nie opuszczają telefonu, dopóki sam ich nie wyślesz. Dokładne położenie zostaje w telefonie. Do serwisu pogodowego Open-Meteo idzie tylko miejsce zaokrąglone do kilku kilometrów.

- `start.js`: ekran startowy, przerwana trasa i hasła; `tla/`: obrazki (własne, wyrenderowane do tej apki)
- `pogoda.js`: pogoda w okolicy ([Open-Meteo](https://open-meteo.com/), CC BY 4.0), wschód i zachód słońca, jasna i ciemna mapa
- `mapy.js`: całe województwa zapisane w telefonie na jazdę bez zasięgu, wybierane na mapce
- `app.js`: mapa, GPS, licznik
- `radary.js`: czerwony licznik, piknięcia, fotoradary, ocena prędkości po minięciu (tolerancja w `TOLERANCJA`); `radary.json`: radary i odcinkowe pomiary (OpenStreetMap)
- `jedz.js`: prowadzenie po trasie, okienko ze skrętem i głos
- `ustawienia.js`: okienko ustawień, dom i garaż, ukrywanie okolicy domu w linku
- `szukaj.js`: wyszukiwarka miejsc i adresów oraz kafelek „Warto zobaczyć” przy miejscowościach, działa w telefonie (`miejsca.json`, `nazwy.json`, `adresy.json` i `a_X_Y.json` każdego województwa)
- `auto.js`: mój garaż: opony, wymiary, prześwit, spalanie i koszt paliwa; `auta.json`: wymiary aut (Transport Canada i NHTSA vPIC, niemiecka Wikipedia CC BY-SA 4.0); trasa omija drogi za niskie i za wąskie (`wymiary.json`) oraz zgłoszenia wyższe niż prześwit
- `trasy.js`: zapisane trasy i osobna historia przejazdów, tylko w telefonie; wycieczki (od 30% gruntówek, pętle, trasy z co najmniej 3 punktami) zapisują się same
- `zapis.js`: zapis przejechanej drogi, podsumowanie po jeździe, ślad w historii, pozycja SMS-em
- `teren.js`: ostrzeżenia o stromiźnie, pytanie „Jadę” czy „Omiń” przed niepewną drogą, rezerwaty i tereny wojskowe (`obszary.json`, OpenStreetMap, robi go `narzedzia/obszary.py`), przechył auta
- `okolica.js`: miejsca w okolicy przy układaniu trasy (rodzaj, promień, znaczki na mapie)
- `punkty.json`: miejsca na ognisko (OpenStreetMap) i kamery na światłach dla `radary.js` (OpenStreetMap i listy CANARD), robi go `narzedzia/punkty.py`
- `testy.js`: powitanie i uwagi od testujących
- `sw.js`: działanie bez zasięgu; zapisuje też podkład mapy i rzeźbę, także zawczasu wzdłuż trasy
- `zdjecia.js`: zdjęcia do zgłoszeń, tylko w telefonie (IndexedDB)
- `zgloszenia.js`: zgłaszanie przeszkód, ostrzeżenia w czasie jazdy, warstwy mapy (zdjęcia lotnicze: Geoportal, GUGiK)
- `plan.js`: układanie trasy na ekranie, `trasa.js`: liczenie trasy w telefonie; wczytuje sieci tylko tych województw, przez które może iść trasa
- `d3/`: dane z 28.12.2026, osobno dla województw `ds`, `op`, `lb`, `wk`; `spis.json`: ich kafelki. `wolno.json`: gminne i powiatowe drogi gruntowe; `X_Y.json`: kafelki 0,2° × 0,125° z drogami `niepewna` i `zakaz` (`g` ziemia, `z` żwir) oraz ograniczeniami prędkości na asfaltach (`p`); `siec.bin`: sieć do liczenia tras, `granica.json`: węzły, w których sieci sąsiadów się łączą; `dzialki.json`: ogródki działkowe, na nich nie pokazuję dróg gruntowych. Dane pochodne OpenStreetMap na licencji ODbL. W Lubuskiem nie ma dróg `wolno`, bo tamtejszy spis BDOT10k był niedostępny
- `narzedzia/`: skrypty, które budują `d3/` z wyciągów OpenStreetMap i BDOT10k (`buduj-woj.py`, `buduj-miejsca.py`, `nazwy.py`, `lasy.py`) oraz `radary.json` (`radary.py`)
- `d2/`: dane do wersji 23, do usunięcia w następnej wersji
- Drogi: BDOT10k (GUGiK) i OpenStreetMap (ODbL). Podkład: OpenFreeMap, © OpenMapTiles. Rzeźba: Tilezen Terrain Tiles (EU-DEM, SRTM)

Zielona linia na mapie nie gwarantuje, że wolno wjechać. W terenie decydują znaki.
