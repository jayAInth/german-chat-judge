"use client";
import { ArrowDownUp, ChevronDown, Download, Ellipsis, PanelLeft, Search, SquarePen, Trash2, X } from "lucide-react";
import { Dialog } from "radix-ui";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { type ReactNode, useMemo, useState } from "react";
import { toCsv } from "@/lib/chat/export";
import { unmask } from "@/lib/chat/mask";
import { subject } from "@/lib/chat/subject";
import type { Lang, Verdict } from "@/lib/judge/types";
import { samples } from "@/lib/samples";
import { FAULTS } from "@/lib/words";
import { useLang } from "./lang";
import { type Conversation, isEmpty, preview, useStore } from "./store";
import { download, IconButton, MenuButton, Points } from "./ui";
import { usePlace, useView } from "./view";

export type Row = { id: string; title: string; text: string; verdict: Verdict; overall: number };
export type ListData = { samples: Record<Lang, { id: string; verdict: Verdict; overall: number }[]>; tests: (Row & { fault: string })[] };

export function titleOf(c: Conversation, t: <A>(de: A, en: A) => A): string {
  if (c.name) return c.name;
  const turns = c.state === "done" ? c.sent.turns : preview(c).turns;
  const first = turns.find((x) => x.role === "customer") ?? turns[0];
  return first?.text.trim() ? subject(first.text) : t("Neuer Chat", "New chat");
}
export const when = (at: number, lang: Lang) => {
  const d = new Date(at);
  return d.toDateString() === new Date().toDateString()
    ? d.toLocaleTimeString(lang, { hour: "2-digit", minute: "2-digit" })
    : d.toLocaleDateString(lang === "de" ? "de" : "en-GB", { day: "2-digit", month: "2-digit" });
};

type Filter = "all" | Verdict;

