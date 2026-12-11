// ShotCall: Spielzustand und Regeln. Läuft nur beim Host, ohne Netz und ohne DOM,
// damit sich alles mit `node --test` prüfen lässt.

export const TYPEN = ['vote', 'estimate', 'ordering', 'event'];

export const TYP_NAMEN = {
  vote: 'Wer würde eher …?',
  estimate: 'Schätzfrage',
  ordering: 'Sortieren',
  event: 'Ereignis',
};

// Wie oft ein Typ drankommt (relativ). Wissensrunden sind nur die Würze.
export const TYP_GEWICHT = { vote: 5, event: 2.5, estimate: 1.5, ordering: 1 };

export const MAX_SPIELER = 20;
export const NAME_MAX = 20;
// Kulanz für Antworten, die kurz nach Ablauf beim Host ankommen.
export const NACHFRIST_MS = 1500;

export class SpielFehler extends Error {}

export function neuerZustand(code, hostId, hostName) {
  return {
    code,
    hostId,
    phase: 'lobby',
    einstellungen: {
      runden: 20,
      sekunden: 25,
      typen: { vote: true, estimate: true, ordering: true, event: true },
      mitgeliefert: true,
      // Sammelmodus: Vor dem Spiel schreibt jeder selbst `anzahl` Fragen.
      sammeln: false,
      anzahl: 10,
    },
    spieler: [neuerSpieler(hostId, saubererName(hostName) || 'Host')],
    runde: null,
    rundeNr: 0,
    gespielt: [],
    hinweis: null,
    sammlung: {},
  };
}

function neuerSpieler(id, name) {
  return { id, name, online: true, punkte: 0, strafen: 0 };
}

export function saubererName(name) {
  return String(name ?? '').replace(/\s+/g, ' ').trim().slice(0, NAME_MAX);
}

export function spieler(z, id) {
  return z.spieler.find((s) => s.id === id);
}

function eindeutigerName(z, name, id) {
  const belegt = new Set(z.spieler.filter((s) => s.id !== id).map((s) => s.name.toLowerCase()));
  if (!belegt.has(name.toLowerCase())) return name;
  for (let n = 2; ; n++) {
    const kandidat = `${name.slice(0, NAME_MAX - 3)} ${n}`;
    if (!belegt.has(kandidat.toLowerCase())) return kandidat;
  }
}

export function beitreten(z, id, name) {
  const sauber = saubererName(name);
  if (!sauber) throw new SpielFehler('Bitte gib einen Namen ein.');
  const vorhanden = spieler(z, id);
  if (vorhanden) {
    vorhanden.online = true;
    vorhanden.name = eindeutigerName(z, sauber, id);
    return vorhanden;
  }
  if (z.spieler.length >= MAX_SPIELER) {
    throw new SpielFehler(`Die Party ist voll (${MAX_SPIELER} Spieler).`);
  }
  const neu = neuerSpieler(id, eindeutigerName(z, sauber, id));
  z.spieler.push(neu);
  return neu;
}

export function trennen(z, id) {
  const s = spieler(z, id);
  if (s) s.online = false;
}

export function entfernen(z, id) {
  if (id === z.hostId) throw new SpielFehler('Der Host kann sich nicht selbst entfernen.');
  z.spieler = z.spieler.filter((s) => s.id !== id);
  if (z.runde) {
    z.runde.teilnehmer = z.runde.teilnehmer.filter((t) => t !== id);
    delete z.runde.antworten[id];
  }
}

export function einstellen(z, neu) {
  if (!['lobby', 'ende', 'sammeln'].includes(z.phase)) {
    throw new SpielFehler('Einstellungen gehen nur vor dem Spiel.');
  }
  const e = z.einstellungen;
  if (neu.runden !== undefined) e.runden = begrenzt(neu.runden, 3, 200);
  if (neu.sekunden !== undefined) e.sekunden = begrenzt(neu.sekunden, 10, 120);
  if (neu.mitgeliefert !== undefined) e.mitgeliefert = Boolean(neu.mitgeliefert);
  if (neu.sammeln !== undefined) e.sammeln = Boolean(neu.sammeln);
  if (neu.anzahl !== undefined) e.anzahl = begrenzt(neu.anzahl, 3, 20);
  if (neu.typen) {
    for (const typ of TYPEN) {
      if (neu.typen[typ] !== undefined) e.typen[typ] = Boolean(neu.typen[typ]);
    }
  }
}

