// Oberfläche. Ein Handy ist Host (hält das Spiel), alle anderen sind Spieler.

import * as spiel from './spiel.js';
import { HostSitzung, fehlerText } from './host.js';
import { MITGELIEFERT } from './fragen.js';
import { hostStarten, verbinden } from './netz.js';

const CODE_ZEICHEN = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
const app = document.getElementById('app');
const parameter = new URLSearchParams(location.search);

// --- Speicher ---------------------------------------------------------------
// `?profil=x` trennt den Speicher, damit man mehrere Spieler in einem Browser testen kann.

const PROFIL = (parameter.get('profil') || '').replace(/[^\w-]/g, '').slice(0, 20);
const SCHLUESSEL = `shotcall${PROFIL ? `-${PROFIL}` : ''}`;

function lesen(name, standard = null) {
  try {
    const roh = localStorage.getItem(`${SCHLUESSEL}:${name}`);
    return roh === null ? standard : JSON.parse(roh);
  } catch {
    return standard;
  }
}

function schreiben(name, wert) {
  try {
    if (wert === null) localStorage.removeItem(`${SCHLUESSEL}:${name}`);
    else localStorage.setItem(`${SCHLUESSEL}:${name}`, JSON.stringify(wert));
  } catch {
    // Privates Fenster o. Ä.: Spiel läuft trotzdem, nur ohne Wiederaufnahme.
  }
}

function zufallsText(laenge, zeichen) {
  const zahlen = crypto.getRandomValues(new Uint32Array(laenge));
  return Array.from(zahlen, (z) => zeichen[z % zeichen.length]).join('');
}

const meineId = lesen('id') || zufallsText(16, 'abcdefghijklmnopqrstuvwxyz0123456789');
schreiben('id', meineId);

// --- Zustand der Oberfläche -------------------------------------------------

const ui = {
  ansicht: 'start', // start | party
  rolle: null, // host | spieler
  code: null,
  sicht: null,
  status: null,
  frist: 0, // lokale Uhrzeit, zu der die Runde endet
  rundeNr: null,
  seite: 'spiel', // spiel | fragen
  eingaben: {}, // Werte der Eingabefelder, überleben das Neuzeichnen
  ordnung: [],
  meineAntwort: null,
};

let host = null;
let hostNetz = null;
let taktTimer = null;
let netz = null;

// --- Hilfen -----------------------------------------------------------------

function esc(text) {
  return String(text ?? '').replace(/[&<>"']/g, (z) => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;',
  })[z]);
}

let meldungTimer = null;
function melden(text, art = 'info') {
  const el = document.getElementById('meldung');
  el.textContent = text;
  el.dataset.art = art;
  el.hidden = false;
  clearTimeout(meldungTimer);
  meldungTimer = setTimeout(() => { el.hidden = true; }, art === 'fehler' ? 5000 : 3000);
}

function zahlFormat(wert) {
  // Erst ab fünf Stellen Tausenderpunkte, sonst steht da „2.002“ statt 2002.
  if (typeof wert !== 'number') return esc(wert);
  return wert.toLocaleString('de-DE', { useGrouping: Math.abs(wert) >= 10000 });
}

function name(id) {
  return ui.sicht?.spieler.find((s) => s.id === id)?.name ?? 'Jemand';
}

function namenListe(ids) {
  const namen = ids.map((id) => `<b>${esc(name(id))}</b>`);
  if (namen.length <= 1) return namen.join('');
  return `${namen.slice(0, -1).join(', ')} und ${namen.at(-1)}`;
}

function einladungsLink(code) {
  return `${location.origin}${location.pathname}?code=${code}`;
}

function qrSvg(text) {
  if (typeof qrcode !== 'function') return '';
  const qr = qrcode(0, 'M');
  qr.addData(text);
  qr.make();
  return qr.createSvgTag({ cellSize: 6, margin: 2, scalable: true });
}

// Bildschirm wach halten, solange eine Party läuft (wo der Browser es kann).
let wachSperre = null;
async function wachHalten() {
  if (ui.ansicht !== 'party' || !('wakeLock' in navigator) || document.visibilityState !== 'visible') return;
  try {
    wachSperre = await navigator.wakeLock.request('screen');
  } catch {
    wachSperre = null;
  }
}
document.addEventListener('visibilitychange', wachHalten);

// --- Zeichnen ---------------------------------------------------------------

function zeichnen() {
  // Fokus und Cursor merken, weil das Neuzeichnen die Felder ersetzt.
  const aktiv = document.activeElement;
  const fokusId = aktiv?.id && app.contains(aktiv) ? aktiv.id : null;
  const auswahl = fokusId && 'selectionStart' in aktiv ? [aktiv.selectionStart, aktiv.selectionEnd] : null;

  app.innerHTML = ui.ansicht === 'start' ? startSeite() : partySeite();

  if (fokusId) {
    const el = document.getElementById(fokusId);
    if (el) {
      el.focus();
      if (auswahl) try { el.setSelectionRange(...auswahl); } catch { /* nicht jedes Feld */ }
    }
  }
  zeitAnzeigen();
}

function feld(id, { typ = 'text', platzhalter = '', max = 200, extra = '' } = {}) {
  return `<input id="${id}" type="${typ}" value="${esc(ui.eingaben[id] ?? '')}"
    placeholder="${esc(platzhalter)}" maxlength="${max}" data-feld ${extra}>`;
}

