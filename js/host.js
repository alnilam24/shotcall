// Host-Sitzung: verbindet Spielregeln, Verbindungen und Speicher.
// Kennt kein PeerJS; eine Verbindung ist nur ein Objekt mit `senden(nachricht)`.

import * as spiel from './spiel.js';

// Ohne Lebenszeichen so lange gilt ein Spieler als weg (Handy gesperrt, WLAN weg).
export const STILLE_MS = 12000;
const MAX_EIGENE_FRAGEN = 300;

export class HostSitzung {
  constructor({ zustand, eigeneFragen = [], mitgeliefert = [], jetzt = () => Date.now(),
    zufall = Math.random, speichern = () => {}, beiAenderung = () => {} }) {
    this.z = zustand;
    this.eigeneFragen = eigeneFragen;
    this.mitgeliefert = mitgeliefert;
    this.jetzt = jetzt;
    this.zufall = zufall;
    this.speichern = speichern;
    this.beiAenderung = beiAenderung;
    this.verbindungen = new Map(); // Verbindung -> { spielerId, zuletzt }
    // Nach einem Neuladen ist außer dem Host noch niemand verbunden.
    for (const s of this.z.spieler) s.online = s.id === this.z.hostId;
  }

  get hostId() {
    return this.z.hostId;
  }

  fragen() {
    return [
      ...(this.z.einstellungen.mitgeliefert ? this.mitgeliefert : []),
      ...this.eigeneFragen,
      ...spiel.gesammelteFragen(this.z),
    ];
  }

  // Sammelmodus: eigene Fragen schreiben, löschen, Pflichtfrage wählen, fertig melden.
  sammeln(spielerId, art, wert) {
    if (art === 'frage') spiel.sammelFrage(this.z, spielerId, wert);
    else if (art === 'weg') spiel.sammelWeg(this.z, spielerId, wert);
    else if (art === 'pflicht') spiel.sammelPflicht(this.z, spielerId, wert);
    else if (art === 'fertig') spiel.sammelFertig(this.z, spielerId, wert);
    else throw new spiel.SpielFehler('Unbekannte Aktion.');
  }

  // --- Verbindungen -------------------------------------------------------

  verbunden(verbindung) {
    this.verbindungen.set(verbindung, { spielerId: null, zuletzt: this.jetzt() });
  }

  getrennt(verbindung) {
    const info = this.verbindungen.get(verbindung);
    this.verbindungen.delete(verbindung);
    if (!info?.spielerId) return;
    // Mit neuer Verbindung schon wieder da? Dann nicht als weg markieren.
    if (this.verbindungVon(info.spielerId)) return;
    spiel.trennen(this.z, info.spielerId);
    spiel.pruefen(this.z, this.jetzt());
    this.geaendert();
  }

  verbindungVon(spielerId) {
    for (const [v, info] of this.verbindungen) if (info.spielerId === spielerId) return v;
    return null;
  }

  nachricht(verbindung, n) {
    const info = this.verbindungen.get(verbindung);
    if (!info || !n || typeof n !== 'object') return;
    info.zuletzt = this.jetzt();
    try {
      if (n.t === 'ping') return;
      if (n.t === 'hallo') return this.hallo(verbindung, info, n);
      if (!info.spielerId) throw new spiel.SpielFehler('Bitte zuerst beitreten.');
      if (n.t === 'antwort') {
        if (n.runde !== this.z.runde?.nr) throw new spiel.SpielFehler('Diese Runde ist schon vorbei.');
        spiel.antworten(this.z, info.spielerId, n.wert, this.jetzt());
        return this.geaendert();
      }
      if (n.t === 'sammeln') {
        this.sammeln(info.spielerId, n.art, n.wert);
        if (n.art === 'frage') verbindung.senden({ t: 'gespeichert' });
        return this.geaendert();
      }
      if (n.t === 'frage') {
        const name = spiel.spieler(this.z, info.spielerId)?.name;
        this.frageHinzufuegen(n.frage, name);
        verbindung.senden({ t: 'info', text: 'Danke! Deine Frage ist im Stapel.' });
        return;
      }
    } catch (fehler) {
      verbindung.senden({ t: 'fehler', text: fehlerText(fehler) });
    }
  }

