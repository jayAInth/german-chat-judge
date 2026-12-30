import type { Chat, CheckResult } from "../judge/types";

/* Finished checks, kept in this browser only. What was replaced before sending is not kept at all. */

export type Kept = { id: string; name?: string; at: number; sent: Chat; result: CheckResult };
const KEY = "chats";
const MOST = 100;

export function readHistory(storage: Pick<Storage, "getItem">): Kept[] {
  try {
    const all: unknown = JSON.parse(storage.getItem(KEY) ?? "[]");
    return Array.isArray(all) ? all.filter(usable) : [];
  } catch {
    return [];
  }
}
/** False if the browser refuses, for example because its storage is full or switched off. */
export function writeHistory(storage: Pick<Storage, "setItem" | "removeItem">, all: Kept[]): boolean {
  try {
    if (!all.length) storage.removeItem(KEY);
    else storage.setItem(KEY, JSON.stringify(all.slice(0, MOST)));
    return true;
  } catch {
    return false;
  }
}
/** Older or damaged entries are left out instead of breaking the page. */
function usable(x: unknown): x is Kept {
  const k = x as Partial<Kept> | null;
  return (
    typeof k?.id === "string" &&
    typeof k.at === "number" &&
    typeof k.sent?.facts === "string" &&
    Array.isArray(k.sent.turns) &&
    k.sent.turns.every((t) => typeof t?.text === "string") &&
    Array.isArray(k.result?.scores) &&
    k.result.scores.every((s) => Array.isArray(s?.evidence)) &&
    typeof k.result.reply?.state === "string"
  );
}
