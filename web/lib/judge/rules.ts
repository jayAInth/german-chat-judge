import raw from "@/data/rules.json";

export type Criterion = {
  id: string;
  name: string;
  question: string;
  weight: number;
  critical: boolean;
  levels: Record<string, string>;
};
type Rules = {
  rubric: { id: string; version: string; fail_at_or_below: number; references: string[]; criteria: Criterion[] };
  min_quote_chars: number;
  needs_facts: string[];
  judge_system: string;
  web_addition: string;
  reply_system: string;
  legal_notes: { cite: string[]; de: string; en: string }[];
};

/** Written by scripts/export_web.py from the same files the Python tool reads. */
export const rules: Rules = raw;
export const { rubric } = rules;