function startSeite() {
  const gespeicherterHost = lesen('host');
  const codeAusLink = (parameter.get('code') || '').toUpperCase();
  if (ui.eingaben.code === undefined && codeAusLink) ui.eingaben.code = codeAusLink;
  if (ui.eingaben.name === undefined) ui.eingaben.name = lesen('name', '');
  return `
    <header class="kopf"><h1>Shot<span>Call</span></h1>
      <p class="unterzeile">Abstimmen, schätzen, sortieren – wer verliert, trinkt.</p></header>
    <section class="karte">
      <label for="name">Dein Name</label>
      ${feld('name', { platzhalter: 'z. B. Finn', max: spiel.NAME_MAX, extra: 'autocomplete="nickname"' })}
    </section>
    <section class="karte">
      <h2>Mitspielen</h2>
      <label for="code">Party-Code</label>
      ${feld('code', { platzhalter: 'ABC123', max: 6, extra: 'autocapitalize="characters" autocomplete="off" class="code-feld"' })}
      <button class="knopf haupt" data-aktion="beitreten">Beitreten</button>
    </section>
    <section class="karte">
      <h2>Neue Party</h2>
      <p class="klein">Dieses Handy wird Host: Es hält das Spiel und muss bis zum Schluss an bleiben – am besten am Ladekabel.</p>
      <button class="knopf" data-aktion="erstellen">Party erstellen</button>
      ${gespeicherterHost?.zustand ? `
        <button class="knopf leise" data-aktion="fortsetzen">Party ${esc(gespeicherterHost.zustand.code)} fortsetzen</button>` : ''}
    </section>
    <p class="fuss">Alle Handys am besten im selben WLAN. Bitte verantwortungsvoll trinken – Wasser zählt auch.</p>`;
}

function partySeite() {
  const s = ui.sicht;
  const istHost = ui.rolle === 'host';
  const kopf = `
    <header class="leiste">
      <button class="code-anzeige" data-aktion="qr" title="Einladung anzeigen">
        <small>Party</small>${esc(ui.code)}</button>
      ${statusAnzeige()}
      <div class="leiste-rechts">
        ${istHost && s && s.phase === 'lobby' ? `
          <button class="knopf mini ${ui.seite === 'fragen' ? 'an' : ''}" data-aktion="seite" data-wert="${ui.seite === 'fragen' ? 'spiel' : 'fragen'}">
            ${ui.seite === 'fragen' ? 'Zurück' : 'Fragen'}</button>` : ''}
        <button class="knopf mini leise" data-aktion="verlassen">${istHost ? 'Schließen' : 'Verlassen'}</button>
      </div>
    </header>`;
  if (!s) return `${kopf}<p class="laden">${istHost ? 'Party wird geöffnet …' : 'Verbinde mit dem Host …'}</p>`;
  if (ui.seite === 'fragen') return kopf + fragenSeite();
  const inhalt = {
    lobby: lobbySeite,
    sammeln: sammelSeite,
    frage: frageSeite,
    auswertung: auswertungSeite,
    ende: endeSeite,
  }[s.phase]();
  return kopf + inhalt;
}

function statusAnzeige() {
  const texte = {
    online: null,
    verbunden: null,
    verbinde: 'Verbinde …',
    getrennt: 'Verbindung weg – versuche erneut …',
    'host-fehlt': 'Host nicht erreichbar – versuche erneut …',
    'vermittlung-weg': 'Vermittlung weg – neue Spieler können kurz nicht beitreten',
    'warte-auf-code': 'Code wird freigegeben …',
  };
  const text = texte[ui.status];
  return text ? `<span class="status warnung">${esc(text)}</span>` : '<span class="status"></span>';
}

function spielerZeile(p, { rechts = '', kick = false } = {}) {
  const ich = p.id === meineId;
  return `<li class="${p.online ? '' : 'weg'}">
    <span class="punkt" title="${p.online ? 'verbunden' : 'nicht verbunden'}"></span>
    <span class="name">${esc(p.name)}${ich ? ' <small>(du)</small>' : ''}${p.id === ui.sicht.hostId ? ' <small>Host</small>' : ''}</span>
    ${rechts}
    ${kick && !ich ? `<button class="x" data-aktion="entfernen" data-wert="${esc(p.id)}" aria-label="${esc(p.name)} entfernen">×</button>` : ''}
  </li>`;
}