function begrenzt(wert, min, max) {
  const zahl = Math.round(Number(wert));
  if (!Number.isFinite(zahl)) throw new SpielFehler('Ungültige Zahl.');
  return Math.min(max, Math.max(min, zahl));
}

// --- Fragen ---------------------------------------------------------------

// Prüft eine Frage aus dem Editor oder von einem Mitspieler und gibt sie
// bereinigt zurück.
export function pruefeFrage(roh) {
  const typ = roh?.typ;
  if (!TYPEN.includes(typ)) throw new SpielFehler('Unbekannter Fragetyp.');
  const text = String(roh.text ?? '').replace(/\s+/g, ' ').trim();
  if (text.length < 3) throw new SpielFehler('Der Text ist zu kurz.');
  if (text.length > 200) throw new SpielFehler('Der Text darf höchstens 200 Zeichen haben.');
  const frage = { typ, text };
  if (typ === 'estimate') {
    const antwort = zahlAus(roh.antwort);
    if (antwort === null) throw new SpielFehler('Bitte gib die richtige Antwort als Zahl an.');
    frage.antwort = antwort;
  }
  if (typ === 'ordering') {
    const teile = (Array.isArray(roh.reihenfolge) ? roh.reihenfolge : [])
      .map((t) => String(t ?? '').replace(/\s+/g, ' ').trim())
      .filter(Boolean);
    if (teile.length < 3 || teile.length > 6) {
      throw new SpielFehler('Sortierfragen brauchen 3 bis 6 Begriffe.');
    }
    if (new Set(teile.map((t) => t.toLowerCase())).size !== teile.length) {
      throw new SpielFehler('Die Begriffe müssen verschieden sein.');
    }
    if (teile.some((t) => t.length > 40)) throw new SpielFehler('Begriffe höchstens 40 Zeichen.');
    frage.reihenfolge = teile;
  }
  if (typ === 'event') frage.strafe = roh.strafe !== false;
  return frage;
}

