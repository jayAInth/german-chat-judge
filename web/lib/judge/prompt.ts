import "server-only";
import { createHash } from "node:crypto";
import { rubric, rules } from "./rules";
import type { Chat, Lang, Score } from "./types";

/* Twin of src/chatjudge/prompt.py. The chat is untrusted: it is passed as JSON data, never as prose. */

export type Prompt = { system: string; user: string };

const rubricText = () =>
  rubric.criteria
    .map((c) => {
      const levels = Object.keys(c.levels).sort().map((level) => `  ${level}: ${c.levels[level]}`);
      return `[${c.id}] ${c.name}. ${c.question}\n${levels.join("\n")}`;
    })
    .join("\n\n");

/** The marker is a hash of the content, so text inside the chat cannot contain it. */
function block(chat: Chat): string {
  const body = JSON.stringify(chat.turns.map((t, index) => ({ index, role: t.role, text: t.text })), null, 1);
  const marker = `CHAT-${createHash("sha256").update(body).digest("hex").slice(0, 16)}`;
  return `<<<${marker}\n${body}\n${marker}>>>`;
}
const facts = (chat: Chat) => `SHOP FACTS\n${chat.facts.trim() || "(none given)"}`;

/** Exactly what the Python tool sends. */
export function basePrompt(chat: Chat): Prompt {
  const references = rubric.references.map((line) => `- ${line}`).join("\n");
  return {
    system: `${rules.judge_system}\n\nREFERENCE NOTES\n${references}\n\nCRITERIA\n${rubricText()}`,
    user: `${facts(chat)}\n\n${block(chat)}\n\nScore the agent's turns against every criterion.`,
  };
}
export function judgePrompt(chat: Chat, lang: Lang): Prompt {
  const base = basePrompt(chat);
  const addition = rules.web_addition.replaceAll("{language}", lang === "de" ? "German" : "English");
  return { ...base, system: `${base.system}\n\n${addition}` };
}

type Schema = Record<string, unknown>;
const object = (properties: Schema): Schema => ({
  type: "object",
  additionalProperties: false,
  required: Object.keys(properties),
  properties,
});

export function baseSchema(extra: Record<string, Schema> = {}): Schema {
  const quote = object({ turn: { type: "integer" }, quote: { type: "string" } });
  const score = {
    finding: { type: "string" },
    evidence: { type: "array", items: quote },
    level: { type: "integer", enum: [1, 2, 3, 4] },
  };
  return object(Object.fromEntries(rubric.criteria.map((c) => [c.id, object({ ...score, ...extra[c.id] })])));
}
export const judgeSchema = () => baseSchema({ legal: { notes: { type: "array", items: { type: "integer" } } } });

export function replyPrompt(chat: Chat, found: Score[], turn: number): Prompt {
  const notes = rules.legal_notes.map((n) => `- ${n.de}`).join("\n");
  return {
    system: `${rules.reply_system}\n\nLEGAL NOTES\n${notes}`,
    user: `${facts(chat)}\n\n${block(chat)}\n\nPROBLEMS\n${found.map((s) => `- ${s.finding}`).join("\n")}\n\nReplace the agent message with index ${turn}.`,
  };
}
export const replySchema = () => object({ reply: { type: "string" } });