function lobbySeite() {
  const s = ui.sicht;
  const istHost = ui.rolle === 'host';
  const e = s.einstellungen;
  const online = s.spieler.filter((p) => p.online).length;
  const einladung = `
    <section class="karte einladung">
      <div class="qr">${qrSvg(einladungsLink(s.code))}</div>
      <div>
        <p class="klein">Code scannen oder auf dieser Seite eingeben:</p>
        <p class="gross-code">${esc(s.code)}</p>
        <button class="knopf mini leise" data-aktion="link-teilen">Link teilen</button>
      </div>
    </section>`;
  const liste = `
    <section class="karte">
      <h2>Spieler (${online})</h2>
      <ul class="spielerliste">${s.spieler.map((p) => spielerZeile(p, { kick: istHost })).join('')}</ul>
      ${istHost ? '<p class="klein">Grauer Punkt = Handy nicht verbunden. Mit × entfernst du Spieler, die gegangen sind.</p>' : ''}
    </section>`;
  if (!istHost) {
    return `${einladung}${liste}
      <section class="karte"><p>Warte, bis der Host startet …</p>
        <button class="knopf leise" data-aktion="seite" data-wert="fragen">Eigene Frage einreichen</button></section>`;
  }
  const typen = spiel.TYPEN.map((typ) => `
    <label class="haken"><input type="checkbox" data-einstellung="typ" data-wert="${typ}" ${e.typen[typ] ? 'checked' : ''}>
      ${esc(spiel.TYP_NAMEN[typ])}</label>`).join('');
  return `${einladung}${liste}
    <section class="karte">
      <h2>Einstellungen</h2>
      <div class="reihe">
        <label>Runden <input type="number" min="3" max="200" value="${e.runden}" data-einstellung="runden"></label>
        <label>Sekunden je Frage <input type="number" min="10" max="120" value="${e.sekunden}" data-einstellung="sekunden"></label>
      </div>
      <div class="haken-gruppe">${typen}</div>
      <label class="haken"><input type="checkbox" data-einstellung="mitgeliefert" ${e.mitgeliefert ? 'checked' : ''}>
        Mitgelieferte Fragen verwenden (${MITGELIEFERT.length})</label>
      <label class="haken"><input type="checkbox" data-einstellung="sammeln" ${e.sammeln ? 'checked' : ''}>
        Jeder schreibt vorher eigene Fragen</label>
      ${e.sammeln ? `<label class="eingerueckt">Fragen pro Person
        <input type="number" min="3" max="20" value="${e.anzahl}" data-einstellung="anzahl"></label>` : ''}
      <p class="klein">Eigene Fragen: ${host?.eigeneFragen.length ?? 0} – unter „Fragen“ oben rechts.</p>
      <button class="knopf haupt" data-aktion="${e.sammeln ? 'sammeln-starten' : 'starten'}" ${online < 2 ? 'disabled' : ''}>
        ${online < 2 ? 'Warte auf Mitspieler …' : e.sammeln ? `Fragen schreiben lassen (je ${e.anzahl})` : 'Spiel starten'}</button>
    </section>`;
}

function rundenKopf() {
  const s = ui.sicht;
  return `<div class="runden-kopf">
    <span class="pille typ-${s.runde.typ}">${esc(spiel.TYP_NAMEN[s.runde.typ])}</span>
    ${s.runde.pflicht ? '<span class="pille pflicht">📌 Pflichtfrage</span>' : ''}
    <span class="klein">Runde ${s.rundeNr} von ${s.einstellungen.runden}</span>
  </div>`;
}

function frageSeite() {
  const s = ui.sicht;
  const r = s.runde;
  const istHost = ui.rolle === 'host';
  const meine = ui.meineAntwort ?? r.meine;
  const wartend = r.teilnehmer.filter((id) => !r.beantwortet.includes(id)
    && s.spieler.find((p) => p.id === id)?.online);
  let eingabe = '';

  if (r.typ === 'vote') {
    eingabe = `<div class="wahl">${s.spieler.filter((p) => p.online || p.id === meine).map((p) => `
      <button class="wahl-knopf ${meine === p.id ? 'an' : ''}" data-aktion="stimme" data-wert="${esc(p.id)}">
        ${esc(p.name)}</button>`).join('')}</div>
      <p class="klein mitte">${meine ? 'Du kannst deine Stimme bis zum Ende ändern.' : 'Tippe auf einen Namen.'}</p>`;
  }
  if (r.typ === 'estimate') {
    eingabe = `<div class="schaetzen">
        ${feld('schaetzung', { typ: 'text', platzhalter: 'Deine Zahl', max: 20, extra: 'inputmode="decimal" autocomplete="off"' })}
        <button class="knopf haupt" data-aktion="schaetzen">${meine !== null && meine !== undefined ? 'Ändern' : 'Abgeben'}</button>
      </div>
      ${meine !== null && meine !== undefined ? `<p class="klein mitte">Abgegeben: <b>${zahlFormat(meine)}</b></p>` : ''}`;
  }
  if (r.typ === 'ordering') {
    if (!ui.ordnung.length && Array.isArray(meine)) ui.ordnung = [...meine];
    const rest = r.begriffe.filter((b) => !ui.ordnung.includes(b));
    const fertig = rest.length === 0;
    const abgegeben = Array.isArray(meine) && meine.join('\u0000') === ui.ordnung.join('\u0000');
    eingabe = `
      <ol class="ordnung">${ui.ordnung.map((b, i) => `
        <li><button data-aktion="ordnung-weg" data-wert="${i}">${esc(b)} <span aria-hidden="true">×</span></button></li>`).join('')}
        ${rest.length ? `<li class="leer">${ui.ordnung.length ? 'Weiter: ' : 'Tippe den ersten Begriff an'}</li>` : ''}
      </ol>
      <div class="wahl">${rest.map((b) => `
        <button class="wahl-knopf" data-aktion="ordnung-dazu" data-wert="${esc(b)}">${esc(b)}</button>`).join('')}</div>
      <button class="knopf haupt" data-aktion="sortieren" ${!fertig || abgegeben ? 'disabled' : ''}>
        ${abgegeben ? 'Abgegeben ✓' : 'Reihenfolge abgeben'}</button>`;
  }

  if (r.aussetzen === meineId) {
    eingabe = '<p class="karte mitte">Das ist deine eigene Frage – du kennst die Lösung und setzt diese Runde aus. 😉</p>';
  }

  return `${rundenKopf()}
    <section class="frage-karte"><p class="frage">${esc(r.text)}</p>
      <div class="zeit"><div class="zeitbalken"></div><span class="zeit-text"></span></div></section>
    <section class="eingabe">${eingabe}</section>
    <p class="klein mitte">${r.beantwortet.length} von ${r.teilnehmer.length} haben geantwortet
      ${wartend.length && wartend.length <= 4 ? `– warte auf ${namenListe(wartend)}` : ''}</p>
    ${istHost ? '<button class="knopf leise" data-aktion="auswerten">Jetzt auswerten</button>' : ''}`;
}

