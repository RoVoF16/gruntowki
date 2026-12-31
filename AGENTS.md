# Gruntówki: instrukcja dla AI

Strona z nawigacją terenówką po legalnych gruntówkach. Bez budowania i bez zależności do instalowania: to, co jest na `main`, od razu działa na GitHub Pages.

## Co gdzie leży

| Miejsce | Co to jest |
|---|---|
| główny folder | wersja oficjalna, używana w czasie jazdy |
| `proba/` | wersja próbna z kontami i grupami, osobne pliki, te same dane z `d3/` |
| `d3/` | drogi, miejsca i adresy województw |
| `narzedzia/` | skrypty w Pythonie, które budują dane |
| `README.md` | opis każdego pliku i źródła danych |

`d2/` to dane do wersji 23, dzisiejszy kod ich nie używa.

## Zanim coś zmienisz

1. Pokaż właścicielowi listę zmian: co, w którym miejscu, jak wpłynie na działanie. Kod dopiero po jego „Akceptuję”.
2. Nowe rzeczy najpierw do `proba/`. O wydaniu na `main` decyduje właściciel.
3. Poprawka wspólna dla obu wersji musi trafić do obu folderów. Pliki o tej samej nazwie zwykle się różnią, więc nie kopiuj ich w całości.

## Czego nie wolno

- **Nie podmieniaj plików w `d3/`.** Telefony trzymają je na stałe. Nowe można dokładać. Po zmianie istniejących podnieś numer w `WYDANIE` w `app.js` i `trasa.js`, w obu wersjach, i sprawdź, czy `adresD` w `app.js` obejmuje te pliki.
- Po zmianie `siec.bin` zrób od nowa `wymiary.json`, bo wskazuje numery odcinków.
- Nie powtarzaj nazw na najwyższym poziomie. Skrypty dzielą jedną przestrzeń nazw, a ich kolejność jest w `index.html`.
- Nie zmieniaj kluczy `gruntowki-…` i `gruntowkiproba-…` w pamięci telefonu bez przeniesienia danych. Są tam trasy i zgłoszenia ludzi.
- Nie wpisuj do repo haseł, kluczy ani danych użytkowników. Jest publiczne.

## Numer wersji

Przy każdej zmianie kodu podnieś ten sam numer, osobno dla każdej wersji:

- `WERSJA` w `app.js`
- `W` w `sw.js`
- wszystkie `?v=` w `index.html` i jedno w `plan.js`

Nowy plik dopisz też do `index.html`, do `PLIKI` w `sw.js` i do `README.md`.

## Po wydaniu

Porównaj pliki na stronie z repo i tego samego dnia zaktualizuj notatki właściciela. Są w jego prywatnym repo `gruntowki-notatki`, razem z decyzjami i listą zmian. Bez dostępu do nich zapytaj właściciela.
