// Mitgelieferte Fragen. Eigene Fragen legt der Host im Spiel an (oder Mitspieler
// reichen sie ein); die liegen nur auf dem Host-Gerät.
// Ereignisse: {name} wird durch einen zufälligen Spieler ersetzt.

const WER = [
  // Klassiker
  'Wer würde am ehesten in einer Reality-Show landen?',
  'Wer würde am ehesten um 4 Uhr nachts noch Döner holen?',
  'Wer würde am ehesten mit dem Ex wieder zusammenkommen?',
  'Wer würde am ehesten heimlich die letzte Pizza essen?',
  'Wer würde am ehesten beim Karaoke das Mikro nicht mehr hergeben?',
  'Wer würde am ehesten eine Sprachnachricht über fünf Minuten schicken?',
  'Wer würde am ehesten auf einem Festival das Zelt nicht wiederfinden?',
  'Wer würde am ehesten jemandem aus Versehen „Ich liebe dich“ am Telefon sagen?',
  'Wer würde am ehesten in einer Bar eine Runde für alle schmeißen?',
  'Wer würde am ehesten heute noch eine Dummheit machen?',
  // Persönlich und ein bisschen spicy
  'Wer würde am ehesten heute Abend noch jemanden küssen?',
  'Wer würde am ehesten dem Schwarm um 3 Uhr nachts schreiben?',
  'Wer würde am ehesten den Ex heimlich auf Instagram stalken?',
  'Wer würde am ehesten auf einer Party mit einer fremden Person rumknutschen?',
  'Wer würde am ehesten eine heimliche Beziehung führen?',
  'Wer würde am ehesten jemanden ghosten?',
  'Wer würde am ehesten zwei Dates an einem Abend haben?',
  'Wer würde am ehesten beim Flirten komplett peinlich auflaufen?',
  'Wer würde am ehesten eine Urlaubsromanze haben?',
  'Wer würde am ehesten auf einem Date heimlich das Handy des anderen checken?',
  'Wer hat am ehesten einen Chatverlauf, der niemals ans Licht kommen darf?',
  'Wer würde am ehesten eine Nachricht über jemanden an genau diese Person schicken?',
  'Wer würde am ehesten heute noch eine Nummer klarmachen?',
  'Wer würde am ehesten nachts nackt baden gehen?',
  'Wer würde am ehesten ein Geheimnis aus dieser Runde ausplaudern?',
  'Wer würde am ehesten einen Liebesbrief schreiben und nie abschicken?',
  'Wer würde am ehesten bei einer Lüge sofort rot werden?',
  'Wer würde bei Wahrheit oder Pflicht am ehesten immer Pflicht nehmen?',
  'Wer würde am ehesten für 100 € den eigenen Browserverlauf zeigen?',
  'Wer würde am ehesten sein Date beim ersten Treffen vor den Eltern blamieren?',
  'Wer würde am ehesten heimlich für jemanden aus dieser Runde schwärmen?',
  'Wer würde am ehesten den eigenen Crush mit einer Ausrede anrufen, nur um die Stimme zu hören?',
  'Wer würde am ehesten auf einer Hochzeit mit der Trauzeugin oder dem Trauzeugen flirten?',
  'Wer würde am ehesten das Handy niemals entsperrt in dieser Runde herumgehen lassen?',  'Wer würde am ehesten auf Tinder ein zehn Jahre altes Foto benutzen?',
  'Wer würde am ehesten in einer Bar mit erfundenem Namen und erfundenem Beruf flirten?',
  'Wer würde am ehesten beim ersten Date einen Notfall-Anruf der Mutter einplanen?',
  'Wer würde am ehesten ein Date nur wegen des Essens annehmen?',
  'Wer würde am ehesten zum Date zu spät kommen, weil das Outfit fünfmal gewechselt wurde?',
  'Wer würde am ehesten sich nach dem ersten Kuss mit „Danke“ verabschieden?',
  'Wer würde am ehesten bei einem Kuss plötzlich lachen müssen?',
  'Wer würde am ehesten einen Flirtversuch mit einem schlechten Wortspiel starten?',
  'Wer würde am ehesten die Bedienung anflirten, nur um einen Rabatt zu bekommen?',
  'Wer würde am ehesten einen Fremden im Zug nach der Nummer fragen?',
  'Wer würde am ehesten nach einem schlechten Date noch auf dem Heimweg dem nächsten Match schreiben?',
  'Wer würde am ehesten die eigene Mutter um Dating-Tipps bitten?',
  'Wer würde am ehesten das Date schon beim zweiten Treffen den Eltern vorstellen?',
  'Wer würde am ehesten heimlich die Dating-App auf dem Klo checken?',
  'Wer würde am ehesten im Fitnessstudio nur wegen einer bestimmten Person trainieren?',
  'Wer würde am ehesten sich in den Barkeeper oder die Barkeeperin verlieben?',
  'Wer würde am ehesten sich in eine KI verlieben?',
  'Wer würde am ehesten aus Versehen ein drei Jahre altes Foto vom Crush liken?',
  'Wer würde am ehesten die Story vom Crush nach zwei Sekunden anschauen und dann so tun, als wäre es Zufall?',
  'Wer würde am ehesten den Crush im Handy unter einem falschen Namen speichern?',
  'Wer würde am ehesten Nachrichten an den Crush vorher von drei Leuten korrigieren lassen?',
  'Wer würde am ehesten den Crush mit einem Meme anschreiben, weil der Mut für echte Worte fehlt?',
  'Wer würde am ehesten dem Crush „zufällig“ fünfmal am Tag über den Weg laufen?',
  'Wer würde am ehesten ein Fake-Profil anlegen, nur um den Ex auszuspionieren?',
  'Wer würde am ehesten einen Chat-Screenshot in genau die falsche Gruppe schicken?',
  'Wer würde am ehesten ein Liebesgedicht aus dem Internet als eigenes ausgeben?',
  'Wer würde am ehesten „Wir sind nur Freunde“ sagen und es selbst nicht glauben?',
];

