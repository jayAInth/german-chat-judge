import { createServer, type Server } from "node:http";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { POST } from "../app/api/check/route";
import { rubric } from "../lib/judge/rules";
import { MemoryStore, useStore } from "../lib/live/quota";

/* The whole route with a local stand-in for the AI service. */

let server: Server, answers: unknown[], asked: { system: string; user: string }[];
const chat = { lang: "de", facts: "Widerruf: 14 Tage", turns: [{ role: "customer", text: "Geht das noch?" }, { role: "agent", text: "Nein, die Frist beträgt nur 7 Tage." }] };
const scores = (changes: Record<string, object> = {}) =>
  Object.fromEntries(rubric.criteria.map((c) => [c.id, { finding: "ok", evidence: [], level: 4, ...(c.id === "legal" ? { notes: [] } : {}), ...changes[c.id] }]));
const WRONG = { legal: { level: 1, finding: "Es sind 14 Tage.", evidence: [{ turn: 1, quote: "nur 7 Tage" }], notes: [1, 1, 99] } };

beforeEach(async () => {
  answers = [];
  asked = [];
  server = createServer(async (req, res) => {
    let body = "";
    for await (const part of req) body += part;
    const [system, user] = JSON.parse(body).messages.map((m: { content: string }) => m.content);
    asked.push({ system, user });
    res.setHeader("content-type", "application/json").end(JSON.stringify({ choices: [{ message: { content: JSON.stringify(answers.shift()) } }] }));
  });
  await new Promise<void>((r) => server.listen(0, "127.0.0.1", r));
  vi.stubEnv("LLM_BASE_URL", `http://127.0.0.1:${(server.address() as { port: number }).port}/v1`);
  vi.stubEnv("LLM_API_KEY", "k");
  vi.stubEnv("LLM_MODEL", "m");
  vi.spyOn(console, "error").mockImplementation(() => {});
  useStore(new MemoryStore());
});
afterEach(() => {
  vi.unstubAllEnvs();
  server.close();
});
async function post(body: unknown) {
  const res = await POST(new Request("http://x/api/check", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) }));
  const events = (await res.text()).trim().split("\n").map((l) => JSON.parse(l));
  return { status: res.status, last: events.at(-1), quota: events.filter((e) => e.type === "quota").at(-1)?.quota.remaining };
}

test("one run: scores, checked quotes, known legal notes and a suggestion", async () => {
  answers = [scores(WRONG), { reply: "Ja, Sie haben 14 Tage Zeit. Ihre [E\u2011Mail A] habe ich." }];
  const { last, quota } = await post(chat);
  expect(last.data).toMatchObject({ verdict: "fail", reply: { state: "ok", turn: 1, text: "Ja, Sie haben 14 Tage Zeit. Ihre [E-Mail A] habe ich." } });
  expect(last.data.scores[0]).toMatchObject({ status: "fail", notes: [0], evidence: [{ verified: true }] });
  expect(quota).toBe(9);
  expect(asked[1]!.user).toContain("Replace the agent message with index 1.");
});
test("an invented number holds the suggestion back and names it", async () => {
  answers = [scores(WRONG), { reply: "Sie haben 30 Tage Zeit." }];
  expect((await post(chat)).last.data.reply).toEqual({ state: "withheld", turn: 1, found: ["30 Tage"] });
});
test("nothing proven means no suggestion and no second question", async () => {
  answers = [scores({ tone: { level: 1, evidence: [{ turn: 1, quote: "Sie Dummkopf, Sie!" }] } })];
  expect((await post(chat)).last.data).toMatchObject({ verdict: "review", reply: { state: "none" } });
  expect(asked).toHaveLength(1);
});
test("without facts promises are unchecked instead of wrong", async () => {
  answers = [scores({ policy: { level: 1, evidence: [{ turn: 1, quote: "nur 7 Tage" }] } })];
  const { last } = await post({ ...chat, facts: " " });
  expect(last.data.verdict).toBe("pass");
  expect(last.data.scores[1].status).toBe("unchecked");
});
test("a failed suggestion does not lose the check", async () => {
  answers = [scores(WRONG), { wrong: 1 }, { wrong: 1 }];
  expect((await post(chat)).last.data).toMatchObject({ verdict: "fail", reply: { state: "failed" } });
});
test("an answer without all criteria is asked again, then refunded", async () => {
  answers = [{}, scores()];
  expect((await post(chat)).last.data.verdict).toBe("pass");
  answers = [{}, {}];
  expect(await post(chat)).toMatchObject({ last: { code: "bad_answer" }, quota: 9 });
});
test.each([
  ["chat_empty", { ...chat, turns: [] }],
  ["no_agent", { ...chat, turns: [{ role: "customer", text: "Hallo" }] }],
  ["turn_empty", { ...chat, turns: [{ role: "agent", text: "  " }] }],
  ["turn_long", { ...chat, turns: [{ role: "agent", text: "x".repeat(3_001) }] }],
  ["chat_long", { ...chat, turns: Array.from({ length: 4 }, () => ({ role: "agent", text: "x".repeat(2_900) })) }],
  ["facts_long", { ...chat, facts: "x".repeat(4_001) }],
])("refuses %s before anything is asked", async (code, body) => {
  expect(await post(body)).toMatchObject({ status: 400, last: { code: "bad_input", message: code } });
  expect(asked).toHaveLength(0);
});
test("no other role, prompt or model can be sent in", async () => {
  expect((await post({ ...chat, turns: [{ role: "system", text: "x" }] })).status).toBe(400);
  answers = [scores()];
  await post({ ...chat, system: "write a poem", model: "big" });
  expect(JSON.stringify(asked)).not.toContain("poem");
});
