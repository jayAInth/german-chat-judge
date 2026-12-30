"use client";
import { useLang } from "@/components/lang";

export default function ErrorPage({ reset }: { reset: () => void }) {
  const { t } = useLang();
  return (
    <main id="main" className="lost">
      <h1>{t("Hier ist etwas schiefgegangen", "Something went wrong here")}</h1>
      <button type="button" className="btn blue" onClick={reset}>
        {t("Noch einmal versuchen", "Try again")}
      </button>
    </main>
  );
}
