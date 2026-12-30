import Link from "next/link";
import { serverLang } from "@/lib/lang-server";

export default async function NotFound() {
  const { t } = await serverLang();
  return (
    <main id="main" className="lost">
      <h1>{t("Diese Seite gibt es nicht", "This page does not exist")}</h1>
      <p>
        <Link href="/">{t("Einen Chat prüfen", "Check a chat")}</Link>
      </p>
    </main>
  );
}
