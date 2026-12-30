import { FlaskConical } from "lucide-react";
import type { Metadata } from "next";
import { serverLang } from "@/lib/lang-server";

export async function generateMetadata(): Promise<Metadata> {
  const { t } = await serverLang();
  return { title: t("Beispiele", "Examples") };
}

export default async function Examples() {
  const { t } = await serverLang();
  return (
    <div className="stage" data-screen="list">
      <section className="center">
        <div className="talk start">
          <div>
            <FlaskConical aria-hidden="true" />
            <h1>{t("Ein Beispiel öffnen", "Open an example")}</h1>
            <p>
              {t(
                "Links stehen vier fertige Beispiele mit Antwortvorschlag und 30 Testchats mit einem eingebauten Fehler. Mit den Testchats haben wir gemessen, wie zuverlässig die Prüfung ist.",
                "On the left are four finished examples with a suggested reply and 30 test chats with a planted fault. We used the test chats to measure how reliable the check is.",
              )}
            </p>
            <p className="soft">{t("Shop, Personen und Chats sind erfunden.", "The shop, the people and the chats are invented.")}</p>
          </div>
        </div>
      </section>
    </div>
  );
}
