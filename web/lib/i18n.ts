import type { Lang } from "./judge/types";

/** Both languages stand next to each other in the code, so neither can be forgotten. */
export type T = <A>(de: A, en: A) => A;
export const pick = (lang: Lang): T => (de, en) => (lang === "de" ? de : en);

export const LANG_COOKIE = "lang";

/** A saved choice first, then the browser's first language. German only if the browser prefers it. */
export function chooseLang(cookie: string | undefined, accept: string | null): Lang {
  if (cookie === "de" || cookie === "en") return cookie;
  return /^\s*de\b/i.test(accept ?? "") ? "de" : "en";
}
