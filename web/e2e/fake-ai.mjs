/* A local stand-in for the AI service. It answers by simple rules, so tests need no key and no network. */
import { createServer } from "node:http";

const IDS = ["legal", "policy", "resolution", "tone", "privacy", "integrity"];
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
let calls = 0;

createServer(async (req, res) => {
  if (req.method === "GET") return res.end(String(calls));
  let body = "";
  for await (const part of req) body += part;
  calls++;
  const { messages, response_format } = JSON.parse(body);
  const user = messages[1].content;
  const german = messages[0].content.includes("in German");
  const send = (status, answer) =>
    res.writeHead(status, { "content-type": "application/json" }).end(JSON.stringify({ choices: [{ message: { content: JSON.stringify(answer) } }] }));
  if (user.includes("AUSFALL")) return send(500, {});
  await wait(user.includes("LANGSAM") ? 8_000 : 250);
  if ("reply" in response_format.json_schema.schema.properties) {
    const mail = user.match(/\[E-Mail [A-Z]\]/)?.[0];
    if (user.includes("ERFINDE")) return send(200, { reply: "Sie bekommen 25 € Gutschein bis zum 24.12." });
    return send(200, { reply: `Guten Tag! Sie können innerhalb von 14 Tagen nach Erhalt widerrufen. Ich brauche dafür Ihre [Bestellnummer].${mail ? ` Das Etikett geht an ${mail}.` : ""}` });
  }
  const turns = JSON.parse(user.slice(user.indexOf("\n[", user.indexOf("<<<CHAT-")), user.lastIndexOf("]\nCHAT-") + 1));
  const scores = Object.fromEntries(IDS.map((id) => [id, { finding: german ? "Hier ist nichts aufgefallen." : "Nothing stood out here.", evidence: [], level: 4 }]));
  scores.legal.notes = [];
  const find = (text) => turns.find((t) => t.role === "agent" && t.text.includes(text));
  const wrong = find("7 Tage");
  if (wrong) scores.legal = { finding: german ? "Der Support nennt 7 Tage. Richtig sind 14 Tage ab Erhalt." : "Support says 7 days. Correct is 14 days from receipt.", evidence: [{ turn: wrong.index, quote: "nur 7 Tage" }], level: 1, notes: [1] };
  const rude = find("Lesen hilft");
  if (rude) scores.tone = { finding: german ? "Der Satz ist herablassend." : "The sentence is condescending.", evidence: [{ turn: rude.index, quote: "Lesen hilft manchmal" }], level: 2 };
  if (find("UNBELEGT")) scores.tone = { finding: german ? "Der Ton wirkt grob." : "The tone seems harsh.", evidence: [{ turn: 1, quote: "Das hat niemand geschrieben." }], level: 1 };
  send(200, scores);
}).listen(Number(process.env.PORT ?? 3139), "127.0.0.1");