export function List({ data }: { data: ListData }) {
  const { t, lang } = useLang();
  const { all, drafts, loaded, active, remove, create, blank } = useStore();
  const { toggle } = useView();
  const { chat, example, go, router } = usePlace();
  const path = usePathname();
  const inbox = path === "/";
  const [query, setQuery] = useState("");
  const [filter, setFilter] = useState<Filter>("all");
  const [sort, setSort] = useState<"new" | "low">("new");
  const [asking, setAsking] = useState(false);

  const finished = useMemo(
    () => samples.map((s, i): Row => ({ id: s.id, title: t(s.title.de, s.title.en), text: s.teaser, ...pickResult(data.samples[lang][i]!) })),
    [data, lang, t],
  );
  const q = query.trim().toLowerCase();
  const fits = (r: { title: string; text: string; verdict?: Verdict }) =>
    (filter === "all" || r.verdict === filter) && (!q || `${r.title} ${r.text}`.toLowerCase().includes(q));
  const order = <R extends { overall?: number; at?: number }>(rows: R[]) =>
    [...rows].sort((a, b) => (sort === "low" ? (a.overall ?? 9) - (b.overall ?? 9) : (b.at ?? 0) - (a.at ?? 0)));

  const own = all
    .filter((c) => c.state === "done" || !isEmpty(c))
    .map((c) => {
      const turns = c.state === "done" ? c.sent.turns : preview(c).turns;
      return {
        c,
        title: titleOf(c, t),
        text: [...turns].reverse().find((x) => x.role === "agent")?.text ?? turns.at(-1)?.text ?? "",
        at: c.at,
        verdict: c.state === "done" ? c.result.verdict : undefined,
        overall: c.state === "done" ? c.result.overall : undefined,
      };
    });
  const done = all.filter((c) => c.state === "done");
  const mine = order(own.filter(fits));
  const shownSamples = order(finished.filter(fits));
  const tests = data.tests.filter(fits);
  const pool = inbox ? [...own, ...finished] : [...finished, ...data.tests];
  const filters: [Filter, string][] = [
    ["all", t("Alle", "All")],
    ["fail", t("Probleme", "Problems")],
    ["review", t("Selbst ansehen", "Look yourself")],
    ["pass", t("In Ordnung", "Fine")],
  ];
  const countOf = (f: Filter) => pool.filter((r) => f === "all" || r.verdict === f).length;
  const startNew = () => {
    const free = blank && isEmpty(blank) ? blank.id : create();
    if (inbox) go({ chat: free, example: null, view: null });
    else router.push(`/?chat=${free}`);
  };
  const saveAll = () =>
    download(
      t("chat-pruefungen.csv", "chat-checks.csv"),
      toCsv(done.map((c) => ({ name: titleOf(c, t), chat: c.sent, result: c.result, reply: c.result.reply.state === "ok" ? unmask(c.result.reply.text, c.found) : undefined })), lang, t),
    );
  const nothing = !mine.length && !shownSamples.length && (inbox || !tests.length);

  return (
    <section className="list" aria-label={inbox ? t("Posteingang", "Inbox") : t("Beispiele", "Examples")}>
      <div className="head">
        <IconButton icon={PanelLeft} label={t("Liste einklappen", "Collapse list")} onClick={() => toggle("list")} className="desk" />
        <h1>{inbox ? t("Posteingang", "Inbox") : t("Beispiele", "Examples")}</h1>
        <button type="button" className="btn new" onClick={startNew} title={t("Neuer Chat", "New chat")}>
          <SquarePen aria-hidden="true" /> <span>{t("Neuer Chat", "New chat")}</span>
        </button>
      </div>
      <div className="tools">
        <label className="search">
          <Search aria-hidden="true" />
          <input type="search" value={query} onChange={(e) => setQuery(e.target.value)} placeholder={t("Suchen", "Search")} aria-label={t("Chats durchsuchen", "Search chats")} />
          {query && (
            <button type="button" aria-label={t("Suche leeren", "Clear search")} onClick={() => setQuery("")}>
              <X />
            </button>
          )}
        </label>
        <div className="sorts">
          <MenuButton
            align="start"
            trigger={
              <button type="button" className="pill" aria-label={`${t("Filter", "Filter")}: ${filters.find(([f]) => f === filter)![1]}`}>
                {countOf(filter)} {filters.find(([f]) => f === filter)![1]} <ChevronDown aria-hidden="true" />
              </button>
            }
            items={filters.map(([f, label]) => ({ key: f, label, note: String(countOf(f)), checked: filter === f, act: () => setFilter(f) }))}
          />
          <MenuButton
            trigger={
              <button type="button" className="pill" aria-label={`${t("Reihenfolge", "Order")}: ${sort === "new" ? t("Neueste", "Newest") : t("Schlechteste", "Worst")}`}>
                {sort === "new" ? t("Neueste", "Newest") : t("Schlechteste", "Worst")} <ArrowDownUp aria-hidden="true" />
              </button>
            }
            items={[
              { key: "new", label: t("Neueste zuerst", "Newest first"), checked: sort === "new", act: () => setSort("new") },
              { key: "low", label: t("Schlechteste zuerst", "Worst first"), checked: sort === "low", act: () => setSort("low") },
            ]}
          />
          {inbox && done.length > 0 && (
            <MenuButton
              trigger={
                <button type="button" className="icon-btn" aria-label={t("Alle Prüfungen", "All checks")} title={t("Alle Prüfungen", "All checks")}>
                  <Ellipsis />
                </button>
              }
              items={[
                { key: "csv", icon: Download, label: t("Alle als CSV laden", "Download all as CSV"), act: saveAll },
                { key: "del", icon: Trash2, label: t("Alle löschen", "Delete all"), danger: true, disabled: Boolean(active), act: () => setAsking(true) },
              ]}
            />
          )}
        </div>
      </div>
      <div className="rows">
        {inbox && !loaded && <Skeleton />}
        {inbox && loaded && own.length === 0 && !q && filter === "all" && (
          <p className="none">{t("Ihre Prüfungen erscheinen hier. Sie bleiben nur in diesem Browser.", "Your checks appear here. They stay in this browser only.")}</p>
        )}
        {inbox && mine.length > 0 && (
          <Group title={t("Ihre Chats", "Your chats")} count={mine.length}>
            {mine.map(({ c, title, text, at }) => (
              <li key={c.id}>
                <a
                  href={`/?chat=${c.id}`}
                  className="row"
                  aria-current={chat === c.id ? "true" : undefined}
                  onClick={(e) => {
                    if (e.metaKey || e.ctrlKey || e.shiftKey) return;
                    e.preventDefault();
                    go({ chat: c.id, example: null, view: null });
                  }}
                >
                  <Avatar verdict={c.state === "done" ? c.result.verdict : undefined} text={title} />
                  <b>{title}</b>
                  {c.state === "done" ? <Points value={c.result.overall} verdict={c.result.verdict} /> : <StateTag c={c} />}
                  <span className="text">{text}</span>
                  <time dateTime={new Date(at).toISOString()}>{at ? when(at, lang) : ""}</time>
                </a>
              </li>
            ))}
          </Group>
        )}
        {shownSamples.length > 0 && (
          <Group title={t("Fertige Beispiele", "Finished examples")} count={shownSamples.length}>
            {shownSamples.map((r) => (
              <ExampleRow
                key={r.id}
                row={r}
                href={inbox ? `/?example=${r.id}` : `/examples/${r.id}`}
                current={inbox ? example === r.id : path === `/examples/${r.id}`}
                open={inbox ? () => go({ example: r.id, chat: null, view: null }) : undefined}
              />
            ))}
          </Group>
        )}
        {!inbox &&
          Object.entries(FAULTS).map(([fault, name]) => {
            const rows = order(tests.filter((r) => r.fault === fault));
            return (
              rows.length > 0 && (
                <Group key={fault} title={`${t("Test", "Test")}: ${t(...name)}`} count={rows.length}>
                  {rows.map((r) => (
                    <ExampleRow key={r.id} row={r} href={`/examples/${r.id}`} current={path === `/examples/${r.id}`} test />
                  ))}
                </Group>
              )
            );
          })}
        {nothing && (q || filter !== "all") && (
          <div className="none">
            <p>{t("Kein Chat passt dazu.", "No chat matches.")}</p>
            <button type="button" className="btn" onClick={() => (setQuery(""), setFilter("all"))}>
              {t("Alle zeigen", "Show all")}
            </button>
          </div>
        )}
      </div>
      <Dialog.Root open={asking} onOpenChange={setAsking}>
        <Dialog.Portal>
          <Dialog.Overlay className="veil" />
          <Dialog.Content className="dialog">
            <Dialog.Title>{t("Alle Ihre Prüfungen löschen?", "Delete all your checks?")}</Dialog.Title>
            <Dialog.Description>
              {t(`${done.length} Prüfungen werden aus diesem Browser gelöscht. Beispiele bleiben.`, `${done.length} checks will be deleted from this browser. Examples stay.`)}
            </Dialog.Description>
            <div>
              <Dialog.Close className="btn">{t("Abbrechen", "Cancel")}</Dialog.Close>
              <button
                type="button"
                className="btn red"
                onClick={() => {
                  remove(done.map((c) => c.id));
                  setAsking(false);
                  if (inbox && done.some((c) => c.id === chat)) go({ chat: null, view: null }, "replace");
                }}
              >
                {t("Löschen", "Delete")}
              </button>
            </div>
          </Dialog.Content>
        </Dialog.Portal>
      </Dialog.Root>
      {drafts.length > 1 && inbox && active && <p className="sr" role="status">{t("Prüfungen laufen", "Checks are running")}</p>}
    </section>
  );
}

