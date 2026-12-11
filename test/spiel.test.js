import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as spiel from '../js/spiel.js';
import { HostSitzung, STILLE_MS } from '../js/host.js';
import { MITGELIEFERT } from '../js/fragen.js';

const nurTyp = (typ, ...fragen) => fragen.map((f, i) => ({ id: `${typ}${i}`, typ, ...f }));

function party(namen = ['Host', 'Anna', 'Ben']) {
  const z = spiel.neuerZustand('ABCDEF', 'h', namen[0]);
  namen.slice(1).forEach((n, i) => spiel.beitreten(z, `p${i + 1}`, n));
  return z;
}

function runde(z, fragen) {
  spiel.starten(z, fragen, 0, () => 0);
  return z.runde;
}

test('Wer-würde-Runde: Meiste Stimmen trinken, keine Punkte', () => {
  const z = party();
  runde(z, nurTyp('vote', { text: 'Wer?' }));
  spiel.antworten(z, 'h', 'p1', 1);
  spiel.antworten(z, 'p1', 'p2', 1);
  spiel.antworten(z, 'p2', 'p1', 1);
  assert.equal(z.phase, 'auswertung');
  assert.deepEqual(z.runde.ergebnis.trinken, ['p1']);
  assert.deepEqual(z.runde.ergebnis.sieger, []);
  assert.equal(spiel.spieler(z, 'p1').strafen, 1);
  assert.equal(spiel.spieler(z, 'p1').punkte, 0);
});

test('Wer-würde-Runde: Patt, wenn alle gleich viele Stimmen haben', () => {
  const z = party();
  runde(z, nurTyp('vote', { text: 'Wer?' }));
  spiel.antworten(z, 'h', 'p1', 1);
  spiel.antworten(z, 'p1', 'p2', 1);
  spiel.antworten(z, 'p2', 'h', 1);
  assert.deepEqual(z.runde.ergebnis.trinken, []);
  assert.match(z.runde.ergebnis.info, /Patt/);
});

test('Schätzfrage: Nächster bekommt Punkt, Weitester und Nicht-Schätzer trinken', () => {
  const z = party(['Host', 'Anna', 'Ben', 'Cem']);
  runde(z, nurTyp('estimate', { text: 'Wie viel?', antwort: 100 }));
  spiel.antworten(z, 'h', '98', 1);
  spiel.antworten(z, 'p1', '1.000', 1);
  spiel.antworten(z, 'p2', 150, 1);
  spiel.pruefen(z, 10 ** 9); // Zeit um, Cem hat nichts abgegeben
  assert.deepEqual(z.runde.ergebnis.sieger, ['h']);
  assert.deepEqual(new Set(z.runde.ergebnis.trinken), new Set(['p1', 'p3']));
});

test('Schätzfrage: Niemand geschätzt, alle trinken', () => {
  const z = party();
  runde(z, nurTyp('estimate', { text: 'Wie viel?', antwort: 5 }));
  spiel.pruefen(z, 10 ** 9);
  assert.equal(z.runde.ergebnis.trinken.length, 3);
});

test('Sortieren: Nur exakte Reihenfolge zählt, sonst trinken alle', () => {
  const z = party();
  const r = runde(z, nurTyp('ordering', { text: 'Sortiere', reihenfolge: ['a', 'b', 'c'] }));
  assert.notDeepEqual(r.begriffe, ['a', 'b', 'c']);
  spiel.antworten(z, 'h', ['a', 'b', 'c'], 1);
  spiel.antworten(z, 'p1', ['b', 'a', 'c'], 1);
  spiel.antworten(z, 'p2', ['c', 'b', 'a'], 1);
  assert.deepEqual(z.runde.ergebnis.sieger, ['h']);
  assert.deepEqual(z.runde.ergebnis.trinken, ['p1', 'p2']);
  assert.equal(spiel.spieler(z, 'h').punkte, 1);
});

test('Sortieren: falsche Begriffe werden abgelehnt', () => {
  const z = party();
  runde(z, nurTyp('ordering', { text: 'Sortiere', reihenfolge: ['a', 'b', 'c'] }));
  assert.throws(() => spiel.antworten(z, 'h', ['a', 'b', 'x'], 1), spiel.SpielFehler);
});

test('Ereignis: Ziel bekommt Strafe nur, wenn das Ereignis eine ist', () => {
  const z = party();
  runde(z, nurTyp('event', { text: '{name} trinkt.', strafe: true }));
  assert.equal(z.phase, 'auswertung');
  assert.equal(z.runde.text, 'Host trinkt.');
  assert.deepEqual(z.runde.ergebnis.trinken, ['h']);

  const z2 = party();
  runde(z2, nurTyp('event', { text: 'verteilt Schlücke', strafe: false }));
  assert.equal(z2.runde.text, 'Host: verteilt Schlücke');
  assert.deepEqual(z2.runde.ergebnis.trinken, []);
});

