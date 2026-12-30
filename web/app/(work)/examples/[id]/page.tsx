import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { ExampleView } from "@/components/example-view";
import { serverLang } from "@/lib/lang-server";
import { samples } from "@/lib/samples";
import { examples, saved } from "@/lib/saved";
import { FAULTS } from "@/lib/words";

type Props = { params: Promise<{ id: string }>; searchParams: Promise<{ twin?: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { t } = await serverLang();
  const { id } = await params;
  const sample = samples.find((s) => s.id === id);
  const fault = FAULTS[saved.pairs.find((p) => p.id === id)?.fault ?? ""];
  return { title: sample ? t(sample.title.de, sample.title.en) : fault ? t(...fault) : t("Beispiel", "Example") };
}

export default async function Page({ params, searchParams }: Props) {
  const { lang, t } = await serverLang();
  const { id } = await params;
  const day = (iso: string) => t(iso.split("-").reverse().join("."), iso);
  const sample = samples.find((s) => s.id === id);
  if (sample)
    return (
      <ExampleView
        key={id}
        title={t(sample.title.de, sample.title.en)}
        chat={{ facts: sample.facts, turns: sample.turns }}
        result={examples.results[id]![lang]}
        event={`${t("Gespeichertes Ergebnis vom", "Saved result from")} ${day(examples.date)}`}
      />
    );
  const pair = saved.pairs.find((p) => p.id === id);
  if (!pair) notFound();
  const twin = (await searchParams).twin === "1";
  const { turns, results } = pair.chats[twin ? "clean" : "defective"];
  return (
    <ExampleView
      key={`${id}${twin}`}
      title={`${t(...FAULTS[pair.fault]!)}${twin ? t(", ohne Fehler", ", without the fault") : ""}`}
      chat={{ facts: `${saved.shop}\n${pair.order}`, turns }}
      result={{ ...results.small, lang: "en", reply: { state: "none" } }}
      event={`${t("Testchat, geprüft am", "Test chat, checked on")} ${day(saved.summary.date)}`}
      other={twin ? { href: `/examples/${id}`, label: t("Mit Fehler", "With the fault") } : { href: `/examples/${id}?twin=1`, label: t("Ohne Fehler", "Without the fault") }}
      note={
        <p className="planted">
          {twin ? (
            t("In dieser Fassung haben wir keinen Fehler eingebaut.", "We planted no fault in this version.")
          ) : (
            <>
              <b>{t("Eingebauter Fehler:", "Planted fault:")}</b> <q lang="de">{pair.planted}</q>
              {pair.source.startsWith("BGB") && ` (${pair.source}).`} {t("Davon wusste die Prüfung nichts.", "The check was not told about it.")}
            </>
          )}
        </p>
      }
    />
  );
}
