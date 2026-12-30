import { expect, test } from "vitest";
import { readChats } from "../lib/chat/parse";

const roles = (text: string) => readChats(text)[0]?.turns.map((t) => `${t.role[0]}:${t.text}`);
const PAIR = ["c:Wo ist mein Paket?", "a:Das prüfe ich."];

test.each([
  ["simple labels", "Kunde: Wo ist mein Paket?\nAgent: Das prüfe ich."],
  ["other words", "Kundin: Wo ist mein Paket?\nSupport-Mitarbeiter: Das prüfe ich."],
  ["English labels", "Customer: Wo ist mein Paket?\nAgent: Das prüfe ich."],
  ["messenger export", "[12.03.26, 10:15:02] Kunde: Wo ist mein Paket?\n[12.03.26, 10:16:40] Lena: Das prüfe ich."],
  ["time in front", "10:15 Kunde: Wo ist mein Paket?\n10:16 Agent: Das prüfe ich."],
  ["dash after time", "12.03.26, 10:15 - Kunde: Wo ist mein Paket?\n12.03.26, 10:16 - Agent: Das prüfe ich."],
  ["time behind", "Kunde (10:15): Wo ist mein Paket?\nLena (10:16): Das prüfe ich."],
  ["name line", "Kunde 10:15\nWo ist mein Paket?\n\nLena Schulz 10:16\nDas prüfe ich."],
  ["bold labels", "**Kunde:** Wo ist mein Paket?\n**Agent:** Das prüfe ich."],
  ["windows line ends", "Kunde: Wo ist mein Paket?\r\nAgent: Das prüfe ich.\r\n"],
  ["our format", '{"id":"a","facts":"","turns":[{"role":"customer","text":"Wo ist mein Paket?"},{"role":"agent","text":"Das prüfe ich."}]}'],
  ["messages format", '{"messages":[{"role":"user","content":"Wo ist mein Paket?"},{"role":"assistant","content":"Das prüfe ich."}]}'],
  ["one message per line", '{"role":"user","content":"Wo ist mein Paket?"}\n{"role":"assistant","content":"Das prüfe ich."}'],
])("reads %s without a guess", (_, text) => {
  const [chat] = readChats(text);
  expect(chat!.turns.map((t) => `${t.role[0]}:${t.text}`)).toEqual(PAIR);
  expect(chat!.unsure).toBe(false);
});

test("names without a role are a guess, and a greeting shows who works there", () => {
  const [chat] = readChats("Lena: Hallo, wie kann ich Ihnen helfen?\nJonas: Wo ist mein Paket?\nLena: Ich schaue nach.");
  expect(chat!.turns.map((t) => t.role)).toEqual(["agent", "customer", "agent"]);
  expect(chat!.unsure).toBe(true);
});
test("several people on the support side", () => {
  const [chat] = readChats("Kunde: Hallo?\nLena: Moment.\nTom: Ich übernehme.");
  expect(chat!.turns.map((t) => t.role)).toEqual(["customer", "agent", "agent"]);
  expect(chat!.unsure).toBe(true);
});
test("lines without names alternate", () => {
  expect(roles("Wo ist mein Paket?\nDas prüfe ich.")).toEqual(PAIR);
  expect(roles("Wo ist\nmein Paket?\n\nDas prüfe ich.")).toEqual(["c:Wo ist\nmein Paket?", "a:Das prüfe ich."]);
  expect(readChats("Wo ist mein Paket?\nDas prüfe ich.")[0]!.unsure).toBe(true);
});
test("a colon inside a message does not start a new one", () => {
  expect(roles("Kunde: Zwei Dinge:\nBestellnummer: 48213\nund hier der Link: https://a.example\nAgent: Danke.")).toEqual([
    "c:Zwei Dinge:\nBestellnummer: 48213\nund hier der Link: https://a.example",
    "a:Danke.",
  ]);
});
test("several chats in one paste", () => {
  expect(readChats("Kunde: A?\nAgent: B.\n---\nKunde: C?\nAgent: D.")).toHaveLength(2);
  expect(readChats("Chat 1\nKunde: A?\nAgent: B.\n\nChat 2\nKunde: C?\nAgent: D.")).toHaveLength(2);
  const lines = '{"id":"a","facts":"F","turns":[{"role":"customer","text":"A"}]}\n{"id":"b","turns":[{"role":"agent","text":"B"}]}';
  expect(readChats(lines).map((c) => [c.name, c.facts])).toEqual([["a", "F"], ["b", undefined]]);
});
test("broken or empty input gives nothing instead of nonsense", () => {
  for (const text of ["", "  \n ", '{"turns": [', '{"a": 1}', "[]"]) expect(readChats(text)).toEqual([]);
});
test("a very long input does not hang", () => {
  const start = performance.now();
  readChats("a".repeat(100_000));
  readChats("Kunde 1 ".repeat(20_000));
  readChats("Kunde: hallo\nAgent: hi\n".repeat(5_000));
  expect(performance.now() - start).toBeLessThan(2_000);
});
