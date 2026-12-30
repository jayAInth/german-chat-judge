import "server-only";
import live from "@/data/examples.json";
import raw from "@/data/saved.json";
import type { CheckResult, Judged, Lang, Turn } from "./judge/types";

/* Saved output of real runs. scripts/export_web.py and scripts/save-examples.ts write these files. */

export type Rate = { hits: number; total: number; low: number; high: number };
type Trust = { date: string; chats: number; detected: Rate; by_fault: Record<string, Rate>; false_alarms: Rate; quotes: Rate; spillover: Rate };
type Shift = { chats: number; changed_verdicts: string[]; changed_levels: Rate };
type Stability = { chats: number; samples: number; same_verdict: Rate; same_level: Rate };
export type Pair = {
  id: string;
  fault: string;
  criterion: string;
  source: string;
  order: string;
  planted: string;
  chats: Record<"defective" | "clean", { turns: Turn[]; results: { small: Judged } }>;
};
type Saved = {
  models: { small: string; medium: string };
  shop: string;
  pairs: Pair[];
  versions: { id: string; v1: { result: Judged }; v2: { result: Judged } }[];
  summary: {
    date: string;
    trust: { small_all: Trust; small_half: Trust; medium_half: Trust };
    stability: { small: Stability; medium: Stability };
    bias: { order: Shift; padding: Shift; repeat_baseline: Shift; padding_chars: number };
    gate: {
      v1_v2: { chats: number; scores: { id: string; baseline: number; candidate: number; change: number; p: number; dropped: boolean }[] };
      sensitivity: { broken: number; of: number; draws: number; fail: number; review: number }[];
    };
  };
};
export const saved = raw as unknown as Saved;
export const examples = live as unknown as { date: string; model: string; results: Record<string, Record<Lang, CheckResult>> };
