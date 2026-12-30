"use client";
import { useEffect, useRef, useState } from "react";
import type { CheckResult, Lang } from "@/lib/judge/types";
import { samples } from "@/lib/samples";
import { Checked } from "./checked";
import { Compose } from "./compose";
import { useLang } from "./lang";
import { titleOf } from "./list";
import { useStore } from "./store";
import { usePlace } from "./view";

export type Finished = Record<string, Record<Lang, CheckResult>>;

/** What the inbox shows beside the list: a draft, one of the visitor's checks, or a finished example. */
export function Inbox({ finished, date }: { finished: Finished; date: string }) {
  const { t, lang } = useLang();
  const { all, blank, create, remove, active } = useStore();
  const { chat, example, side, go } = usePlace();
  const [pinned, pin] = useState("neu");
  const wasRunning = useRef<string>(undefined);
  const [fresh, setFresh] = useState<string>();

  const kept = all.find((c) => c.id === pinned);
  const shown = all.find((c) => c.id === chat) ?? (kept && kept.state !== "done" ? kept : blank);
  // Without an address the open draft stays the same one, also when it gets its first letter.
  useEffect(() => pin(shown.id), [shown.id]);

  // When the check on screen ends, the result gets the focus. A phone moves to the review.
  useEffect(() => {
    const before = wasRunning.current;
    wasRunning.current = shown.state === "running" ? shown.id : undefined;
    if (before !== shown.id || shown.state !== "done") return;
    setFresh(shown.id);
    if (matchMedia("(max-width: 767px)").matches) go({ view: "side" });
  }, [shown, go]);

  const sample = samples.find((s) => s.id === example);
  const back = () => go({ chat: null, example: null, view: null });
  const edit = (from: Parameters<typeof create>[0]) => go({ chat: create(from), example: null, view: null });
  // The phone shows one column. The address decides which one.
  const screen = side ? "side" : chat || sample ? "center" : "list";

  if (sample && !chat)
    return (
      <div className="stage" data-screen={screen}>
        <Checked
          key={sample.id}
          title={t(sample.title.de, sample.title.en)}
          sub={t("Beispiel, erfunden", "Example, invented")}
          chat={{ facts: sample.facts, turns: sample.turns }}
          result={finished[sample.id]![lang]}
          event={t(`Gespeichertes Ergebnis vom ${date.split("-").reverse().join(".")}`, `Saved result from ${date}`)}
          onEdit={() => edit(sample)}
          editLabel={t("Selbst probieren", "Try it yourself")}
          onBack={back}
        />
      </div>
    );
  return (
    <div className="stage" data-screen={screen}>
      {shown.state === "done" ? (
        <Checked
          key={shown.id}
          title={titleOf(shown, t)}
          chat={shown.sent}
          result={shown.result}
          found={shown.found}
          event={`${t("Geprüft am", "Checked on")} ${new Date(shown.at).toLocaleString(lang === "de" ? "de" : "en-GB", { dateStyle: "medium", timeStyle: "short" })}${
            shown.found.length ? ` · ${`${shown.found.length} ${shown.found.length === 1 ? t("Angabe", "detail") : t("Angaben", "details")} ${t("vor dem Senden ersetzt", "replaced before sending")}`}` : ""
          }`}
          onEdit={() => edit(shown.original ?? shown.sent)}
          editLabel={t("Ändern und neu prüfen", "Change and check again")}
          onDelete={
            active
              ? undefined
              : () => {
                  remove([shown.id]);
                  go({ chat: null, view: null }, "replace");
                }
          }
          onBack={back}
          announce={fresh === shown.id}
        />
      ) : (
        <Compose key={shown.id} draft={shown} />
      )}
    </div>
  );
}
