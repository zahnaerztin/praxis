# Praxisatlas Berlin

Unter Windows öffnet ein Doppelklick auf `Praxisatlas starten.cmd` im Projektordner die Webseite. Das Startfenster betreibt den lokalen Dienst. Solange es geöffnet ist, bleibt die Webseite erreichbar.

Der Start verwendet Node.js 24 oder neuer. In einem Terminal lässt sich die Webseite mit `node atlas/server.mjs` starten. Das Terminal zeigt die Browseradresse an. Mit `PRAXIS_ATLAS_PORT` kann bei Bedarf ein bestimmter lokaler Port gewählt werden.

Beim ersten Start importiert der Atlas die Berliner Gesamtrecherche aus dem Projektordner. Er verwendet bevorzugt die versionierte `Gesamtrecherche_Berlin_*.csv.gz`. Der Dienst erstellt den Suchindex in `atlas/runtime/research.sqlite` und baut ihn bei einer Datenänderung neu auf. Karte und Archiv funktionieren lokal auch offline.

## Kartenansicht

- **Praxen** zeigt ausschließlich Einträge mit `Hauptlisten_Eintrag = 1`.
- **Prüffälle** zeigt ausschließlich Einträge mit `Prueffall_Eintrag = 1`. Ein Prüfstatus ist der jeweiligen Zeile zu entnehmen.
- **Versorgung** zeigt die 166 Auswertungen mit `Versorgung_PLZ_Eintrag = 1` am Schnittgebiet von Bezirk und PLZ. Die Farbe zeigt den Modellindex der Recherche. Auswertungen mit gleichem PLZ-Code und unterschiedlichen Bezirken bleiben getrennt.
- Der Atlas gleicht Straße, Hausnummer und PLZ mit amtlichen Adresspunkten ab. Bei mehreren eindeutigen Kandidaten aus unterschiedlichen Bezirken verwendet er bevorzugt den Recherchebezirk. Bei Hausnummernspannen prüft er die angegebenen Endpunkte und kennzeichnet das Ergebnis als Adressbereich. Ohne eindeutige Zuordnung bleibt der Eintrag in der Liste verfügbar.

Im **Datenarchiv** sind sämtliche Zeilen und Originalfelder einzeln abrufbar. Die Volltextsuche durchsucht auch Quellen- und Dokumentfelder. Quellen und Lizenzangaben stehen in der Webseite.

Die Kartenbeilagen sind in `public/geo` gespeichert. `scripts/prepare-map.mjs` erzeugt Bezirksgrenzen, Postleitzahlen, Versorgungsflächen und Adresszuordnungen aus den WFS-Rohdateien in `runtime`. Bei einer aktualisierten Recherche mit neuen Adressen oder Bezirk-PLZ-Kombinationen sind diese Beilagen ebenfalls neu zu erzeugen.

## GitHub Pages

`node atlas/scripts/build-pages.mjs` baut die veröffentlichte Fassung in `atlas/runtime/pages`. Die Kartenansicht lädt zunächst nur die Geodaten und Kartenangaben. Beim Öffnen des Datenarchivs lädt ein Browser-Worker den Katalog und bei Bedarf komprimierte Details. Eine Volltextsuche über die gesamte Recherche kann beim ersten Aufruf mehrere Sekunden dauern.

Eine neue Recherche wird als gzip-komprimierte CSV mit dem Namensmuster `Gesamtrecherche_Berlin_*.csv.gz` versioniert. Die unkomprimierte CSV bleibt im Arbeitsordner verfügbar und wird von Git ignoriert.