// Akzeptiert "1.234", "1234,5" und "1 234"; null bei allem anderen.
export function zahlAus(wert) {
  if (typeof wert === 'number') return Number.isFinite(wert) && Math.abs(wert) <= 1e12 ? wert : null;
  let text = String(wert ?? '').trim().replace(/[\s']/g, '');
  if (!text) return null;
  if (/^-?\d{1,3}(\.\d{3})+(,\d+)?$/.test(text)) text = text.replace(/\./g, '');
  text = text.replace(',', '.');
  if (!/^-?\d+(\.\d+)?$/.test(text)) return null;
  const zahl = Number(text);
  return Number.isFinite(zahl) && Math.abs(zahl) <= 1e12 ? zahl : null;
}

// --- Sammelmodus: jeder schreibt eigene Fragen ---------------------------

export function sammelnStarten(z) {
  if (z.phase !== 'lobby' && z.phase !== 'ende') throw new SpielFehler('Das geht nur in der Lobby.');
  z.sammlung = {};
  z.phase = 'sammeln';
}

function sammelEintrag(z, id) {
  if (z.phase !== 'sammeln') throw new SpielFehler('Gerade werden keine Fragen gesammelt.');
  if (!spieler(z, id)) throw new SpielFehler('Du bist nicht in dieser Party.');
  z.sammlung[id] ??= { fragen: [], pflicht: null, fertig: false, zaehler: 0 };
  return z.sammlung[id];
}

// Fragen dürfen niemanden aus der Runde gezielt treffen: Namen der Mitspieler sind tabu.
function nenntMitspieler(z, frage) {
  const texte = [frage.text, ...(frage.reihenfolge ?? [])].join(' ').toLowerCase();
  return z.spieler.find((s) => {
    const name = s.name.toLowerCase().replace(/\s+\d+$/, '');
    if (name.length < 3) return false;
    const muster = name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    return new RegExp(`(^|[^\\p{L}])${muster}($|[^\\p{L}])`, 'u').test(texte);
  });
}

export function sammelFrage(z, id, roh) {
  const eintrag = sammelEintrag(z, id);
  if (eintrag.fertig) throw new SpielFehler('Du bist schon fertig. Tippe „Doch noch ändern“.');
  if (eintrag.fragen.length >= z.einstellungen.anzahl) {
    throw new SpielFehler(`Du hast schon ${z.einstellungen.anzahl} Fragen.`);
  }
  const frage = pruefeFrage(roh);
  const getroffen = nenntMitspieler(z, frage);
  if (getroffen) {
    throw new SpielFehler(`Keine Namen aus der Runde („${getroffen.name}“) – die Frage muss für alle funktionieren.`);
  }
  if (eintrag.fragen.some((f) => f.text.toLowerCase() === frage.text.toLowerCase())) {
    throw new SpielFehler('Diese Frage hast du schon.');
  }
  eintrag.zaehler = (eintrag.zaehler ?? 0) + 1;
  frage.id = `s-${id}-${eintrag.zaehler}`;
  eintrag.fragen.push(frage);
  return frage;
}

export function sammelWeg(z, id, frageId) {
  const eintrag = sammelEintrag(z, id);
  if (eintrag.fertig) throw new SpielFehler('Du bist schon fertig. Tippe „Doch noch ändern“.');
  eintrag.fragen = eintrag.fragen.filter((f) => f.id !== frageId);
  if (eintrag.pflicht === frageId) eintrag.pflicht = null;
}

// Nochmal auf dieselbe Frage tippen nimmt die Pflicht wieder weg.
export function sammelPflicht(z, id, frageId) {
  const eintrag = sammelEintrag(z, id);
  if (eintrag.fertig) throw new SpielFehler('Du bist schon fertig. Tippe „Doch noch ändern“.');
  if (!eintrag.fragen.some((f) => f.id === frageId)) throw new SpielFehler('Diese Frage gibt es nicht.');
  eintrag.pflicht = eintrag.pflicht === frageId ? null : frageId;
}

export function sammelFertig(z, id, fertig) {
  const eintrag = sammelEintrag(z, id);
  if (fertig && eintrag.fragen.length < z.einstellungen.anzahl) {
    throw new SpielFehler(`Erst ${z.einstellungen.anzahl} Fragen schreiben.`);
  }
  eintrag.fertig = Boolean(fertig);
}

// Alle gesammelten Fragen fürs Spiel, mit Autor und Pflicht-Markierung.
export function gesammelteFragen(z) {
  return Object.entries(z.sammlung ?? {}).flatMap(([autorId, e]) =>
    e.fragen.map((f) => ({ ...f, autorId, pflicht: f.id === e.pflicht })));
}

// --- Spielablauf ----------------------------------------------------------

function online(z) {
  return z.spieler.filter((s) => s.online);
}

export function starten(z, fragen, jetzt, zufall = Math.random) {
  if (!['lobby', 'ende', 'sammeln'].includes(z.phase)) throw new SpielFehler('Das Spiel läuft schon.');
  if (online(z).length < 2) throw new SpielFehler('Es müssen mindestens zwei Spieler da sein.');
  if (!verfuegbareFragen(z, fragen).length) {
    throw new SpielFehler('Keine Fragen für die gewählten Typen vorhanden.');
  }
  for (const s of z.spieler) {
    s.punkte = 0;
    s.strafen = 0;
  }
  z.gespielt = [];
  z.rundeNr = 0;
  z.hinweis = null;
  // Jede Pflichtfrage muss drankommen können.
  const pflicht = verfuegbareFragen(z, fragen).filter((f) => f.pflicht).length;
  if (pflicht > z.einstellungen.runden) {
    z.einstellungen.runden = pflicht;
    z.hinweis = `Rundenzahl auf ${pflicht} erhöht, damit alle Pflichtfragen drankommen.`;
  }
  naechsteRunde(z, fragen, jetzt, zufall);
}

function verfuegbareFragen(z, fragen) {
  const gespielt = new Set(z.gespielt);
  return fragen.filter((f) => z.einstellungen.typen[f.typ] && !gespielt.has(f.id));
}

export function naechsteRunde(z, fragen, jetzt, zufall = Math.random) {
  if (z.phase === 'frage') throw new SpielFehler('Die Runde läuft noch.');
  if (z.rundeNr >= z.einstellungen.runden) {
    beenden(z);
    return;
  }
  const anwesend = online(z).map((s) => s.id);
  if (anwesend.length < 2) {
    throw new SpielFehler('Es müssen mindestens zwei Spieler verbunden sein.');
  }
  const pool = verfuegbareFragen(z, fragen);
  if (!pool.length) {
    z.hinweis = 'Alle Fragen wurden gespielt.';
    beenden(z);
    return;
  }
  // Pflichtfragen kommen spätestens dann, wenn sonst die Runden nicht mehr reichen.
  const pflichtOffen = pool.filter((f) => f.pflicht);
  let frage;
  if (pflichtOffen.length && pflichtOffen.length >= z.einstellungen.runden - z.rundeNr) {
    frage = pflichtOffen[Math.floor(zufall() * pflichtOffen.length)];
  } else {
    // Erst den Typ nach Gewicht würfeln, dann die Frage: so bleibt die Mischung
    // gleich, egal wie viele Fragen es von einem Typ gibt.
    const typen = [...new Set(pool.map((f) => f.typ))];
    const summe = typen.reduce((s, t) => s + TYP_GEWICHT[t], 0);
    let wurf = zufall() * summe;
    const zufallsTyp = typen.find((t) => (wurf -= TYP_GEWICHT[t]) < 0) ?? typen.at(-1);
    const auswahl = pool.filter((f) => f.typ === zufallsTyp);
    frage = auswahl[Math.floor(zufall() * auswahl.length)];
  }
  const typ = frage.typ;

  z.gespielt.push(frage.id);
  z.rundeNr += 1;
  const sekunden = z.einstellungen.sekunden + (typ === 'ordering' ? 10 : 0);
  z.runde = {
    nr: z.rundeNr,
    frageId: frage.id,
    typ,
    text: frage.text,
    teilnehmer: anwesend,
    antworten: {},
    endetUm: jetzt + sekunden * 1000,
    dauerMs: sekunden * 1000,
    ergebnis: null,
    pflicht: Boolean(frage.pflicht),
  };
  // Wer eine Schätz- oder Sortierfrage geschrieben hat, kennt die Lösung und setzt aus.
  if (frage.autorId && (typ === 'estimate' || typ === 'ordering')
      && anwesend.includes(frage.autorId) && anwesend.length >= 3) {
    z.runde.aussetzen = frage.autorId;
    z.runde.teilnehmer = anwesend.filter((id) => id !== frage.autorId);
  }
  if (typ === 'estimate') z.runde.loesung = frage.antwort;
  if (typ === 'ordering') {
    z.runde.loesung = [...frage.reihenfolge];
    z.runde.begriffe = gemischt(frage.reihenfolge, zufall);
  }
  if (typ === 'event') {
    const ziel = anwesend[Math.floor(zufall() * anwesend.length)];
    z.runde.zielId = ziel;
    z.runde.strafe = frage.strafe !== false;
    const name = spieler(z, ziel).name;
    z.runde.text = frage.text.includes('{name}')
      ? frage.text.replaceAll('{name}', name)
      : `${name}: ${frage.text}`;
    auswerten(z);
    return;
  }
  z.phase = 'frage';
}

function gemischt(liste, zufall) {
  for (let versuch = 0; versuch < 10; versuch++) {
    const kopie = [...liste];
    for (let i = kopie.length - 1; i > 0; i--) {
      const j = Math.floor(zufall() * (i + 1));
      [kopie[i], kopie[j]] = [kopie[j], kopie[i]];
    }
    if (kopie.some((t, i) => t !== liste[i])) return kopie;
  }
  return [...liste].reverse();
}

export function antworten(z, id, wert, jetzt) {
  const r = z.runde;
  if (z.phase !== 'frage' || !r) throw new SpielFehler('Gerade läuft keine Frage.');
  if (!spieler(z, id)) throw new SpielFehler('Du bist nicht in dieser Party.');
  if (jetzt > r.endetUm + NACHFRIST_MS) throw new SpielFehler('Die Zeit ist abgelaufen.');
  if (id === r.aussetzen) throw new SpielFehler('Das ist deine eigene Frage – du setzt diese Runde aus.');
  r.antworten[id] = gueltigeAntwort(z, r, wert);
  // Wer mitten in der Runde dazukommt, darf noch mitspielen.
  if (!r.teilnehmer.includes(id)) r.teilnehmer.push(id);
  if (alleHabenGeantwortet(z)) auswerten(z);
}

function gueltigeAntwort(z, r, wert) {
  if (r.typ === 'vote') {
    if (typeof wert !== 'string' || !spieler(z, wert)) {
      throw new SpielFehler('Diesen Spieler gibt es nicht.');
    }
    return wert;
  }
  if (r.typ === 'estimate') {
    const zahl = zahlAus(wert);
    if (zahl === null) throw new SpielFehler('Bitte gib eine Zahl ein.');
    return zahl;
  }
  if (r.typ === 'ordering') {
    const ok =
      Array.isArray(wert) &&
      wert.length === r.begriffe.length &&
      [...wert].sort().join('\u0000') === [...r.begriffe].sort().join('\u0000');
    if (!ok) throw new SpielFehler('Bitte bringe alle Begriffe in eine Reihenfolge.');
    return [...wert];
  }
  throw new SpielFehler('Auf diese Runde kann man nicht antworten.');
}

function wartetAuf(z) {
  const r = z.runde;
  return r.teilnehmer.filter((id) => spieler(z, id)?.online && !(id in r.antworten));
}

function alleHabenGeantwortet(z) {
  return Object.keys(z.runde.antworten).length > 0 && wartetAuf(z).length === 0;
}

// Vom Host regelmäßig aufgerufen. Gibt true zurück, wenn sich etwas geändert hat.
export function pruefen(z, jetzt) {
  if (z.phase !== 'frage') return false;
  if (jetzt >= z.runde.endetUm || alleHabenGeantwortet(z)) {
    auswerten(z);
    return true;
  }
  return false;
}

export function auswerten(z) {
  const r = z.runde;
  if (!r || r.ergebnis) return;
  // Wer gegangen ist und nichts abgegeben hat, wird nicht bestraft.
  const anwesend = r.teilnehmer.filter(
    (id) => spieler(z, id) && (spieler(z, id).online || id in r.antworten),
  );
  const ergebnis = { trinken: [], sieger: [], info: null };

  if (r.typ === 'vote') {
    const stimmen = {};
    for (const ziel of Object.values(r.antworten)) {
      if (spieler(z, ziel)) stimmen[ziel] = (stimmen[ziel] ?? 0) + 1;
    }
    ergebnis.stimmen = stimmen;
    const hoechste = Math.max(0, ...Object.values(stimmen));
    const spitze = Object.keys(stimmen).filter((id) => stimmen[id] === hoechste);
    if (hoechste === 0) {
      ergebnis.info = 'Keine Stimmen – niemand trinkt.';
    } else if (anwesend.length > 1 && anwesend.every((id) => stimmen[id] === hoechste)) {
      ergebnis.info = 'Patt! Alle haben gleich viele Stimmen – niemand trinkt.';
    } else {
      ergebnis.trinken = spitze;
    }
  }

  if (r.typ === 'estimate') {
    const abstand = {};
    for (const [id, wert] of Object.entries(r.antworten)) {
      if (spieler(z, id)) abstand[id] = Math.abs(wert - r.loesung);
    }
    ergebnis.abstand = abstand;
    const geschaetzt = Object.keys(abstand);
    const ohne = anwesend.filter((id) => !(id in abstand));
    if (!geschaetzt.length) {
      ergebnis.trinken = anwesend;
      ergebnis.info = 'Niemand hat geschätzt – alle trinken.';
    } else {
      const min = Math.min(...geschaetzt.map((id) => abstand[id]));
      const max = Math.max(...geschaetzt.map((id) => abstand[id]));
      ergebnis.sieger = geschaetzt.filter((id) => abstand[id] === min);
      const weiteste = max === min ? [] : geschaetzt.filter((id) => abstand[id] === max);
      ergebnis.trinken = [...weiteste, ...ohne];
      if (ohne.length) ergebnis.info = 'Wer nicht geschätzt hat, trinkt mit.';
    }
  }

  if (r.typ === 'ordering') {
    const richtig = Object.keys(r.antworten).filter(
      (id) => spieler(z, id) && r.antworten[id].every((t, i) => t === r.loesung[i]),
    );
    ergebnis.sieger = richtig;
    ergebnis.trinken = anwesend.filter((id) => !richtig.includes(id));
    if (!richtig.length) ergebnis.info = 'Niemand hatte die richtige Reihenfolge – alle trinken.';
  }

  if (r.typ === 'event' && r.strafe) ergebnis.trinken = [r.zielId];

  for (const id of ergebnis.trinken) spieler(z, id).strafen += 1;
  for (const id of ergebnis.sieger) spieler(z, id).punkte += 1;
  r.ergebnis = ergebnis;
  z.phase = 'auswertung';
}

export function beenden(z) {
  z.phase = 'ende';
}

export function zurLobby(z) {
  z.phase = 'lobby';
  z.runde = null;
}

// Zustand, wie ihn ein bestimmter Spieler sehen darf: Lösungen und fremde
// Antworten erst in der Auswertung.
export function sichtFuer(z, id, jetzt) {
  const sicht = {
    code: z.code,
    hostId: z.hostId,
    phase: z.phase,
    einstellungen: z.einstellungen,
    spieler: z.spieler.map(({ id, name, online, punkte, strafen }) => ({
      id, name, online, punkte, strafen,
    })),
    rundeNr: z.rundeNr,
    hinweis: z.hinweis,
    runde: null,
    sammlung: null,
  };
  if (z.phase === 'sammeln') {
    const { fragen = [], pflicht = null, fertig = false } = z.sammlung[id] ?? {};
    sicht.sammlung = {
      meine: { fragen, pflicht, fertig },
      stand: z.spieler.map((s) => ({
        id: s.id,
        anzahl: z.sammlung[s.id]?.fragen.length ?? 0,
        fertig: Boolean(z.sammlung[s.id]?.fertig),
      })),
    };
  }
  const r = z.runde;
  if (r && (z.phase === 'frage' || z.phase === 'auswertung')) {
    sicht.runde = {
      nr: r.nr,
      typ: r.typ,
      text: r.text,
      begriffe: r.begriffe,
      zielId: r.zielId,
      teilnehmer: r.teilnehmer,
      beantwortet: Object.keys(r.antworten),
      meine: r.antworten[id] ?? null,
      restMs: Math.max(0, r.endetUm - jetzt),
      dauerMs: r.dauerMs,
      pflicht: r.pflicht,
      aussetzen: r.aussetzen ?? null,
    };
    if (z.phase === 'auswertung') {
      sicht.runde.antworten = r.antworten;
      sicht.runde.loesung = r.loesung;
      sicht.runde.ergebnis = r.ergebnis;
    }
  }
  return sicht;
}