test('Wer offline ist, wird nicht abgewartet und nicht bestraft', () => {
  const z = party();
  runde(z, nurTyp('ordering', { text: 'S', reihenfolge: ['a', 'b', 'c'] }));
  spiel.trennen(z, 'p2');
  spiel.antworten(z, 'h', ['a', 'b', 'c'], 1);
  spiel.antworten(z, 'p1', ['a', 'b', 'c'], 1);
  assert.equal(z.phase, 'auswertung');
  assert.deepEqual(z.runde.ergebnis.trinken, []);
});

test('Spiel endet nach eingestellter Rundenzahl und spielt keine Frage doppelt', () => {
  const z = party();
  spiel.einstellen(z, { runden: 3 });
  const fragen = nurTyp('vote', { text: 'A' }, { text: 'B' }, { text: 'C' }, { text: 'D' });
  spiel.starten(z, fragen, 0);
  const gesehen = [];
  for (let i = 0; i < 3; i++) {
    gesehen.push(z.runde.frageId);
    spiel.auswerten(z);
    spiel.naechsteRunde(z, fragen, 0);
  }
  assert.equal(z.phase, 'ende');
  assert.equal(new Set(gesehen).size, 3);
});

test('Spiel endet, wenn die Fragen ausgehen', () => {
  const z = party();
  const fragen = nurTyp('vote', { text: 'A' });
  spiel.starten(z, fragen, 0);
  spiel.auswerten(z);
  spiel.naechsteRunde(z, fragen, 0);
  assert.equal(z.phase, 'ende');
  assert.match(z.hinweis, /Alle Fragen/);
});

test('Sicht verrät keine Lösung und keine fremden Antworten während der Frage', () => {
  const z = party();
  runde(z, nurTyp('estimate', { text: 'X', antwort: 42 }));
  spiel.antworten(z, 'p1', 40, 1);
  const sicht = spiel.sichtFuer(z, 'p2', 1);
  assert.equal(sicht.runde.loesung, undefined);
  assert.equal(sicht.runde.antworten, undefined);
  assert.deepEqual(sicht.runde.beantwortet, ['p1']);
  assert.equal(JSON.stringify(sicht).includes('42'), false);
});

test('Doppelte Namen werden durchnummeriert', () => {
  const z = party(['Max', 'Max']);
  assert.equal(spiel.spieler(z, 'p1').name, 'Max 2');
});

test('Zahlen in deutscher Schreibweise', () => {
  assert.equal(spiel.zahlAus('1.234'), 1234);
  assert.equal(spiel.zahlAus('3,5'), 3.5);
  assert.equal(spiel.zahlAus('384 400'), 384400);
  assert.equal(spiel.zahlAus('abc'), null);
  assert.equal(spiel.zahlAus(''), null);
});

test('Mitgelieferte Fragen sind gültig und eindeutig', () => {
  for (const f of MITGELIEFERT) spiel.pruefeFrage(f);
  assert.equal(new Set(MITGELIEFERT.map((f) => f.id)).size, MITGELIEFERT.length);
});

// --- Host-Sitzung mit falschen Verbindungen ------------------------------

class FalscheVerbindung {
  constructor() { this.post = []; this.zu = false; }
  senden(n) { this.post.push(n); }
  schliessen() { this.zu = true; }
  letzter(t) { return this.post.filter((n) => n.t === t).at(-1); }
}

function sitzung() {
  let uhr = 0;
  const host = new HostSitzung({
    zustand: spiel.neuerZustand('ABCDEF', 'h', 'Host'),
    mitgeliefert: MITGELIEFERT,
    jetzt: () => uhr,
  });
  return { host, stelle: (t) => { uhr = t; } };
}

test('Host: Beitritt, Spiel, Antwort über Verbindung', () => {
  const { host } = sitzung();
  const v = new FalscheVerbindung();
  host.verbunden(v);
  host.nachricht(v, { t: 'hallo', id: 'p1', name: 'Anna' });
  assert.equal(v.letzter('zustand').z.spieler.length, 2);
  host.aktion('einstellen', { typen: { estimate: false, ordering: false, event: false } });
  host.aktion('starten');
  const nr = host.z.runde.nr;
  host.nachricht(v, { t: 'antwort', runde: nr, wert: 'h' });
  host.aktion('antworten', 'p1');
  assert.equal(host.z.phase, 'auswertung');
  assert.equal(v.letzter('zustand').z.runde.ergebnis.trinken.length, 0); // 1:1 = Patt
});