function auswertungSeite() {
  const s = ui.sicht;
  const r = s.runde;
  const e = r.ergebnis;
  const istHost = ui.rolle === 'host';
  let details = '';

  if (r.typ === 'vote') {
    const stimmen = Object.entries(e.stimmen).sort((a, b) => b[1] - a[1]);
    details = `<ul class="ergebnisliste">${stimmen.map(([id, n]) => `
      <li><span>${esc(name(id))}</span><b>${n} ${n === 1 ? 'Stimme' : 'Stimmen'}</b></li>`).join('')}</ul>`;
  }
  if (r.typ === 'estimate') {
    const geschaetzt = Object.entries(r.antworten).sort((a, b) => e.abstand[a[0]] - e.abstand[b[0]]);
    details = `<p class="loesung">Richtig: <b>${zahlFormat(r.loesung)}</b></p>
      <ul class="ergebnisliste">${geschaetzt.map(([id, wert]) => `
        <li class="${e.sieger.includes(id) ? 'gut' : e.trinken.includes(id) ? 'schlecht' : ''}">
          <span>${esc(name(id))}</span><b>${zahlFormat(wert)}</b>
          <small>${zahlFormat(e.abstand[id])} daneben</small></li>`).join('')}</ul>`;
  }
  if (r.typ === 'ordering') {
    details = `<p class="loesung">Richtig:</p><ol class="loesung-liste">${r.loesung.map((b) => `<li>${esc(b)}</li>`).join('')}</ol>
      ${e.sieger.length ? `<p class="mitte">Alles richtig: ${namenListe(e.sieger)} (+1 Punkt)</p>` : ''}`;
  }
  if (r.typ === 'event') details = `<p class="frage ereignis">${esc(r.text)}</p>`;

  const trinkKarte = e.trinken.length
    ? `<section class="trink-karte"><span class="glas" aria-hidden="true">🍻</span>
        <p>${namenListe(e.trinken)} ${e.trinken.length === 1 ? 'trinkt' : 'trinken'}!</p></section>`
    : r.typ === 'event' ? '' : '<section class="trink-karte ruhig"><p>Niemand trinkt.</p></section>';

  const tabelle = [...s.spieler].sort((a, b) => b.strafen - a.strafen || b.punkte - a.punkte || a.name.localeCompare(b.name));
  return `${rundenKopf()}
    ${r.typ === 'event' ? '' : `<section class="frage-karte"><p class="frage klein-frage">${esc(r.text)}</p></section>`}
    ${details}
    ${trinkKarte}
    ${e.info ? `<p class="mitte klein">${esc(e.info)}</p>` : ''}
    ${istHost ? `<div class="knopfreihe">
        <button class="knopf haupt" data-aktion="weiter">${s.rundeNr >= s.einstellungen.runden ? 'Zum Ergebnis' : 'Nächste Runde'}</button>
        <button class="knopf leise" data-aktion="beenden">Spiel beenden</button></div>`
      : '<p class="klein mitte">Der Host startet die nächste Runde.</p>'}
    <section class="karte"><h2>Stand</h2>
      <ul class="spielerliste">${tabelle.map((p) => spielerZeile(p, {
        rechts: `<span class="werte"><span title="Getrunken">🍺 ${p.strafen}</span><span title="Punkte">⭐ ${p.punkte}</span></span>`,
      })).join('')}</ul></section>`;
}

function endeSeite() {
  const s = ui.sicht;
  const istHost = ui.rolle === 'host';
  const rangliste = (schluessel, symbol) => [...s.spieler]
    .sort((a, b) => b[schluessel] - a[schluessel] || a.name.localeCompare(b.name))
    .map((p, i) => `<li><span class="platz">${i + 1}.</span><span class="name">${esc(p.name)}</span><b>${symbol} ${p[schluessel]}</b></li>`)
    .join('');
  return `<header class="kopf"><h1>Spiel<span>ende</span></h1>
      ${s.hinweis ? `<p class="unterzeile">${esc(s.hinweis)}</p>` : ''}</header>
    <section class="karte"><h2>Trinkkönig*in</h2><ol class="rangliste">${rangliste('strafen', '🍺')}</ol></section>
    <section class="karte"><h2>Schlaumeier*in</h2><ol class="rangliste">${rangliste('punkte', '⭐')}</ol></section>
    ${istHost ? `<div class="knopfreihe">
        <button class="knopf haupt" data-aktion="nochmal">Noch eine Runde</button>
        <button class="knopf leise" data-aktion="lobby">Zur Lobby</button></div>`
      : '<p class="klein mitte">Der Host kann ein neues Spiel starten.</p>'}`;
}

