# Gruntówki

Nawigacja terenówką po legalnych drogach gruntowych Dolnego Śląska, Opolskiego, Lubuskiego, Wielkopolski, Śląskiego, Łódzkiego i Małopolski: https://rovof16.github.io/gruntowki/

Teraz: **ekran dzienny, układanie trasy i prowadzenie**. Mapa z cieniowaniem terenu, drogi pokolorowane według tego, czy wolno nimi jechać, prędkość, wysokość i nachylenie. Przytrzymanie palca na mapie stawia punkt trasy, a suwak ustala, ile ma być gruntówek. Ułożoną trasę można zapisać pod nazwą i pojechać nią kiedy indziej. Zapisane trasy, zgłoszenia i ustawienia nie opuszczają telefonu, dopóki sam ich nie wyślesz. Dokładne położenie zostaje w telefonie. Do serwisu pogodowego Open-Meteo idą tylko miejsca zaokrąglone do kilku kilometrów: Twoja okolica oraz zgłoszone błoto, kałuże i śnieg.

- `start.js`: ekran startowy, przerwana trasa i hasła; `tla/`: obrazki (własne, wyrenderowane do tej apki)
- `pogoda.js`: pogoda w okolicy ([Open-Meteo](https://open-meteo.com/), CC BY 4.0), wschód i zachód słońca, jasna i ciemna mapa
- `mapy.js`: całe województwa zapisane w telefonie na jazdę bez zasięgu, wybierane na mapce
- `app.js`: mapa, GPS, licznik
- `radary.js`: czerwony licznik, piknięcia, fotoradary, ocena prędkości po minięciu (tolerancja w `TOLERANCJA`); `radary.json`: radary i odcinkowe pomiary (OpenStreetMap)
- `zakazy.json`: zakazy i nakazy skrętu, zakazy zawracania, mosty i tunele (OpenStreetMap, `narzedzia/zakazy.py`); wczytuje je `trasa.js` i omija przy każdej trasie. Podwójnej ciągłej i części znaków w tych danych nie ma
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
- `silnik/`: MapLibre GL JS 4.7.1 (BSD), `czcionki/`: Barlow i Barlow Condensed (OFL); własne kopie, żeby telefon nie pobierał ich z unpkg i Google
- `prywatnosc.html`, `zrodla.html`: informacja o danych oraz źródła i licencje, w obu wersjach; w próbnej też `regulamin.html`
- `proba/czat.js`: czat własnych grup: dymki, zdjęcia, miejsca, trasy, kciuki, przypięta wiadomość, „Przeczytali”, okienko w czasie jazdy; `proba/grupy.js`: grupy, zaproszenia po ksywce i linkiem, moje konto
- `proba/jeep.js`: ekran ESP32 w Jeepie właściciela przez Bluetooth: wysyła skręty, odbiera cel; przycisk widać tylko na jego koncie
- `proba/zasady.js`: przyjęcie Regulaminu, anonimowe zgłoszenia w Społeczności, zgłaszanie cudzych treści, „Pobierz moje dane”. Po ważnej zmianie Regulaminu podnieś w nim `REGULAMIN`, a gdy zmienia się sama Prywatność, `PRYWATNOSC`
- `sw.js`: działanie bez zasięgu; zapisuje też podkład mapy i rzeźbę, także zawczasu wzdłuż trasy
- `zdjecia.js`: zdjęcia do zgłoszeń, tylko w telefonie (IndexedDB)
- `zgloszenia.js`: zgłaszanie przeszkód, ostrzeżenia w czasie jazdy, warstwy mapy (zdjęcia lotnicze: Geoportal, GUGiK)
- `schnie.js`: kiedy z mapy znika błoto, kałuża i śnieg, liczone raz dziennie z pogody w miejscu zgłoszenia (Open-Meteo)
- `plan.js`: układanie trasy na ekranie, `trasa.js`: liczenie trasy w telefonie; wczytuje sieci tylko tych województw, przez które może iść trasa
- `d3/`: dane z 28.12.2026, osobno dla województw `ds`, `op`, `lb`, `wk`, oraz z 29–31.12.2026 dla `sl`, `ld`, `mp`; `spis7.json`: ich kafelki (`spis.json` to spis czterech pierwszych, dla wersji do 28.1); `lb` ma od 31.12.2026 przebudowane drogi, z numerami węzłów sąsiadów u siebie. Pliki w `d3/` telefony trzymają na stałe, więc nie wolno ich po prostu podmieniać: można dokładać nowe, a po zmianie istniejących trzeba podnieść numer w `WYDANIE` (app.js i trasa.js), który trafia do adresu. `wolno.json`: gminne i powiatowe drogi gruntowe; `X_Y.json`: kafelki 0,2° × 0,125° z drogami `niepewna` i `zakaz` (`g` ziemia, `z` żwir) oraz ograniczeniami prędkości na asfaltach (`p`); `siec.bin`: sieć do liczenia tras, `granica.json`: węzły, w których sieci sąsiadów się łączą (województwo dołożone później ma numery obu stron: `tu` i `tam`); `dzialki.json`: ogródki działkowe, na nich nie pokazuję dróg gruntowych. Dane pochodne OpenStreetMap na licencji ODbL.
- `narzedzia/`: skrypty, które budują `d3/` z wyciągów OpenStreetMap i BDOT10k (`wyciag.py` i `bdot.py` przygotowują pliki; paczki powiatów BDOT10k są pod adresem `https://opendata.geoportal.gov.pl/bdot10k/schemat2021/24/2401_GML.zip`, który odpowiada tylko z polskich sieci domowych; dalej `buduj-woj.py`, `buduj-miejsca.py`, `nazwy.py`, `lasy.py`), oraz `radary.json` (`radary.py`). Nowe województwo dokładają `buduj-woj.py doklej` i `scal.py`
- `d2/`: dane do wersji 23, do usunięcia w następnej wersji
- Drogi: BDOT10k (GUGiK) i OpenStreetMap (ODbL). Podkład: OpenFreeMap, © OpenMapTiles. Rzeźba: Tilezen Terrain Tiles (EU-DEM, SRTM)

Zielona linia na mapie nie gwarantuje, że wolno wjechać. W terenie decydują znaki.
