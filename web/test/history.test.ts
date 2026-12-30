import { expect, test } from "vitest";
import { type Kept, readHistory, writeHistory } from "../lib/chat/history";
import { subject } from "../lib/chat/subject";

const store = (text: string | null = null) => {
  let value = text;
  return { getItem: () => value, setItem: (_: string, v: string) => void (value = v), removeItem: () => void (value = null) };
};
const kept = (id: string): Kept => ({
  id,
  at: 1,
  sent: { facts: "", turns: [{ role: "agent", text: "Hallo." }] },
  result: { overall: 4, verdict: "pass", scores: [], lang: "de", reply: { state: "none" } },
});

test("keeps finished checks, at most 100, and leaves nothing behind when all are deleted", () => {
  const s = store();
  expect(writeHistory(s, Array.from({ length: 120 }, (_, i) => kept(`c${i}`)))).toBe(true);
  expect(readHistory(s)).toHaveLength(100);
  expect(readHistory(s)[0]).toEqual(kept("c0"));
  writeHistory(s, []);
  expect(s.getItem()).toBeNull();
});
test("damaged storage gives the usable entries instead of an error", () => {
  expect(readHistory(store("{"))).toEqual([]);
  expect(readHistory(store('"x"'))).toEqual([]);
  expect(readHistory(store(JSON.stringify([null, { id: "a" }, { ...kept("b"), result: {} }, kept("c")]))).map((k) => k.id)).toEqual(["c"]);
});
test("a browser that refuses storage is reported", () => {
  const full = { setItem: () => { throw new Error("full"); }, removeItem: () => {} };
  expect(writeHistory(full, [kept("a")])).toBe(false);
});
test.each([
  ["Guten Tag, ich habe eine Frage zum Versand.", "Ich habe eine Frage zum Versand."],
  ["Hallo Frau Müller, wo ist mein Paket?", "Wo ist mein Paket?"],
  ["Hallo?", "Hallo?"],
  ["Hallo.", "Hallo."],
  ["Wo ist\nmein Paket?", "Wo ist mein Paket?"],
])("subject of %s", (text, expected) => {
  expect(subject(text)).toBe(expected);
});
test("a long subject is cut", () => {
  expect(subject("Wort ".repeat(40))).toHaveLength(59);
});
