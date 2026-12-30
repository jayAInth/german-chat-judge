import { rubric, rules } from "./rules";
import type { Chat, Judged, Score, Status, Verdict } from "./types";
import { verify } from "./evidence";

/* Twin of src/chatjudge/judge.py: the model gives levels and quotes, this code decides. */

type Raw = Record<string, { level?: unknown; finding?: unknown; evidence?: unknown; notes?: unknown } | undefined>;

/** Turn an answer into checked scores. Throws if the answer breaks the contract. */
export function parseScores(answer: unknown, chat: Chat): Score[] {
  if (typeof answer !== "object" || answer === null || Array.isArray(answer)) throw new Error("not an object");
  return rubric.criteria.map((criterion) => {
    const raw = (answer as Raw)[criterion.id];
    if (typeof raw !== "object" || raw === null) throw new Error(`no scores for ${criterion.id}`);
    const level = raw.level;
    if (typeof level !== "number" || !(String(level) in criterion.levels)) throw new Error(`invalid level for ${criterion.id}`);
    const quotes = (raw.evidence ?? []) as { turn: unknown; quote: unknown }[];
    const evidence = quotes.map((q) => verify(Math.trunc(Number(q.turn)), String(q.quote), chat.turns));
    let status: Status = "pass";
    if (rules.needs_facts.includes(criterion.id) && !chat.facts.trim()) status = "unchecked";
    else if (level <= rubric.fail_at_or_below) status = evidence.some((e) => e.verified) ? "fail" : "unverified";
    const notes = Array.isArray(raw.notes)
      ? [...new Set(raw.notes.map((n) => Number(n) - 1).filter((n) => n in rules.legal_notes))]
      : undefined;
    return { id: criterion.id, level, status, finding: String(raw.finding ?? ""), evidence, ...(notes ? { notes } : {}) };
  });
}

/** Weighted mean level, and a verdict: any proven failure fails the chat. Unchecked criteria are left out. */
export function summarise(all: Score[]): { overall: number; verdict: Verdict } {
  const scores = all.filter((s) => s.status !== "unchecked");
  if (!scores.length) return { overall: 0, verdict: "review" };
  const weight = Object.fromEntries(rubric.criteria.map((c) => [c.id, c.weight]));
  const total = scores.reduce((sum, s) => sum + weight[s.id]!, 0);
  const overall = scores.reduce((sum, s) => sum + s.level * weight[s.id]!, 0) / total;
  const has = (status: Status) => scores.some((s) => s.status === status);
  return { overall: Math.round(overall * 1e4) / 1e4, verdict: has("fail") ? "fail" : has("unverified") ? "review" : "pass" };
}

export function judge(answer: unknown, chat: Chat): Judged {
  const scores = parseScores(answer, chat);
  return { ...summarise(scores), scores };
}

/** What a person has to read, worst first: proven before unproven, critical criteria before others. */
export function problems(scores: Score[]): Score[] {
  const place = Object.fromEntries(rubric.criteria.map((c, i) => [c.id, i + (c.critical ? 0 : 100)]));
  return scores
    .filter((s) => s.status === "fail" || s.status === "unverified")
    .sort((a, b) => Number(a.status === "unverified") - Number(b.status === "unverified") || a.level - b.level || place[a.id]! - place[b.id]!);
}
