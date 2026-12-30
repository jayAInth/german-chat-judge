import "server-only";
import { cookies, headers } from "next/headers";
import { chooseLang, LANG_COOKIE, pick } from "./i18n";

export async function serverLang() {
  const lang = chooseLang((await cookies()).get(LANG_COOKIE)?.value, (await headers()).get("accept-language"));
  return { lang, t: pick(lang) };
}
