// Mitgelieferte Fragen. Eigene Fragen legt der Host im Spiel an (oder Mitspieler
// reichen sie ein); die liegen nur auf dem Host-Gerät.
// Ereignisse: {name} wird durch einen zufälligen Spieler ersetzt.

const WER = [
  'Wer würde am ehesten auf der eigenen Party einschlafen?',
  'Wer würde am ehesten eine Woche ohne Handy aushalten?',
  'Wer würde am ehesten in einer Reality-Show landen?',
  'Wer würde am ehesten aus Versehen eine Gruppe auf WhatsApp verlassen?',
  'Wer würde am ehesten um 4 Uhr nachts noch Döner holen?',
  'Wer würde am ehesten bei einem Horrorfilm laut schreien?',
  'Wer würde am ehesten Millionär werden?',
  'Wer würde am ehesten seinen eigenen Geburtstag vergessen?',
  'Wer würde am ehesten mit dem Ex wieder zusammenkommen?',
  'Wer würde am ehesten auf einer Hochzeit eine Rede halten, die keiner wollte?',
  'Wer würde am ehesten im Urlaub sein Gepäck verlieren?',
  'Wer würde am ehesten eine Zombie-Apokalypse überleben?',
  'Wer würde am ehesten heimlich die letzte Pizza essen?',
  'Wer würde am ehesten beim Karaoke das Mikro nicht mehr hergeben?',
  'Wer würde am ehesten einen Streit mit einem Automaten anfangen?',
  'Wer würde am ehesten spontan ein Tattoo stechen lassen?',
  'Wer würde am ehesten beim Monopoly schummeln?',
  'Wer würde am ehesten als Erstes nach Hause gehen?',
  'Wer würde am ehesten als Letztes noch tanzen?',
  'Wer würde am ehesten eine Sprachnachricht über fünf Minuten schicken?',
  'Wer würde am ehesten bei „Wer wird Millionär“ die Millionen-Frage knacken?',
  'Wer würde am ehesten sich im eigenen Wohnort verlaufen?',
  'Wer würde am ehesten einen Fremden auf der Party umarmen?',
  'Wer würde am ehesten beim Flaschendrehen kneifen?',
  'Wer würde am ehesten einen Sonnenbrand im April bekommen?',
  'Wer würde am ehesten mit einem Promi ein Selfie ergattern?',
  'Wer würde am ehesten das Essen im Restaurant zurückgehen lassen?',
  'Wer würde am ehesten eine eigene Firma gründen?',
  'Wer würde am ehesten zu spät zur eigenen Hochzeit kommen?',
  'Wer würde am ehesten aus Langeweile den Kühlschrank aufräumen?',
  'Wer würde am ehesten einen Fallschirmsprung machen?',
  'Wer würde am ehesten heimlich Liebesfilme schauen?',
  'Wer würde am ehesten auf einem Festival das Zelt nicht wiederfinden?',
  'Wer würde am ehesten beim Spieleabend zum schlechten Verlierer werden?',
  'Wer würde am ehesten morgen früh noch genau wissen, was heute passiert ist?',
  'Wer würde am ehesten jemandem aus Versehen „Ich liebe dich“ am Telefon sagen?',
  'Wer würde am ehesten ein Haustier nach einem Essen benennen?',
  'Wer würde am ehesten in einer Bar eine Runde für alle schmeißen?',
  'Wer würde am ehesten beim Bowling in die Nachbarbahn werfen?',
  'Wer würde am ehesten heute noch eine Dummheit machen?',
];

// Nur Werte, die sicher feststehen.
const SCHAETZEN = [
  ['Wie hoch ist der Eiffelturm (mit Antennen) in Metern?', 330],
  ['Wie viele Knochen hat ein erwachsener Mensch?', 206],
  ['In welchem Jahr fiel die Berliner Mauer?', 1989],
  ['Wie viele Staaten grenzen an Deutschland?', 9],
  ['Wie hoch ist die Zugspitze in Metern?', 2962],
  ['Wie viele Tasten hat ein normales Klavier?', 88],
  ['In welchem Jahr landete Apollo 11 auf dem Mond?', 1969],
  ['Wie viele Herzen hat ein Oktopus?', 3],
  ['Wie viele Zähne hat ein Erwachsener mit Weisheitszähnen?', 32],
  ['Wie weit ist der Mond im Mittel von der Erde entfernt (in km)?', 384400],
  ['Wie viele Felder hat ein Schachbrett?', 64],
  ['Wie viele Meter ist ein Marathon lang?', 42195],
  ['In welchem Jahr wurde der Euro als Bargeld eingeführt?', 2002],
  ['Wie viele Sekunden hat ein Tag?', 86400],
  ['Wie viele Farbflächen hat ein Zauberwürfel (3×3×3) insgesamt?', 54],
  ['Wie hoch ist der Mount Everest in Metern?', 8849],
  ['In welchem Jahr kam das erste iPhone auf den Markt?', 2007],
  ['Wie viele Tore schoss Deutschland im WM-Halbfinale 2014 gegen Brasilien?', 7],
  ['Wie viele Zeichen durfte ein Tweet ursprünglich höchstens haben?', 140],
  ['Wie viele Bundesstaaten haben die USA?', 50],
  ['Wie alt wurde Johann Wolfgang von Goethe?', 82],
  ['Wie breit ist ein Fußballtor in Zentimetern?', 732],
  ['Wie viele Pokémon gab es in der ersten Generation?', 151],
  ['In welchem Jahr wurde Deutschland wiedervereinigt?', 1990],
  ['Wie viele Vereine spielen in der 1. Fußball-Bundesliga?', 18],
  ['Wie viele Beine hat eine Spinne?', 8],
  ['Wie viele Bundesländer hat Österreich?', 9],
  ['Wie viele Karten hat ein Skatblatt?', 32],
  ['In welchem Jahr sank die Titanic?', 1912],
  ['Wie viele Spieler stehen bei einem Basketballteam gleichzeitig auf dem Feld?', 5],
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
