/**
 * Runs the live check on the invented samples and saves the answers the website shows as examples.
 * npm run examples
 */
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { checkChat } from "../lib/judge/check";
import type { CheckResult, Lang } from "../lib/judge/types";
import { modelFor } from "../lib/live/llm";
import { samples } from "../lib/samples";

type Saved = { date: string; model: string; results: Record<string, Partial<Record<Lang, CheckResult>>> };
const file = new URL("../data/examples.json", import.meta.url);
const saved: Saved = existsSync(file) ? JSON.parse(readFileSync(file, "utf8")) : { date: "", model: "", results: {} };
const wanted = process.argv.slice(2);
for (const { id, facts, turns } of samples) {
  for (const lang of ["de", "en"] as const) {
    if (wanted.length ? !wanted.some((w) => w === id || w === `${id}:${lang}`) : saved.results[id]?.[lang]) continue;
    const start = Date.now();
    const result = await checkChat({ lang, facts, turns }, { step: () => {}, signal: new AbortController().signal });
    (saved.results[id] ??= {})[lang] = result;
    saved.date = new Date().toISOString().slice(0, 10);
    // An endpoint may use a short name. EXAMPLES_MODEL is the full name to show.
    saved.model = process.env.EXAMPLES_MODEL || modelFor()!;
    writeFileSync(file, `${JSON.stringify(saved, null, 1)}\n`);
    console.log(id, lang, result.verdict, `reply: ${result.reply.state}`, `${Math.round((Date.now() - start) / 1000)} s`);
  }
}
