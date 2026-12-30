import "server-only";
import { z } from "zod";
import { LiveError } from "../live/errors";
import { askJson } from "../live/llm";
import type { Step } from "../live/route";
import { invented } from "./invented";
import { judge, problems } from "./judge";
import { LIMITS } from "./limits";
import { judgePrompt, judgeSchema, replyPrompt, replySchema } from "./prompt";
import type { Chat, CheckResult, Judged, Reply, Score } from "./types";

// Messages are keys: the page shows its own text for them in the visitor's language.
export const checkInput = z
  .object({
    lang: z.enum(["de", "en"]),
    facts: z.string().max(LIMITS.facts, "facts_long"),
    turns: z
      .array(z.object({ role: z.enum(["customer", "agent"]), text: z.string().trim().min(1, "turn_empty").max(LIMITS.turn, "turn_long") }))
      .min(1, "chat_empty")
      .max(LIMITS.turns, "chat_long"),
  })
  .refine((c) => c.turns.some((t) => t.role === "agent"), { path: ["turns"], message: "no_agent" })
  .refine((c) => c.turns.reduce((n, t) => n + t.text.length, 0) <= LIMITS.chat, { path: ["turns"], message: "chat_long" });

// The host ends a request after 60 seconds.
const TOTAL_MS = 56_000;
const JUDGE_MS = 42_000;
const REPLY_MS = 24_000;

/** One run: score the chat, check the quotes, then suggest a message for the worst proven problem. */
export async function checkChat(
  { lang, ...chat }: z.infer<typeof checkInput>,
  { step, signal }: { step: Step; signal: AbortSignal },
): Promise<CheckResult> {
  const end = Date.now() + TOTAL_MS;
  step("read", "Reading the chat");
  const { data } = await askJson({
    ...judgePrompt(chat, lang),
    schema: answerFor(chat),
    jsonSchema: judgeSchema(),
    maxTokens: 6_000,
    timeoutMs: JUDGE_MS,
    signal,
  });
  step("read", "Reading the chat", "done");
  const quotes = data.scores.flatMap((s) => s.evidence);
  step("quotes", "Finding the quotes in the chat", "done", { done: quotes.filter((q) => q.verified).length, total: quotes.length });

  const proven = problems(data.scores).filter((s) => s.status === "fail");
  if (!proven.length) {
    step("reply", "Writing a better reply", "skipped");
    return { ...data, lang, reply: { state: "none" } };
  }
  step("reply", "Writing a better reply");
  const reply = await suggest(chat, proven, Math.min(REPLY_MS, end - Date.now()), signal);
  step("reply", "Writing a better reply", "done");
  return { ...data, lang, reply };
}

// Models like to write a hyphen that looks normal but breaks search, copies and "[E-Mail A]".
const plain = (text: string) => text.replace(/[\u2010\u2011]/g, "-").trim();

const answerFor = (chat: Chat) =>
  z.unknown().transform((answer, ctx): Judged => {
    try {
      const judged = judge(answer, chat);
      return { ...judged, scores: judged.scores.map((s) => ({ ...s, finding: plain(s.finding).slice(0, 700), evidence: s.evidence.slice(0, 5) })) };
    } catch {
      ctx.addIssue("The answer breaks the contract.");
      return z.NEVER;
    }
  });

/** The agent message with the worst proven problem, else the last one. */
export function target(chat: Chat, proven: Score[]): number {
  for (const s of proven) {
    const at = s.evidence.find((e) => e.verified && chat.turns[e.turn]?.role === "agent");
    if (at) return at.turn;
  }
  return chat.turns.findLastIndex((t) => t.role === "agent");
}

async function suggest(chat: Chat, proven: Score[], timeoutMs: number, signal: AbortSignal): Promise<Reply> {
  const turn = target(chat, proven);
  try {
    const { data } = await askJson({
      ...replyPrompt(chat, proven, turn),
      schema: z.object({ reply: z.string().transform(plain).pipe(z.string().min(1).max(1_500)) }),
      jsonSchema: replySchema(),
      maxTokens: 3_000,
      timeoutMs,
      signal,
    });
    const found = invented(data.reply, chat);
    return found.length ? { state: "withheld", turn, found } : { state: "ok", turn, text: data.reply };
  } catch (e) {
    // The check itself is done and useful without a suggestion. A stop by the visitor still counts as a stop.
    if (e instanceof LiveError && e.code !== "cancelled") return { state: "failed" };
    throw e;
  }
}