test('Host: Stille Verbindung wird getrennt, Wiederkehr behält Punkte', () => {
  const { host, stelle } = sitzung();
  const v = new FalscheVerbindung();
  host.verbunden(v);
  host.nachricht(v, { t: 'hallo', id: 'p1', name: 'Anna' });
  spiel.spieler(host.z, 'p1').strafen = 4;
  stelle(STILLE_MS + 1);
  host.takt();
  assert.equal(v.zu, true);
  assert.equal(spiel.spieler(host.z, 'p1').online, false);
  const v2 = new FalscheVerbindung();
  host.verbunden(v2);
  host.nachricht(v2, { t: 'hallo', id: 'p1', name: 'Anna' });
  assert.equal(spiel.spieler(host.z, 'p1').online, true);
  assert.equal(spiel.spieler(host.z, 'p1').strafen, 4);
});

test('Host: Mitspieler reicht Frage ein, Fehler gehen nur an ihn', () => {
  const { host } = sitzung();
  const v = new FalscheVerbindung();
  host.verbunden(v);
  host.nachricht(v, { t: 'hallo', id: 'p1', name: 'Anna' });
  host.nachricht(v, { t: 'frage', frage: { typ: 'estimate', text: 'Wie alt ist Finn?', antwort: '18' } });
  assert.equal(host.eigeneFragen.length, 1);
  assert.equal(host.eigeneFragen[0].von, 'Anna');
  host.nachricht(v, { t: 'frage', frage: { typ: 'estimate', text: 'Ohne Zahl', antwort: 'x' } });
  assert.match(v.letzter('fehler').text, /Zahl/);
});

test('Host: Rauswurf schließt die Verbindung', () => {
  const { host } = sitzung();
  const v = new FalscheVerbindung();
  host.verbunden(v);
  host.nachricht(v, { t: 'hallo', id: 'p1', name: 'Anna' });
  host.aktion('entfernen', 'p1');
  assert.equal(v.letzter('raus').t, 'raus');
  assert.equal(host.z.spieler.length, 1);
});

// --- Sammelmodus -----------------------------------------------------------

function sammelParty() {
  const z = party(['Finn', 'Anna', 'Ben']);
  spiel.einstellen(z, { sammeln: true, anzahl: 3, mitgeliefert: false });
  spiel.sammelnStarten(z);
  return z;
}

const wer = (text) => ({ typ: 'vote', text });

test('Sammeln: genau N Fragen, erst dann fertig', () => {
  const z = sammelParty();
  spiel.sammelFrage(z, 'p1', wer('Wer würde am ehesten Pizza frühstücken?'));
  assert.throws(() => spiel.sammelFertig(z, 'p1', true), /Erst 3/);
  spiel.sammelFrage(z, 'p1', wer('Wer würde am ehesten tanzen?'));
  spiel.sammelFrage(z, 'p1', { typ: 'estimate', text: 'Wie viele Kerzen?', antwort: 18 });
  assert.throws(() => spiel.sammelFrage(z, 'p1', wer('Noch eine?')), /schon 3/);
  spiel.sammelFertig(z, 'p1', true);
  assert.throws(() => spiel.sammelWeg(z, 'p1', 's-p1-1'), /fertig/);
  spiel.sammelFertig(z, 'p1', false);
  spiel.sammelWeg(z, 'p1', 's-p1-1');
  assert.equal(z.sammlung.p1.fragen.length, 2);
});

test('Sammeln: Namen aus der Runde sind verboten, ähnliche Wörter nicht', () => {
  const z = sammelParty();
  assert.throws(() => spiel.sammelFrage(z, 'p1', wer('Wie oft war Finn schon betrunken?')), /Keine Namen/);
  assert.throws(() => spiel.sammelFrage(z, 'p1', wer('Würde ANNA das tun?')), /Keine Namen/);
  spiel.sammelFrage(z, 'p1', wer('Wer mag Bananen am liebsten?')); // "Anna" steckt nur im Wort
  assert.throws(() => spiel.sammelFrage(z, 'p1', {
    typ: 'ordering', text: 'Wer ist älter?', reihenfolge: ['Ben', 'Oma', 'Opa'],
  }), /Keine Namen/);
});

test('Sammeln: Pflichtfrage wählen und wieder abwählen', () => {
  const z = sammelParty();
  const f = spiel.sammelFrage(z, 'p1', wer('Wer würde am ehesten tanzen?'));
  spiel.sammelPflicht(z, 'p1', f.id);
  assert.equal(z.sammlung.p1.pflicht, f.id);
  spiel.sammelPflicht(z, 'p1', f.id);
  assert.equal(z.sammlung.p1.pflicht, null);
});