// Nur Werte, die sicher feststehen. Bewusst wenige: Wissen ist hier nur die Würze.
const SCHAETZEN = [
  ['Wie hoch ist der Eiffelturm (mit Antennen) in Metern?', 330],
  ['Wie viele Knochen hat ein erwachsener Mensch?', 206],
  ['Wie viele Tasten hat ein normales Klavier?', 88],
  ['Wie viele Herzen hat ein Oktopus?', 3],
  ['Wie viele Meter ist ein Marathon lang?', 42195],
  ['Wie hoch ist der Mount Everest in Metern?', 8849],
  ['In welchem Jahr kam das erste iPhone auf den Markt?', 2007],
  ['Wie viele Tore schoss Deutschland im WM-Halbfinale 2014 gegen Brasilien?', 7],
  ['Wie viele Zeichen durfte ein Tweet ursprünglich höchstens haben?', 140],
  ['Wie viele Pokémon gab es in der ersten Generation?', 151],
];

const SORTIEREN = [
  ['Nach Erscheinungsjahr (alt → neu)', ['Game Boy', 'PlayStation', 'Xbox', 'Wii', 'Nintendo Switch']],
  ['Nach Höhe (niedrig → hoch)', ['Kölner Dom', 'Eiffelturm', 'Empire State Building', 'Burj Khalifa']],
  ['Planeten nach Abstand zur Sonne (nah → fern)', ['Merkur', 'Venus', 'Erde', 'Mars', 'Jupiter']],
  ['Städte nach Einwohnern (wenig → viel)', ['Bremen', 'Köln', 'München', 'Hamburg', 'Berlin']],
  ['Bundesländer nach Fläche (klein → groß)', ['Saarland', 'Hessen', 'Niedersachsen', 'Bayern']],
  ['Ereignisse nach Jahr (früh → spät)', ['Beginn Erster Weltkrieg', 'Mondlandung', 'Mauerfall', 'Euro-Bargeld']],
  ['Nach Gründung (alt → neu)', ['Google', 'Facebook', 'YouTube', 'Instagram', 'TikTok']],
  ['Nach Alkoholgehalt (wenig → viel)', ['Radler', 'Pils', 'Wein', 'Jägermeister', 'Wodka']],
  ['Flüsse nach Länge (kurz → lang)', ['Spree', 'Elbe', 'Rhein', 'Donau']],
  ['Nach Höchstgeschwindigkeit (langsam → schnell)', ['Schnecke', 'Mensch', 'Pferd', 'Gepard']],
  ['Harry-Potter-Bücher in der richtigen Reihenfolge', ['Stein der Weisen', 'Kammer des Schreckens', 'Gefangene von Askaban', 'Feuerkelch']],
  ['Nach Anzahl der Beine (wenig → viel)', ['Schlange', 'Huhn', 'Hund', 'Ameise', 'Spinne']],
];