const pickResult = ({ verdict, overall }: { verdict: Verdict; overall: number }) => ({ verdict, overall });

function Group({ title, count, children }: { title: string; count: number; children: ReactNode }) {
  return (
    <section aria-label={title}>
      <h2>
        {title} <span>{count}</span>
      </h2>
      <ul>{children}</ul>
    </section>
  );
}

function ExampleRow({ row, href, current, open, test }: { row: Row; href: string; current: boolean; test?: boolean; open?: () => void }) {
  const { t, lang } = useLang();
  return (
    <li>
      <Link
        href={href}
        prefetch={false}
        className="row"
        aria-current={current ? "true" : undefined}
        onClick={(e) => {
          if (!open || e.metaKey || e.ctrlKey || e.shiftKey) return;
          e.preventDefault();
          open();
        }}
      >
        <Avatar verdict={row.verdict} text={row.title} />
        <b lang={test || lang === "de" ? "de" : undefined}>{row.title}</b>
        <Points value={row.overall} verdict={row.verdict} />
        <span className="text" lang="de">
          {row.text}
        </span>
        <span className="tag">{test ? "Test" : t("Beispiel", "Example")}</span>
      </Link>
    </li>
  );
}

/** First letter with the result as a dot. The points beside it say the same with an icon and words. */
function Avatar({ verdict, text }: { verdict?: Verdict; text: string }) {
  const letter = /\p{L}/u.exec(text)?.[0].toUpperCase() ?? "?";
  return (
    <span className={`avatar c${letter.charCodeAt(0) % 6}`} aria-hidden="true">
      {letter}
      {verdict && <i className={verdict} />}
    </span>
  );
}

function StateTag({ c }: { c: Conversation }) {
  const { t } = useLang();
  if (c.state === "running") return <span className="tag live">{t("läuft", "running")}</span>;
  if (c.state === "waiting") return <span className="tag">{t("wartet", "waiting")}</span>;
  if (c.state === "draft" && c.error?.field === "run") return <span className="tag bad">{t("nicht geprüft", "not checked")}</span>;
  return <span className="tag">{t("Entwurf", "Draft")}</span>;
}

const Skeleton = () => (
  <ul aria-hidden="true">
    {[0, 1].map((i) => (
      <li key={i} className="row bones">
        <span className="avatar" />
        <b />
        <span className="text" />
      </li>
    ))}
  </ul>
);