function formular({ titel, knopf, aktion, zurueck = false }) {
  const typ = ui.eingaben.ftyp || 'vote';
  const typWahl = spiel.TYPEN.map((t) => `
    <button class="pille-knopf ${typ === t ? 'an' : ''}" data-aktion="ftyp" data-wert="${t}">${esc(spiel.TYP_NAMEN[t])}</button>`).join('');
  const hilfe = {
    vote: 'Beginnt meist mit „Wer würde am ehesten …?“. Wer die meisten Stimmen bekommt, trinkt.',
    estimate: 'Frage mit einer Zahl als Antwort. Wer am weitesten weg liegt, trinkt; der Nächste bekommt einen Punkt.',
    ordering: 'Begriffe in der RICHTIGEN Reihenfolge eintragen (3 bis 6). Im Spiel werden sie gemischt.',
    event: '{name} wird durch einen zufälligen Spieler ersetzt, z. B. „{name} trinkt auf das Geburtstagskind“.',
  }[typ];
  let zusatz = '';
  if (typ === 'estimate') zusatz = `<label for="fantwort">Richtige Antwort</label>${feld('fantwort', { platzhalter: 'Zahl', max: 20, extra: 'inputmode="decimal"' })}`;
  if (typ === 'ordering') {
    zusatz = `<label>Richtige Reihenfolge</label>${[0, 1, 2, 3, 4, 5].map((i) => feld(`fteil${i}`, {
      platzhalter: `${i + 1}.${i >= 3 ? ' (optional)' : ''}`, max: 40,
    })).join('')}`;
  }
  if (typ === 'event') {
    zusatz = `<label class="haken"><input type="checkbox" id="fstrafe" data-feld-haken ${ui.eingaben.fstrafe === false ? '' : 'checked'}>
      Der Spieler trinkt dabei selbst (zählt als Strafe)</label>`;
  }
  return `
    <section class="karte">
      <h2>${titel}</h2>
      <div class="pillen">${typWahl}</div>
      <p class="klein">${esc(hilfe)}</p>
      <label for="ftext">Text</label>
      ${feld('ftext', { platzhalter: typ === 'event' ? '{name} …' : 'Deine Frage', max: 200 })}
      ${zusatz}
      <button class="knopf haupt" data-aktion="${aktion}">${knopf}</button>
      ${zurueck ? '<button class="knopf leise" data-aktion="seite" data-wert="spiel">Zurück</button>' : ''}
    </section>`;
}

function fragenSeite() {
  const istHost = ui.rolle === 'host';
  const liste = istHost ? `
    <section class="karte"><h2>Eigene Fragen (${host.eigeneFragen.length})</h2>
      ${host.eigeneFragen.length ? `<ul class="fragenliste">${host.eigeneFragen.map((f) => `
        <li><span class="pille typ-${f.typ}">${esc(spiel.TYP_NAMEN[f.typ])}</span>
          <span>${esc(f.text)}${f.typ === 'estimate' ? ` <small>→ ${zahlFormat(f.antwort)}</small>` : ''}
          ${f.typ === 'ordering' ? ` <small>→ ${esc(f.reihenfolge.join(' · '))}</small>` : ''}
          ${f.von ? ` <small>von ${esc(f.von)}</small>` : ''}</span>
          <button class="x" data-aktion="frage-loeschen" data-wert="${esc(f.id)}" aria-label="Löschen">×</button></li>`).join('')}</ul>`
        : '<p class="klein">Noch keine. Mitspieler können auch von ihrem Handy aus Fragen einreichen.</p>'}
      <p class="klein">Eigene Fragen bleiben auf diesem Handy gespeichert, auch für die nächste Party.</p>
    </section>` : '';
  return formular({
    titel: istHost ? 'Frage hinzufügen' : 'Frage einreichen',
    knopf: istHost ? 'Speichern' : 'An den Host senden',
    aktion: 'frage-speichern',
    zurueck: !istHost,
  }) + liste;
}

function frageKurz(f) {
  return `${esc(f.text)}${f.typ === 'estimate' ? ` <small>→ ${zahlFormat(f.antwort)}</small>` : ''}
    ${f.typ === 'ordering' ? ` <small>→ ${esc(f.reihenfolge.join(' · '))}</small>` : ''}`;
}

function sammelSeite() {
  const s = ui.sicht;
  const istHost = ui.rolle === 'host';
  const { meine, stand } = s.sammlung;
  const anzahl = s.einstellungen.anzahl;
  const voll = meine.fragen.length >= anzahl;
  const regeln = `
    <section class="karte regeln">
      <h2>Deine ${anzahl} Fragen</h2>
      <p>Schreib ${anzahl} eigene Fragen für das Spiel. Wichtig:</p>
      <p class="regel">⚠️ Die Fragen dürfen <b>nicht gezielt auf eine Person</b> zugeschnitten sein –
        keine Namen, keine Insider gegen jemanden, niemanden bloßstellen.
        Jede Frage muss für alle in der Runde funktionieren.</p>
      <p class="klein">Bei „Wer würde eher …?“ stimmen alle ab – die Frage selbst bleibt allgemein.
        Bei deinen eigenen Schätz- und Sortierfragen setzt du aus, du kennst ja die Lösung.</p>
      <div class="fortschritt"><div style="width:${(100 * meine.fragen.length) / anzahl}%"></div></div>
      <p class="mitte"><b>${meine.fragen.length} von ${anzahl}</b> geschrieben</p>
    </section>`;
  const uebersicht = meine.fragen.length ? `
    <section class="karte">
      <h2>Übersicht</h2>
      ${voll && !meine.fertig ? '<p>Tippe auf 📌, um <b>eine</b> Frage zur Pflichtfrage zu machen – die kommt garantiert dran.</p>' : ''}
      <ul class="fragenliste">${meine.fragen.map((f, i) => `
        <li class="${meine.pflicht === f.id ? 'ist-pflicht' : ''}">
          <span class="nr">${i + 1}.</span>
          <span><span class="pille typ-${f.typ}">${esc(spiel.TYP_NAMEN[f.typ])}</span><br>${frageKurz(f)}</span>
          ${meine.fertig ? (meine.pflicht === f.id ? '<span class="pin an">📌</span>' : '') : `
            <button class="pin ${meine.pflicht === f.id ? 'an' : ''}" data-aktion="sammel-pflicht" data-wert="${esc(f.id)}"
              aria-label="Als Pflichtfrage markieren" title="Pflichtfrage">📌</button>
            <button class="x" data-aktion="sammel-weg" data-wert="${esc(f.id)}" aria-label="Löschen">×</button>`}
        </li>`).join('')}</ul>
      ${meine.pflicht ? '<p class="klein">📌 = deine Pflichtfrage.</p>' : voll ? '<p class="klein">Noch keine Pflichtfrage gewählt (freiwillig).</p>' : ''}
      ${meine.fertig
        ? '<p class="mitte"><b>Fertig ✓</b> – warte auf die anderen.</p><button class="knopf leise" data-aktion="sammel-fertig" data-wert="0">Doch noch ändern</button>'
        : `<button class="knopf haupt" data-aktion="sammel-fertig" data-wert="1" ${voll ? '' : 'disabled'}>
            ${voll ? 'Fertig' : `Noch ${anzahl - meine.fragen.length} Fragen`}</button>`}
    </section>` : '';
  const schreiben = voll ? '' : formular({ titel: `Frage ${meine.fragen.length + 1}`, knopf: 'Frage speichern', aktion: 'sammel-speichern' });
  const fertigZahl = stand.filter((p) => p.fertig).length;
  const standKarte = `
    <section class="karte">
      <h2>Stand (${fertigZahl} von ${stand.length} fertig)</h2>
      <ul class="spielerliste">${stand.map((p) => {
        const sp = s.spieler.find((x) => x.id === p.id);
        return spielerZeile(sp, { rechts: `<span class="werte">${p.fertig ? '✓ fertig' : `${p.anzahl}/${anzahl}`}</span>` });
      }).join('')}</ul>
      ${istHost ? `
        <div class="reihe"><label>Runden im Spiel <input type="number" min="3" max="200" value="${s.einstellungen.runden}" data-einstellung="runden"></label></div>
        <button class="knopf haupt" data-aktion="starten" ${fertigZahl ? '' : 'disabled'}>
          ${fertigZahl === stand.length ? 'Spiel starten' : 'Trotzdem starten'}</button>
        <button class="knopf leise" data-aktion="lobby">Abbrechen (zurück zur Lobby)</button>` : ''}
    </section>`;
  return regeln + schreiben + uebersicht + standKarte;
}

