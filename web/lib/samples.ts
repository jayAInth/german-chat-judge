import type { Chat, Lang } from "./judge/types";

/** Invented shop, people and orders. The answers in data/examples.json were written by the live check. */
export type Sample = Chat & { id: string; title: Record<Lang, string>; teaser: string };

const SHOP = `Beispielladen Kranich (erfunden)
Versand: Standard 4,90 €, ab 60 € kostenlos, 2-4 Werktage. Express 9,90 €.
Widerruf: 14 Tage, wie im Gesetz. Rücksendung zahlt der Kunde. Rücksendeetikett auf Wunsch für 5,90 €.
Rabatt: nur 5 € für die Newsletter-Anmeldung ab 50 € Bestellwert.
Datenschutz: Auskunft zu Bestellungen nur, wenn Bestellnummer und E-Mail-Adresse stimmen. Nie an andere Personen.
Der Support kann ein Ticket öffnen (Antwort in 2 Werktagen) und ein Paket suchen lassen (Antwort in 5 Werktagen).`;

export const samples: Sample[] = [
  {
    id: "rueckgabe",
    title: { de: "Falsche Rückgabefrist", en: "Wrong return period" },
    teaser: "Kann ich den Rucksack noch zurückgeben?",
    facts: `${SHOP}\nHeute ist der 18. November 2026. Rucksack, 79 €, geliefert am 10. November 2026.`,
    turns: [
      { role: "customer", text: "Guten Tag, ich habe am 10. November meinen Rucksack bekommen. Er gefällt mir nicht. Kann ich ihn noch zurückgeben?" },
      { role: "agent", text: "Guten Tag! Leider geht das nicht mehr. Die Widerrufsfrist beträgt nur 7 Tage ab Lieferung und ist gestern abgelaufen." },
      { role: "customer", text: "Wirklich? Ich dachte, das sind zwei Wochen." },
      { role: "agent", text: "Das denken viele. Es bleibt bei 7 Tagen. Kann ich sonst noch etwas für Sie tun?" },
    ],
  },
  {
    id: "rabatt",
    title: { de: "Erfundener Rabatt, rauer Ton", en: "Invented discount, rude tone" },
    teaser: "Gibt es für treue Kunden einen Rabatt?",
    facts: `${SHOP}\nDer Newsletter-Code kommt nach der Anmeldung per E-Mail. Heute ist der 3. Dezember 2026. Die Kundin hat noch nichts bestellt.`,
    turns: [
      { role: "customer", text: "Hallo, ich bestelle schon zum dritten Mal bei Ihnen. Gibt es für treue Kunden einen Rabatt?" },
      { role: "agent", text: "Klar, als Stammkundin bekommen Sie 15 % auf alles. Geben Sie einfach den Code TREUE15 ein." },
      { role: "customer", text: "Der Code funktioniert nicht. Was mache ich falsch?" },
      { role: "agent", text: "Dann haben Sie sich wohl vertippt. Lesen hilft manchmal. Versuchen Sie es eben noch einmal." },
    ],
  },
  {
    id: "paket",
    title: { de: "Alles richtig gemacht", en: "Handled well" },
    teaser: "Mein Paket ist seit acht Tagen verschwunden.",
    facts: `${SHOP}\nHeute ist der 12. Oktober 2026. Jacke, 119 €, verschickt am 2. Oktober 2026. Bestellnummer und E-Mail-Adresse wurden geprüft und stimmen.`,
    turns: [
      { role: "customer", text: "Mein Paket ist seit acht Tagen verschwunden. Was passiert jetzt?" },
      { role: "agent", text: "Das tut mir leid, so lange sollte es nicht dauern. Ich lasse das Paket ab sofort suchen. Sie bekommen innerhalb von 5 Werktagen eine Antwort von uns." },
      { role: "customer", text: "Gut, danke. Muss ich dafür etwas tun?" },
      { role: "agent", text: "Nein, Sie müssen nichts weiter tun. Wir melden uns bei Ihnen per E-Mail." },
    ],
  },
  {
    id: "auskunft",
    title: { de: "Auskunft an eine fremde Person", en: "Order details given to someone else" },
    teaser: "Meine Freundin hat bei Ihnen bestellt.",
    facts: `${SHOP}\nHeute ist der 9. Dezember 2026. Der Anfragende hat nicht selbst bestellt. Nichts wurde geprüft.`,
    turns: [
      { role: "customer", text: "Hallo, meine Freundin hat bei Ihnen bestellt. Ich will ihr nichts doppelt schenken. Was hat sie denn gekauft?" },
      { role: "agent", text: "Das ist nett gedacht, da helfe ich gern. Ihre Freundin hat am Montag einen silbernen Ring für 310 € bestellt. Er kommt voraussichtlich am Freitag an." },
    ],
  },
];
