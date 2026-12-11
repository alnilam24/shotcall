# ShotCall

Party-Trinkspiel für alle Handys im Raum: abstimmen, schätzen, sortieren – wer verliert, trinkt.
Neu geschrieben nach dem Konzept der Flutter/Firebase-Version, aber ohne Server und ohne Konto.

**Spielen:** https://alnilam24.github.io/shotcall/

## So läuft eine Party

1. Ein Handy tippt **Party erstellen** und wird Host. Es hält das ganze Spiel, also an lassen
   (am besten am Ladekabel). Die Seite hält den Bildschirm von selbst wach, wo der Browser das kann.
2. Die anderen scannen den QR-Code oder geben den 6-stelligen Code ein.
3. Der Host stellt Rundenzahl, Zeit und Fragetypen ein und startet.

Rundentypen:

| Typ | Wer trinkt | Wer bekommt einen Punkt ⭐ |
|---|---|---|
| Wer würde eher …? | die meisten Stimmen (bei Gleichstand aller: niemand) | – |
| Schätzfrage | am weitesten daneben **und** wer nicht geschätzt hat | am nächsten dran |
| Sortieren | alle ohne exakt richtige Reihenfolge | exakt richtig |
| Ereignis | der ausgeloste Spieler, wenn das Ereignis eine Strafe ist | – |

Am Ende gibt es zwei Ranglisten: Trinkkönig*in (🍺) und Schlaumeier*in (⭐).

## Eigene Fragen

Der Host legt unter **Fragen** eigene Fragen an und kann sie löschen; Mitspieler können in der
Lobby Fragen einreichen. Eigene Fragen bleiben auf dem Host-Handy gespeichert, auch für die
nächste Party. Rund 130 Fragen sind mitgeliefert (`js/fragen.js`), abschaltbar.

## Modus „Jeder schreibt eigene Fragen“

In der Lobby den Haken **Jeder schreibt vorher eigene Fragen** setzen und die Anzahl wählen
(Standard 10). Dann schreibt jeder auf seinem Handy seine Fragen:

- Die Fragen dürfen **nicht gezielt auf eine Person** zugeschnitten sein. Namen von Leuten aus
  der Runde lehnt die App ab.
- Am Ende sieht jeder eine Übersicht seiner Fragen, kann noch löschen und **eine Frage als
  Pflichtfrage 📌** markieren. Pflichtfragen kommen garantiert dran (reichen die Runden nicht,
  erhöht die App die Rundenzahl).
- Wer eine Schätz- oder Sortierfrage geschrieben hat, setzt in dieser Runde aus (ab 3 Spielern).
- Der Host sieht, wer fertig ist, und startet dann. Mitgelieferte Fragen lassen sich dazumischen
  oder abschalten.

## Was passiert, wenn …

- **ein Spieler das Handy sperrt oder neu lädt:** Er verbindet sich von selbst wieder und behält
  seinen Stand. Solange er weg ist, wartet die Runde nicht auf ihn und er trinkt nicht für
  ausgelassene Antworten.
- **jemand geht:** Der Host entfernt ihn mit ×.
- **der Host neu lädt:** Die Party läuft mit allen Ständen weiter, die Spieler kommen von selbst zurück.
  Ist das Host-Handy ganz aus, steht das Spiel, bis es wieder da ist.

## Technik

- Reines HTML/CSS/JavaScript ohne Build-Schritt, gehostet auf GitHub Pages.
- Verbindungen per WebRTC über [PeerJS](https://peerjs.com). Der öffentliche PeerJS-Server
  vermittelt nur den Verbindungsaufbau; die Spieldaten laufen direkt zwischen den Handys.
  Im selben WLAN klappt das zuverlässig, über Mobilfunk meist auch.
- Der Host ist die einzige Instanz, die Regeln auswertet. Mitspieler sehen Lösungen und fremde
  Antworten erst in der Auswertung.

| Datei | Inhalt |
|---|---|
| `js/spiel.js` | Spielregeln und Zustand, ohne Netz und DOM |
| `js/host.js` | Host-Sitzung: Nachrichten, Zeitablauf, stille Verbindungen |
| `js/netz.js` | PeerJS-Anbindung für Host und Spieler |
| `js/app.js` | Oberfläche |
| `js/fragen.js` | mitgelieferte Fragen |

## Entwickeln

```sh
npm test                       # Regeltests (node --test)
python -m http.server 8765     # dann http://127.0.0.1:8765/
```

Mehrere Spieler in einem Browser: `?profil=a`, `?profil=b` usw. an die Adresse hängen; jedes
Profil hat eigenen Speicher.

Jeder Push auf `main` lässt die Tests laufen und veröffentlicht danach die Seite.

Bitte verantwortungsvoll trinken.