function zeitAnzeigen() {
  const balken = app.querySelector('.zeitbalken');
  if (!balken || !ui.sicht?.runde) return;
  const rest = Math.max(0, ui.frist - Date.now());
  balken.style.width = `${(100 * rest) / ui.sicht.runde.dauerMs}%`;
  balken.classList.toggle('knapp', rest < 5000);
  app.querySelector('.zeit-text').textContent = rest > 0 ? `${Math.ceil(rest / 1000)} s` : 'Zeit um';
}
setInterval(zeitAnzeigen, 200);

// --- Zustand annehmen -------------------------------------------------------

function sichtSetzen(sicht) {
  const neueRunde = sicht.runde?.nr !== ui.rundeNr || sicht.phase !== ui.sicht?.phase;
  if (sicht.runde?.nr !== ui.rundeNr) {
    ui.ordnung = [];
    ui.meineAntwort = null;
    delete ui.eingaben.schaetzung;
  }
  ui.rundeNr = sicht.runde?.nr ?? null;
  ui.sicht = sicht;
  if (sicht.runde) ui.frist = Date.now() + sicht.runde.restMs;
  if (sicht.runde?.meine !== null && sicht.runde?.meine !== undefined) ui.meineAntwort = sicht.runde.meine;
  if (neueRunde && sicht.phase !== 'lobby') {
    ui.seite = 'spiel';
    window.scrollTo({ top: 0 });
    if (sicht.phase === 'auswertung' && sicht.runde?.ergebnis.trinken.includes(meineId)) navigator.vibrate?.(300);
  }
  zeichnen();
}

// --- Host -------------------------------------------------------------------

async function hostOeffnen(zustand, wiederaufnahme) {
  ui.ansicht = 'party';
  ui.rolle = 'host';
  ui.code = zustand.code;
  ui.status = 'verbinde';
  ui.seite = 'spiel';
  host = new HostSitzung({
    zustand,
    eigeneFragen: lesen('eigeneFragen', []),
    mitgeliefert: MITGELIEFERT,
    speichern: (z, fragen) => {
      schreiben('host', { zustand: z });
      schreiben('eigeneFragen', fragen);
    },
    beiAenderung: sichtSetzen,
  });
  host.geaendert();
  wachHalten();
  try {
    hostNetz = await hostStarten(zustand.code, {
      wiederaufnahme,
      verbunden: (v) => host?.verbunden(v),
      nachricht: (v, n) => host?.nachricht(v, n),
      getrennt: (v) => host?.getrennt(v),
      status: (st) => { ui.status = st; zeichnen(); },
    });
  } catch (fehler) {
    hostSchliessen(false);
    if (fehler.message === 'code-belegt' && !wiederaufnahme) return partyErstellen();
    melden('Party konnte nicht geöffnet werden. Internet da?', 'fehler');
    return;
  }
  ui.status = 'online';
  clearInterval(taktTimer);
  taktTimer = setInterval(() => host?.takt(), 500);
  zeichnen();
}

function hostSchliessen(loeschen) {
  clearInterval(taktTimer);
  hostNetz?.beenden();
  hostNetz = null;
  host = null;
  if (loeschen) schreiben('host', null);
}

function partyErstellen() {
  const n = spiel.saubererName(ui.eingaben.name);
  if (!n) return melden('Bitte gib zuerst deinen Namen ein.', 'fehler');
  schreiben('name', n);
  const code = zufallsText(6, CODE_ZEICHEN);
  return hostOeffnen(spiel.neuerZustand(code, meineId, n), false);
}