test('Sammeln: Sicht zeigt nur eigene Fragen, von anderen nur den Stand', () => {
  const z = sammelParty();
  spiel.sammelFrage(z, 'p1', wer('Geheime Frage vom Handy?'));
  const sicht = spiel.sichtFuer(z, 'p2', 0);
  assert.equal(sicht.sammlung.meine.fragen.length, 0);
  assert.equal(JSON.stringify(sicht).includes('Geheime'), false);
  assert.equal(sicht.sammlung.stand.find((s) => s.id === 'p1').anzahl, 1);
});

test('Sammeln: Alle Pflichtfragen kommen dran, auch bei wenigen Runden', () => {
  for (let saat = 1; saat <= 30; saat++) {
    const z = sammelParty();
    for (const id of ['h', 'p1', 'p2']) {
      for (let i = 0; i < 3; i++) spiel.sammelFrage(z, id, wer(`Frage ${i} von ${id.toUpperCase()}X?`));
      spiel.sammelPflicht(z, id, z.sammlung[id].fragen[2].id);
    }
    spiel.einstellen(z, { runden: 3 });
    let zustand = saat;
    const zufall = () => { zustand = (zustand * 16807) % 2147483647; return zustand / 2147483647; };
    spiel.starten(z, spiel.gesammelteFragen(z), 0, zufall);
    const gespielt = [];
    while (z.phase !== 'ende') {
      gespielt.push(z.runde.frageId);
      spiel.auswerten(z);
      spiel.naechsteRunde(z, spiel.gesammelteFragen(z), 0, zufall);
    }
    for (const id of ['h', 'p1', 'p2']) assert.ok(gespielt.includes(z.sammlung[id].pflicht), `Saat ${saat}`);
  }
});

test('Sammeln: Mehr Pflichtfragen als Runden erhöht die Rundenzahl', () => {
  const z = sammelParty();
  for (const id of ['h', 'p1', 'p2']) {
    const f = spiel.sammelFrage(z, id, wer(`Frage von ${id}X?`));
    spiel.sammelPflicht(z, id, f.id);
  }
  spiel.einstellen(z, { runden: 3 });
  z.einstellungen.runden = 2; // wie eine alte, kleinere Einstellung
  spiel.starten(z, spiel.gesammelteFragen(z), 0);
  assert.equal(z.einstellungen.runden, 3);
  assert.match(z.hinweis, /Pflichtfragen/);
});

test('Sammeln: Autor einer Schätzfrage setzt aus', () => {
  const z = sammelParty();
  spiel.sammelFrage(z, 'p1', { typ: 'estimate', text: 'Wie viele Kerzen?', antwort: 18 });
  spiel.starten(z, spiel.gesammelteFragen(z), 0);
  assert.equal(z.runde.aussetzen, 'p1');
  assert.deepEqual(z.runde.teilnehmer, ['h', 'p2']);
  assert.throws(() => spiel.antworten(z, 'p1', 18, 1), /eigene Frage/);
  spiel.antworten(z, 'h', 10, 1);
  spiel.antworten(z, 'p2', 17, 1);
  assert.equal(z.phase, 'auswertung');
  assert.equal(z.runde.ergebnis.trinken.includes('p1'), false);
});

test('Host: Sammeln über die Verbindung', () => {
  const { host } = sitzung();
  const v = new FalscheVerbindung();
  host.verbunden(v);
  host.nachricht(v, { t: 'hallo', id: 'p1', name: 'Anna' });
  host.aktion('einstellen', { sammeln: true, anzahl: 3 });
  host.aktion('sammelnStarten');
  host.nachricht(v, { t: 'sammeln', art: 'frage', wert: { typ: 'vote', text: 'Wer würde am ehesten tanzen?' } });
  assert.equal(v.letzter('gespeichert').t, 'gespeichert');
  assert.equal(v.letzter('zustand').z.sammlung.meine.fragen.length, 1);
  host.nachricht(v, { t: 'sammeln', art: 'fertig', wert: true });
  assert.match(v.letzter('fehler').text, /Erst 3/);
  host.aktion('sammeln', 'frage', { typ: 'vote', text: 'Wer würde am ehesten singen?' });
  assert.equal(host.z.sammlung.h.fragen.length, 1);
});

test('Typen kommen nach Gewicht: vor allem Wer-würde-eher, wenig Wissen', () => {
  const fragen = MITGELIEFERT;
  const zaehler = { vote: 0, event: 0, estimate: 0, ordering: 0 };
  for (let i = 0; i < 400; i++) {
    const z = party();
    spiel.starten(z, fragen, 0);
    zaehler[z.runde.typ] += 1;
  }
  assert.ok(zaehler.vote > zaehler.event && zaehler.event > zaehler.ordering, JSON.stringify(zaehler));
  assert.ok(zaehler.estimate + zaehler.ordering < 0.35 * 400, JSON.stringify(zaehler));
});
