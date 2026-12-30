"use client";
import { useRouter } from "next/navigation";
import { createContext, type ReactNode, useContext, useMemo, useState } from "react";
import { LANG_COOKIE, pick, type T } from "@/lib/i18n";
import type { Lang } from "@/lib/judge/types";

const Context = createContext<{ lang: Lang; t: T; setLang: (lang: Lang) => void } | null>(null);
export const useLang = () => useContext(Context)!;

export function LangProvider({ initial, children }: { initial: Lang; children: ReactNode }) {
  const [lang, set] = useState(initial);
  const router = useRouter();
  const value = useMemo(
    () => ({
      lang,
      t: pick(lang),
      setLang: (next: Lang) => {
        document.cookie = `${LANG_COOKIE}=${next}; path=/; max-age=31536000; samesite=lax`;
        document.documentElement.lang = next;
        set(next);
        router.refresh();
      },
    }),
    [lang, router],
  );
  return <Context value={value}>{children}</Context>;
}