  hallo(verbindung, info, n) {
    const id = typeof n.id === 'string' ? n.id.slice(0, 64) : '';
    if (!id || id === this.z.hostId) throw new spiel.SpielFehler('Ungültige Spieler-Kennung.');
    // Dasselbe Handy mit neuer Verbindung: alte schließen.
    const alt = this.verbindungVon(id);
    if (alt && alt !== verbindung) {
      this.verbindungen.delete(alt);
      alt.schliessen?.();
    }
    spiel.beitreten(this.z, id, n.name);
    info.spielerId = id;
    this.geaendert();
  }

  // Regelmäßig aufrufen (alle ~500 ms): Zeitablauf und stille Verbindungen.
  takt() {
    const jetzt = this.jetzt();
    let geaendert = false;
    for (const [v, info] of this.verbindungen) {
      if (jetzt - info.zuletzt > STILLE_MS) {
        this.verbindungen.delete(v);
        v.schliessen?.();
        if (info.spielerId && !this.verbindungVon(info.spielerId)) {
          spiel.trennen(this.z, info.spielerId);
          geaendert = true;
        }
      }
    }
    if (spiel.pruefen(this.z, jetzt)) geaendert = true;
    if (geaendert) this.geaendert();
  }

  geaendert() {
    const jetzt = this.jetzt();
    for (const [v, info] of this.verbindungen) {
      if (info.spielerId) v.senden({ t: 'zustand', du: info.spielerId, z: spiel.sichtFuer(this.z, info.spielerId, jetzt) });
    }
    this.speichern(this.z, this.eigeneFragen);
    this.beiAenderung(spiel.sichtFuer(this.z, this.z.hostId, jetzt));
  }

  // --- Aktionen des Hosts -------------------------------------------------

  aktion(name, ...args) {
    const jetzt = this.jetzt();
    switch (name) {
      case 'starten': spiel.starten(this.z, this.fragen(), jetzt, this.zufall); break;
      case 'weiter': spiel.naechsteRunde(this.z, this.fragen(), jetzt, this.zufall); break;
      case 'auswerten': if (this.z.phase === 'frage') spiel.auswerten(this.z); break;
      case 'beenden': spiel.beenden(this.z); break;
      case 'sammelnStarten': spiel.sammelnStarten(this.z); break;
      case 'sammeln': this.sammeln(this.z.hostId, args[0], args[1]); break;
      case 'lobby': spiel.zurLobby(this.z); break;
      case 'einstellen': spiel.einstellen(this.z, args[0]); break;
      case 'antworten': spiel.antworten(this.z, this.z.hostId, args[0], jetzt); break;
      case 'umbenennen': spiel.beitreten(this.z, this.z.hostId, args[0]); break;
      case 'entfernen': {
        spiel.entfernen(this.z, args[0]);
        const v = this.verbindungVon(args[0]);
        if (v) {
          v.senden({ t: 'raus' });
          this.verbindungen.delete(v);
          setTimeout(() => v.schliessen?.(), 300);
        }
        spiel.pruefen(this.z, jetzt);
        break;
      }
      default: throw new Error(`Unbekannte Aktion ${name}`);
    }
    this.geaendert();
  }

  frageHinzufuegen(roh, von) {
    const frage = spiel.pruefeFrage(roh);
    if (this.eigeneFragen.length >= MAX_EIGENE_FRAGEN) {
      throw new spiel.SpielFehler('Der Fragenstapel ist voll.');
    }
    if (this.eigeneFragen.some((f) => f.typ === frage.typ && f.text.toLowerCase() === frage.text.toLowerCase())) {
      throw new spiel.SpielFehler('Diese Frage gibt es schon.');
    }
    frage.id = `e-${this.jetzt().toString(36)}-${Math.floor(this.zufall() * 1e6).toString(36)}`;
    if (von) frage.von = spiel.saubererName(von);
    this.eigeneFragen.push(frage);
    this.geaendert();
    return frage;
  }

  frageLoeschen(id) {
    this.eigeneFragen = this.eigeneFragen.filter((f) => f.id !== id);
    this.geaendert();
  }
}

export function fehlerText(fehler) {
  return fehler instanceof spiel.SpielFehler ? fehler.message : `Fehler: ${fehler?.message ?? fehler}`;
}
