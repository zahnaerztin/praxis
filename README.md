# Praxisatlas Berlin

[Praxisatlas auf GitHub Pages öffnen](https://zahnaerztin.github.io/praxis/)

Interaktive Karte zu Zahnarztpraxen, Prüffällen und Versorgungsdaten aus acht Berliner Bezirken. Das Datenarchiv enthält die vollständige Recherche. Quellen und Methodik stehen in der Webseite.

## Betrieb

- Jeder Push auf `main` baut und veröffentlicht den Atlas über GitHub Actions. Unter **Settings → Pages → Source** verwendet das Repository **GitHub Actions**.
- Die komprimierte Recherche `Gesamtrecherche_Berlin_*.csv.gz` ist Teil des Repositorys. Der Build erstellt daraus Karten- und Archivdaten. Die Daten lassen sich ohne Anmeldung durchsuchen.
- Unter Windows startet `Praxisatlas starten.cmd` den Atlas auch lokal. Weitere Details stehen in [der Dokumentation](atlas/README.md).

## Praxiszimmer

Die selbst hostbare Testversion der Praxisverwaltung liegt im Ordner [praxisverwaltung](praxisverwaltung/README.md). Dort finden Sie den Windows-Demostart, die Anleitung zum Testbetrieb und den Stand der Abrechnung, des Patientenportals und der externen Anbindungen.
