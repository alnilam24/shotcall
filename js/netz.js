// Verbindungen über PeerJS (WebRTC). Der kostenlose PeerJS-Server vermittelt nur
// den Verbindungsaufbau; die Spieldaten laufen direkt zwischen den Handys.
// `Peer` kommt global aus peerjs.min.js.

const PRAEFIX = 'shotcall-v2-';
const PING_MS = 3000;
const VERBINDEN_TIMEOUT_MS = 9000;

const peerOptionen = { debug: 1 };

// Startet den Host unter der Kennung des Party-Codes. `wiederaufnahme`: nach einem
// Neuladen kann der Server die alte Kennung noch kurz belegt halten, dann warten.
export function hostStarten(code, { verbunden, nachricht, getrennt, status, wiederaufnahme = false }) {
  let peer = null;
  let beendet = false;
  let versuche = 0;
  const steuerung = {
    beenden() {
      beendet = true;
      peer?.destroy();
    },
  };

  return new Promise((bereit, abbruch) => {
    const versuchen = () => {
      if (beendet) return;
      peer = new Peer(PRAEFIX + code, peerOptionen);
      peer.on('open', () => {
        versuche = 0;
        status('online');
        bereit(steuerung);
      });
      peer.on('connection', (conn) => {
        const verbindung = {
          senden: (n) => { if (conn.open) conn.send(n); },
          schliessen: () => conn.close(),
        };
        conn.on('open', () => verbunden(verbindung));
        conn.on('data', (n) => nachricht(verbindung, n));
        conn.on('close', () => getrennt(verbindung));
        conn.on('error', () => getrennt(verbindung));
      });
      // Nur die Leitung zum Vermittlungsserver ist weg; bestehende Spieler bleiben.
      peer.on('disconnected', () => {
        if (beendet || peer.destroyed) return;
        status('vermittlung-weg');
        setTimeout(() => { if (!peer.destroyed && peer.disconnected) peer.reconnect(); }, 2000);
      });
      peer.on('error', (fehler) => {
        if (fehler.type === 'unavailable-id') {
          peer.destroy();
          versuche += 1;
          if (!wiederaufnahme || versuche > 25) {
            abbruch(new Error('code-belegt'));
            return;
          }
          status('warte-auf-code');
          setTimeout(versuchen, 3000);
          return;
        }
        if (['network', 'server-error', 'socket-error', 'socket-closed'].includes(fehler.type)) {
          status('vermittlung-weg');
          return;
        }
        console.warn('PeerJS-Host:', fehler.type, fehler);
      });
    };
    versuchen();
  });
}

// Verbindet einen Spieler mit dem Host und hält die Verbindung von selbst am Leben.
export function verbinden(code, { hallo, nachricht, status }) {
  let peer = null;
  let conn = null;
  let beendet = false;
  let pingTimer = null;
  let wiederTimer = null;
  let zuletztGehoert = 0;

  const neuVersuchen = (verzoegerung = 1500) => {
    if (beendet) return;
    clearTimeout(wiederTimer);
    wiederTimer = setTimeout(verbindungAufbauen, verzoegerung);
  };

  const peerAufbauen = () => {
    peer?.destroy();
    peer = new Peer(peerOptionen);
    peer.on('open', verbindungAufbauen);
    peer.on('disconnected', () => {
      if (!beendet && !peer.destroyed) setTimeout(() => peer.disconnected && peer.reconnect(), 1500);
    });
    peer.on('error', (fehler) => {
      if (fehler.type === 'peer-unavailable') {
        status('host-fehlt');
        neuVersuchen(3000);
        return;
      }
      console.warn('PeerJS:', fehler.type, fehler);
      status('getrennt');
      if (['network', 'server-error', 'socket-error', 'socket-closed'].includes(fehler.type)) {
        setTimeout(() => !beendet && peerAufbauen(), 3000);
      }
    });
  };

  const verbindungAufbauen = () => {
    if (beendet) return;
    if (!peer || peer.destroyed) return peerAufbauen();
    if (peer.disconnected) {
      peer.reconnect();
      return neuVersuchen(2000);
    }
    conn?.close();
    status('verbinde');
    const meine = peer.connect(PRAEFIX + code, { reliable: true, serialization: 'json' });
    conn = meine;
    const timeout = setTimeout(() => {
      if (conn === meine && !meine.open) {
        meine.close();
        neuVersuchen(500);
      }
    }, VERBINDEN_TIMEOUT_MS);
    meine.on('open', () => {
      clearTimeout(timeout);
      zuletztGehoert = Date.now();
      meine.send(hallo());
      status('verbunden');
    });
    meine.on('data', (n) => {
      zuletztGehoert = Date.now();
      nachricht(n);
    });
    meine.on('close', () => {
      clearTimeout(timeout);
      if (conn !== meine || beendet) return;
      status('getrennt');
      neuVersuchen();
    });
    meine.on('error', () => {});
  };

  // Lebenszeichen für den Host: ohne Ping gilt der Spieler nach STILLE_MS als weg.
  pingTimer = setInterval(() => {
    if (beendet) return;
    if (conn?.open) {
      conn.send({ t: 'ping' });
    }
  }, PING_MS);

  const sichtbar = () => {
    if (document.visibilityState !== 'visible' || beendet) return;
    if (!conn?.open) verbindungAufbauen();
  };
  document.addEventListener('visibilitychange', sichtbar);

  peerAufbauen();

  return {
    senden(n) {
      if (!conn?.open) return false;
      conn.send(n);
      return true;
    },
    zuletztGehoert: () => zuletztGehoert,
    neuVerbinden: () => verbindungAufbauen(),
    beenden() {
      beendet = true;
      clearInterval(pingTimer);
      clearTimeout(wiederTimer);
      document.removeEventListener('visibilitychange', sichtbar);
      conn?.close();
      peer?.destroy();
    },
  };
}