function hostAktion(name, ...args) {
  try {
    host.aktion(name, ...args);
    return true;
  } catch (fehler) {
    melden(fehlerText(fehler), 'fehler');
    return false;
  }
}

// Sammelmodus: Host rechnet direkt, Spieler schicken es.
function sammeln(art, wert) {
  if (ui.rolle === 'host') return hostAktion('sammeln', art, wert);
  if (!netz?.senden({ t: 'sammeln', art, wert })) {
    melden('Keine Verbindung zum Host – bitte gleich nochmal.', 'fehler');
    return false;
  }
  return null; // Ergebnis kommt als Nachricht
}

// --- Spieler ----------------------------------------------------------------

function beitreten(code) {
  const n = spiel.saubererName(ui.eingaben.name ?? lesen('name', ''));
  if (!n) return melden('Bitte gib zuerst deinen Namen ein.', 'fehler');
  code = String(code || '').toUpperCase().replace(/[^A-Z0-9]/g, '');
  if (code.length !== 6) return melden('Der Code hat 6 Zeichen.', 'fehler');
  schreiben('name', n);
  schreiben('party', { code });
  ui.ansicht = 'party';
  ui.rolle = 'spieler';
  ui.code = code;
  ui.sicht = null;
  ui.status = 'verbinde';
  ui.seite = 'spiel';
  netz?.beenden();
  netz = verbinden(code, {
    hallo: () => ({ t: 'hallo', id: meineId, name: lesen('name', n) }),
    status: (st) => {
      ui.status = st;
      zeichnen();
    },
    nachricht: (m) => {
      if (m.t === 'zustand') sichtSetzen(m.z);
      else if (m.t === 'fehler') melden(m.text, 'fehler');
      else if (m.t === 'info') melden(m.text);
      else if (m.t === 'gespeichert') {
        editorLeeren();
        zeichnen();
        melden('Frage gespeichert.');
      }
      else if (m.t === 'raus') {
        partyVerlassen();
        melden('Der Host hat dich aus der Party entfernt.', 'fehler');
      }
    },
  });
  wachHalten();
  zeichnen();
}

function partyVerlassen() {
  netz?.beenden();
  netz = null;
  schreiben('party', null);
  ui.ansicht = 'start';
  ui.sicht = null;
  ui.rolle = null;
  history.replaceState(null, '', location.pathname + (PROFIL ? `?profil=${PROFIL}` : ''));
  wachSperre?.release?.();
  zeichnen();
}

// Antwort geben: Host rechnet direkt, Spieler schicken sie.
function antworten(wert) {
  ui.meineAntwort = wert;
  if (ui.rolle === 'host') hostAktion('antworten', wert);
  else if (!netz?.senden({ t: 'antwort', runde: ui.sicht.runde.nr, wert })) {
    melden('Keine Verbindung zum Host – bitte gleich nochmal.', 'fehler');
  }
  zeichnen();
}

// --- Fragen-Editor ----------------------------------------------------------

function frageAusEingaben() {
  const e = ui.eingaben;
  const typ = e.ftyp || 'vote';
  const frage = { typ, text: e.ftext ?? '' };
  if (typ === 'estimate') frage.antwort = spiel.zahlAus(e.fantwort);
  if (typ === 'estimate' && frage.antwort === null) throw new spiel.SpielFehler('Bitte gib die richtige Antwort als Zahl an.');
  if (typ === 'ordering') frage.reihenfolge = [0, 1, 2, 3, 4, 5].map((i) => e[`fteil${i}`] ?? '');
  if (typ === 'event') frage.strafe = e.fstrafe !== false;
  return spiel.pruefeFrage(frage);
}

function editorLeeren() {
  for (const k of Object.keys(ui.eingaben)) if (k.startsWith('f') && k !== 'ftyp') delete ui.eingaben[k];
}

// --- Ereignisse -------------------------------------------------------------

app.addEventListener('input', (ereignis) => {
  const el = ereignis.target;
  if (el.matches('[data-feld]')) ui.eingaben[el.id] = el.value;
});

app.addEventListener('change', (ereignis) => {
  const el = ereignis.target;
  if (el.matches('[data-feld-haken]')) ui.eingaben[el.id] = el.checked;
  if (!el.dataset.einstellung || ui.rolle !== 'host') return;
  const art = el.dataset.einstellung;
  if (art === 'typ') hostAktion('einstellen', { typen: { [el.dataset.wert]: el.checked } });
  else if (art === 'mitgeliefert' || art === 'sammeln') hostAktion('einstellen', { [art]: el.checked });
  else hostAktion('einstellen', { [art]: el.value });
});

app.addEventListener('keydown', (ereignis) => {
  if (ereignis.key !== 'Enter') return;
  const id = ereignis.target.id;
  if (id === 'code' || (id === 'name' && ui.eingaben.code)) beitreten(ui.eingaben.code);
  if (id === 'schaetzung') klick('schaetzen');
});

app.addEventListener('click', (ereignis) => {
  const knopf = ereignis.target.closest('[data-aktion]');
  if (!knopf || knopf.disabled) return;
  klick(knopf.dataset.aktion, knopf.dataset.wert);
});

