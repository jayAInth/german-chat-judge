import { expect, test } from "vitest";
import { mask, unmask } from "../lib/chat/mask";

const run = (text: string, facts = "") => mask({ facts, turns: [{ role: "customer", text }] });

test.each([
  ["Mail an jana.muster+x@post.example, danke", "Mail an [E-Mail A], danke"],
  ["DE89 3704 0044 0532 0130 00 ist meine IBAN", "[IBAN A] ist meine IBAN"],
  ["IBAN DE89370400440532013000.", "IBAN [IBAN A]."],
  ["Rufen Sie 0171 2345678 an", "Rufen Sie [Telefon A] an"],
  ["Tel. +49 (0)30 / 123 45-67", "Tel. [Telefon A]"],
  ["Bestellnummer: 48213", "Bestellnummer: [Nummer A]"],
  ["meine Bestellung 48213 fehlt", "meine Bestellung [Nummer A] fehlt"],
  ["Bestellung Nr. KR-48213-2 fehlt", "Bestellung Nr. [Nummer A] fehlt"],
  ["die Kundennummer lautet 48213", "die Kundennummer lautet [Nummer A]"],
  ["Es ist KR-48213", "Es ist [Nummer A]"],
  ["4711234567", "[Nummer A]"],
])("hides %s", (text, expected) => {
  expect(run(text).chat.turns[0]!.text).toBe(expected);
});
test.each([
  "Bestellt am 02.11.2026, geliefert am 10.11.2026 um 14:30 Uhr",
  "Der Betrag ist 1.079,00 € und der Versand 4,90 €",
  "Die Bestellung ab 60 € ist 2026 frei. 14 Tage, § 355 BGB",
  "Bestellung vom 12. März 2026",
  "Größe 42, 2-4 Werktage, 100 % Baumwolle",
])("leaves dates, prices and periods alone: %s", (text) => {
  expect(run(text)).toMatchObject({ found: [], chat: { turns: [{ text }] } });
});
test("one value has one name in chat and facts, and comes back in the reply", () => {
  const { chat, found } = run("Bestellung 48213 und Bestellung 48377", "Bestellung 48213: Jacke. a@b.example");
  expect(chat.turns[0]!.text).toBe("Bestellung [Nummer A] und Bestellung [Nummer B]");
  expect(chat.facts).toBe("Bestellung [Nummer A]: Jacke. [E-Mail A]");
  expect(unmask("Zu [Nummer B]: [E-Mail A] [Name]", found)).toBe("Zu 48377: a@b.example [Name]");
});