// [Text, Strafe zählt?] – Strafe = der Spieler trinkt laut Ereignis selbst.
const EREIGNISSE = [
  ['{name} trinkt einen Schluck. Einfach so.', true],
  ['{name} verteilt drei Schlücke an beliebige Mitspieler.', false],
  ['{name} muss einen Witz erzählen. Lacht niemand: zwei Schlücke.', true],
  ['{name} trinkt mit der Person links daneben.', true],
  ['{name} darf eine Regel für die nächsten drei Runden festlegen.', false],
  ['{name} macht zehn Kniebeugen oder trinkt zwei Schlücke.', true],
  ['{name} nennt fünf Automarken in zehn Sekunden – sonst trinken.', true],
  ['{name} ist bis zur nächsten Runde Blickmeister*in: Wer {name} in die Augen schaut, trinkt.', false],
  ['{name} trinkt, Gläser hoch: alle anderen trinken mit!', true],
  ['{name} imitiert ein Tier, die anderen raten. Wer zuerst richtig liegt, verteilt zwei Schlücke.', false],
  ['{name} erzählt die peinlichste Geschichte der Woche oder trinkt zwei Schlücke.', true],
  ['{name} wählt einen Trinkpartner: bis zum Spielende trinkt ihr immer zusammen.', false],
  ['Alle, die kleiner sind als {name}, trinken.', false],
  ['{name} singt den Refrain des letzten gehörten Songs oder trinkt.', true],
  ['{name} darf ein Getränk für jemand anderen mischen (in Maßen!).', false],
  ['{name} trinkt einen Schluck auf das Geburtstagskind!', true],
  ['{name} macht ein Kompliment an jeden in der Runde. Zögert {name}: trinken.', true],
  ['Wasserpause! {name} holt allen ein Glas Wasser.', false],
  ['{name} liest die letzte gesendete Nachricht laut vor oder trinkt zwei Schlücke.', true],
  ['{name} zeigt das fünftletzte Foto in der Galerie oder trinkt zwei Schlücke.', true],
  ['{name} verrät den letzten Schwarm oder trinkt drei Schlücke.', true],
  ['Die Runde stellt {name} eine Frage: ehrlich antworten oder zwei Schlücke trinken.', true],
];

// Fester Kennwert je Text, damit gespielte Fragen über ein Neuladen hinweg gleich bleiben.
function kennung(text) {
  let h = 2166136261;
  for (let i = 0; i < text.length; i++) h = Math.imul(h ^ text.charCodeAt(i), 16777619);
  return `m-${(h >>> 0).toString(36)}`;
}

export const MITGELIEFERT = [
  ...WER.map((text) => ({ typ: 'vote', text })),
  ...SCHAETZEN.map(([text, antwort]) => ({ typ: 'estimate', text, antwort })),
  ...SORTIEREN.map(([text, reihenfolge]) => ({ typ: 'ordering', text, reihenfolge })),
  ...EREIGNISSE.map(([text, strafe]) => ({ typ: 'event', text, strafe })),
].map((f) => ({ ...f, id: kennung(f.typ + f.text) }));