function klick(aktion, wert) {
  switch (aktion) {
    case 'erstellen': return partyErstellen();
    case 'beitreten': return beitreten(ui.eingaben.code);
    case 'fortsetzen': {
      const gespeichert = lesen('host');
      if (gespeichert?.zustand) hostOeffnen(gespeichert.zustand, true);
      return;
    }
    case 'verlassen': {
      const frage = ui.rolle === 'host'
        ? 'Party schließen? Alle Mitspieler fliegen raus.'
        : 'Party verlassen? Du kannst später mit dem Code wieder beitreten.';
      if (!confirm(frage)) return;
      if (ui.rolle === 'host') hostSchliessen(true);
      return partyVerlassen();
    }
    case 'qr': return einladungZeigen();
    case 'link-teilen': return linkTeilen();
    case 'seite':
      ui.seite = wert;
      return zeichnen();
    case 'starten': {
      const stand = ui.sicht?.sammlung?.stand;
      if (stand && stand.some((p) => !p.fertig)
        && !confirm('Noch nicht alle sind fertig. Trotzdem starten? Ihre bisherigen Fragen kommen mit ins Spiel.')) return;
      return hostAktion('starten');
    }
    case 'sammeln-starten': return hostAktion('sammelnStarten');
    case 'sammel-speichern': {
      let frage;
      try {
        frage = frageAusEingaben();
      } catch (fehler) {
        return melden(fehlerText(fehler), 'fehler');
      }
      if (sammeln('frage', frage) === true) {
        editorLeeren();
        zeichnen();
        melden('Frage gespeichert.');
      }
      return;
    }
    case 'sammel-weg': return sammeln('weg', wert);
    case 'sammel-pflicht': return sammeln('pflicht', wert);
    case 'sammel-fertig':
      sammeln('fertig', wert === '1');
      window.scrollTo({ top: 0 });
      return;
    case 'weiter': return hostAktion('weiter');
    case 'auswerten': return hostAktion('auswerten');
    case 'beenden':
      if (confirm('Spiel jetzt beenden und Endstand zeigen?')) hostAktion('beenden');
      return;
    case 'nochmal': return hostAktion('starten');
    case 'lobby': return hostAktion('lobby');
    case 'entfernen':
      if (confirm(`${name(wert)} aus der Party entfernen?`)) hostAktion('entfernen', wert);
      return;
    case 'stimme': return antworten(wert);
    case 'schaetzen': {
      const zahl = spiel.zahlAus(ui.eingaben.schaetzung);
      if (zahl === null) return melden('Bitte gib eine Zahl ein.', 'fehler');
      document.activeElement?.blur?.();
      return antworten(zahl);
    }
    case 'ordnung-dazu':
      if (!ui.ordnung.includes(wert)) ui.ordnung.push(wert);
      return zeichnen();
    case 'ordnung-weg':
      ui.ordnung.splice(Number(wert), 1);
      return zeichnen();
    case 'sortieren': return antworten([...ui.ordnung]);
    case 'ftyp':
      ui.eingaben.ftyp = wert;
      return zeichnen();
    case 'frage-speichern': {
      try {
        const frage = frageAusEingaben();
        if (ui.rolle === 'host') {
          host.frageHinzufuegen(frage);
          melden('Frage gespeichert.');
        } else if (!netz?.senden({ t: 'frage', frage })) {
          return melden('Keine Verbindung zum Host.', 'fehler');
        }
        editorLeeren();
        zeichnen();
      } catch (fehler) {
        melden(fehlerText(fehler), 'fehler');
      }
      return;
    }
    case 'frage-loeschen': return host?.frageLoeschen(wert);
    default:
  }
}

function einladungZeigen() {
  const link = einladungsLink(ui.code);
  const el = document.createElement('div');
  el.className = 'ueberlagerung';
  el.innerHTML = `<div class="ueberlagerung-inhalt">
    <div class="qr gross">${qrSvg(link)}</div>
    <p class="gross-code">${esc(ui.code)}</p>
    <p class="klein">${esc(link)}</p>
    <button class="knopf" data-schliessen>Schließen</button></div>`;
  el.addEventListener('click', (e) => {
    if (e.target === el || e.target.matches('[data-schliessen]')) el.remove();
  });
  document.body.append(el);
}

async function linkTeilen() {
  const link = einladungsLink(ui.code);
  try {
    if (navigator.share) await navigator.share({ title: 'ShotCall', text: `Komm in meine ShotCall-Party: ${ui.code}`, url: link });
    else {
      await navigator.clipboard.writeText(link);
      melden('Link kopiert.');
    }
  } catch {
    // Teilen abgebrochen.
  }
}

// --- Start ------------------------------------------------------------------

window.addEventListener('beforeunload', (e) => {
  // Versehentliches Schließen beim Host verhindert das Ende der Party.
  if (ui.rolle === 'host' && ui.sicht && ui.sicht.phase !== 'lobby') e.preventDefault();
});

function los() {
  if (typeof Peer !== 'function') {
    app.innerHTML = '<p class="laden">Die Verbindungsbibliothek konnte nicht geladen werden. Internet prüfen und neu laden.</p>';
    return;
  }
  const codeAusLink = (parameter.get('code') || '').toUpperCase();
  const gespeicherterHost = lesen('host');
  const gespeicherteParty = lesen('party');
  // Host hat neu geladen: Party direkt wieder öffnen, die Spieler verbinden sich von selbst.
  if (gespeicherterHost?.zustand && (!codeAusLink || codeAusLink === gespeicherterHost.zustand.code)) {
    hostOeffnen(gespeicherterHost.zustand, true);
    return;
  }
  if (gespeicherteParty?.code && lesen('name') && (!codeAusLink || codeAusLink === gespeicherteParty.code)) {
    beitreten(gespeicherteParty.code);
    return;
  }
  zeichnen();
  if (codeAusLink && lesen('name')) document.getElementById('name')?.focus();
}

los();
