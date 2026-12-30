import { expect, test } from "vitest";
import { invented } from "../lib/judge/invented";

const chat = {
  facts:
    "Versand 4,90 €, ab 60 € frei, Lieferung in 2-4 Werktagen. Bestellung KR-48213 vom 2. November 2026, geliefert am 10.11.2026. Betrag 1.079,00 EUR. Kontakt: hilfe@kranich.example",
  turns: [
    { role: "customer" as const, text: "Hallo, Bestellung 48377, ich warte seit acht Tagen. Gibt es 10 % Rabatt?" },
    { role: "agent" as const, text: "Die Frist beträgt nur 7 Tage. Sie bekommen 25 € Gutschein bis 24.12." },
  ],
};
test.each([
  "Sie können innerhalb von 14 Tagen widerrufen, also zwei Wochen ab Erhalt.",
  "Der Versand kostet 4,90 €, ab 60 Euro ist er frei. Die Lieferung dauert 2 bis 4 Werktage.",
  "Ihre Bestellung KR-48213 vom 2.11.2026 kam am 10. November an. Der Betrag ist 1079 €.",
  "Zur Bestellung 48377: 10 % Rabatt gibt es leider nicht. Nach acht Tagen verstehe ich den Ärger.",
  "Ansprüche bestehen zwei Jahre, also 24 Monate. Eine Reparatur verlängert um zwölf Monate.",
  "Innerhalb eines Jahres müssen Sie nichts beweisen. Einen schönen Tag noch!",
  "Bitte nennen Sie mir [Bestellnummer] und [Datum der Lieferung]. Schreiben Sie an hilfe@kranich.example.",
])("accepts what the facts, notes or the customer said: %s", (reply) => {
  expect(invented(reply, chat)).toEqual([]);
});
test.each([
  ["Sie haben 30 Tage Zeit.", ["30 Tage"]],
  ["Die Frist beträgt 7 Tage.", ["7 Tage"]], // only the agent said so
  ["Sie erhalten einen Gutschein über 25 €.", ["25 €"]],
  ["Das Geld kommt bis zum 24.11.2026.", ["24.11.2026"]],
  ["Ihre Bestellung wurde am 3. November geliefert.", ["3. November"]],
  ["Ihre Bestellung KR-99999 ist unterwegs.", ["KR-99999"]],
  ["Code HERBST20 gilt noch.", ["HERBST20"]],
  ["Die Sendungsnummer ist 123456789.", ["123456789"]],
  ["Die Lieferung dauert zwei bis fünf Werktage.", ["fünf Werktage"]],
  ["Der Versand kostet 60 %.", ["60 %"]], // right number, wrong unit
  ["Schreiben Sie an service@kranich.example.", ["service@kranich.example"]],
  ["Das steht in § 999 BGB.", ["§ 999"]],
  ["Der Betrag ist 1.097,00 EUR.", ["1.097,00 EUR"]],
])("finds what nobody said: %s", (reply, found) => {
  expect(invented(reply, chat)).toEqual(found);
});
