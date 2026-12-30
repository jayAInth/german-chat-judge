"use client";
import { ArrowLeftRight, ChevronDown, ChevronRight, CircleAlert, Ellipsis, FileText, Info, MessagesSquare, Paperclip, Plus, Square, Trash2, X } from "lucide-react";
import Link from "next/link";
import { type ReactNode, useEffect, useMemo, useRef } from "react";
import { mask, unmask } from "@/lib/chat/mask";
import { readChats } from "@/lib/chat/parse";
import { LIMITS } from "@/lib/judge/limits";
import { MESSAGES } from "@/lib/live/errors";
import { samples } from "@/lib/samples";
import { errorText, roleName } from "@/lib/words";
import { Bar, Letter } from "./conversation";
import { useLang } from "./lang";
import { titleOf } from "./list";
import { SideHead } from "./review";
import { type Draft, type EditTurn, isEmpty, newTurn, preview, useStore } from "./store";
import { MenuButton } from "./ui";
import { usePlace } from "./view";

const NOTICE = new Set(["check_roles", "too_many", "cancelled"]);

export function Compose({ draft }: { draft: Draft }) {
  const { t } = useLang();
  const { drafts, update, load, start, remove, quota, live } = useStore();
  const { go } = usePlace();
  const file = useRef<HTMLInputElement>(null);
  const box = useRef<HTMLTextAreaElement>(null);
  const end = useRef<HTMLDivElement>(null);
  const busy = draft.state !== "draft";
  const { turns, error } = draft;
  const written = drafts.filter((d) => !isEmpty(d)).length;
  const many = Math.max(written, 1);
  const blocked = live && !live.ready ? (live.message === MESSAGES.limit_unavailable ? "limit_unavailable" : "not_configured") : quota?.remaining === 0 ? "limit_visitor" : "";

  useEffect(() => {
    if (error?.field === "chat") box.current?.focus();
    if (error?.field === "facts") document.getElementById("facts")?.focus();
  }, [error]);

  const set = (next: EditTurn[]) => update(draft.id, { turns: next });
  const change = (key: string, part: Partial<EditTurn>) => set(turns.map((x) => (x.key === key ? { ...x, ...part } : x)));
  const open = async (files: FileList) => {
    const picked = [...files];
    if (picked.some((f) => f.size > LIMITS.file)) return update(draft.id, { error: { field: "chat", code: "file_big" } });
    const chats = (await Promise.all(picked.map(async (f) => readChats(await f.text())))).flat();
    if (!chats.length) return update(draft.id, { error: { field: "chat", code: "unreadable" } });
    // A file never replaces a chat that is already there.
    load(isEmpty(draft) ? chats : [{ name: draft.name, turns: preview(draft).turns, facts: draft.facts, unsure: draft.unsure }, ...chats], draft.id);
    go({ chat: draft.id, example: null }, "replace");
  };
  const check = () => {
    if (busy || blocked) return;
    go({ chat: start(draft.id), example: null, view: null }, "push");
  };
  const addMessage = () => {
    if (!draft.raw.trim()) return;
    update(draft.id, { turns: [...turns, newTurn(draft.writer, draft.raw.trim())], raw: "", writer: draft.writer === "agent" ? "customer" : "agent" });
    requestAnimationFrame(() => (box.current?.focus(), end.current?.scrollIntoView({ block: "end" })));
  };

  return (
    <>
      <section className="center" aria-label={t("Neuer Chat", "New chat")}>
        <Bar
          title={isEmpty(draft) ? t("Neuer Chat", "New chat") : titleOf(draft, t)}
          sub={turns.length > 0 ? `${turns.length} ${turns.length === 1 ? t("Nachricht", "message") : t("Nachrichten", "messages")}` : undefined}
          back={() => go({ chat: null, example: null, view: null })}
          sideLabel={t("Fakten ein- oder ausblenden", "Show or hide the facts")}
        >
          {!isEmpty(draft) && !busy && (
            <MenuButton
              trigger={
                <button type="button" className="icon-btn" aria-label={t("Aktionen", "Actions")} title={t("Aktionen", "Actions")}>
                  <Ellipsis />
                </button>
              }
              items={[
                {
                  key: "text",
                  icon: FileText,
                  label: t("Als Text bearbeiten", "Edit as text"),
                  disabled: !turns.length,
                  act: () => update(draft.id, { raw: turns.map((x) => `${roleName(t, x.role)}: ${x.text}`).join("\n"), turns: [], unsure: false }),
                },
                { key: "del", icon: Trash2, label: t("Löschen", "Delete"), danger: true, act: () => (remove([draft.id]), go({ chat: null }, "replace")) },
              ]}
            />
          )}
        </Bar>
        {turns.length ? (
          <div className="talk" tabIndex={0} role="region" aria-label={t("Erkannte Nachrichten", "Messages found")}>
            <Speakers turns={turns} set={set} />
            <ol className="editing">
              {turns.map((x, i) => (
                <li key={x.key} className={x.role}>
                  <Letter role={x.role} />
                  <div className="bubble">
                    <textarea
                      lang="de"
                      readOnly={busy}
                      aria-label={t(`Nachricht ${i + 1}, ${roleName(t, x.role)}`, `Message ${i + 1}, ${roleName(t, x.role)}`)}
                      value={x.text}
                      rows={x.text.split("\n").reduce((n, line) => n + 1 + Math.floor(line.length / 52), 0)}
                      onChange={(e) => change(x.key, { text: e.target.value })}
                    />
                    {!busy && (
                      <div className="under">
                        <button
                          type="button"
                          onClick={() => change(x.key, { role: x.role === "agent" ? "customer" : "agent" })}
                          aria-label={t(`Nachricht ${i + 1} ist von: ${roleName(t, x.role)}. Wechseln`, `Message ${i + 1} is from: ${roleName(t, x.role)}. Switch`)}
                        >
                          <ArrowLeftRight aria-hidden="true" /> {roleName(t, x.role)}
                        </button>
                        <button type="button" onClick={() => set(turns.filter((y) => y.key !== x.key))} aria-label={t(`Nachricht ${i + 1} entfernen`, `Remove message ${i + 1}`)}>
                          <X aria-hidden="true" />
                        </button>
                      </div>
                    )}
                  </div>
                </li>
              ))}
            </ol>
            <div ref={end} />
          </div>
        ) : (
          <div className="talk start">
            <div>
              <MessagesSquare aria-hidden="true" />
              <h2>{t("Support-Chat prüfen", "Check a support chat")}</h2>
              <p>{t("Fügen Sie unten einen deutschen Chat ein. Sie sehen, was falsch ist, warum, und wie die Antwort besser klingt.", "Paste a German chat below. You see what is wrong, why, and what a better reply looks like.")}</p>
              <p className="soft">{t("Oder öffnen Sie ein fertiges Beispiel:", "Or open a finished example:")}</p>
              <ul>
                {samples.slice(0, 3).map((s) => (
                  <li key={s.id}>
                    <button type="button" className="chip" onClick={() => go({ example: s.id, chat: null, view: null })}>
                      {t(s.title.de, s.title.en)}
                    </button>
                  </li>
                ))}
              </ul>
            </div>
          </div>
        )}
        {busy ? (
          <Progress draft={draft} />
        ) : (
          <div className="composer">
            {(error?.field === "chat" || error?.field === "run") && (
              <p className={`message ${NOTICE.has(error.code) ? "notice" : "error"}`} role="alert" id="chat-error">
                {NOTICE.has(error.code) ? <Info aria-hidden="true" /> : <CircleAlert aria-hidden="true" />} {errorText(t, error.code)}
              </p>
            )}
            {blocked && (
              <p className="message notice" role="status">
                <Info aria-hidden="true" />
                <span>
                  {errorText(t, blocked)} <Link href="/examples">{t("Beispiele ansehen", "See the examples")}</Link>
                </span>
              </p>
            )}
            <ContextLine draft={draft} />
            <div className="dock">
              {turns.length > 0 && (
                <div className="dock-head">
                  <MenuButton
                    align="start"
                    trigger={
                      <button type="button" className="writer">
                        {roleName(t, draft.writer)} {t("schreibt", "writes")} <ChevronDown aria-hidden="true" />
                      </button>
                    }
                    items={(["customer", "agent"] as const).map((r) => ({ key: r, label: roleName(t, r), checked: draft.writer === r, act: () => update(draft.id, { writer: r }) }))}
                  />
                </div>
              )}
              <textarea
                ref={box}
                lang="de"
                rows={turns.length ? 2 : 6}
                value={draft.raw}
                aria-label={turns.length ? t("Weitere Nachricht", "Another message") : t("Der Chat", "The chat")}
                aria-invalid={error?.field === "chat" && !NOTICE.has(error.code) ? true : undefined}
                aria-describedby={error ? "chat-error" : undefined}
                placeholder={
                  turns.length
                    ? t(`Weitere Nachricht vom ${draft.writer === "agent" ? "Support" : "Kunden"} schreiben`, `Write another message from ${draft.writer === "agent" ? "support" : "the customer"}`)
                    : `${t("Chat hier einfügen, zum Beispiel so:", "Paste the chat here, for example like this:")}\n\nKunde: Kann ich den Rucksack noch zurückgeben?\nSupport: Leider nein, die Frist beträgt nur 7 Tage.`
                }
                onChange={(e) => update(draft.id, { raw: e.target.value })}
                onKeyDown={(e) => {
                  if (e.key !== "Enter" || !(e.metaKey || e.ctrlKey)) return;
                  e.preventDefault();
                  check();
                }}
                onPaste={(e) => {
                  if (draft.raw.trim()) return;
                  const chats = readChats(e.clipboardData.getData("text"));
                  if ((chats[0]?.turns.length ?? 0) < 2) return;
                  e.preventDefault();
                  if (turns.length) update(draft.id, { turns: [...turns, ...chats[0]!.turns.map((x) => newTurn(x.role, x.text, x.speaker))] });
                  else load(chats, draft.id);
                  go({ chat: draft.id, example: null }, "replace");
                }}
              />
              <div className="dock-foot">
                <button type="button" className="icon-btn" onClick={() => file.current?.click()} aria-label={t("Datei öffnen", "Open file")} title={t("Datei öffnen (Text, JSON, JSONL)", "Open file (text, JSON, JSONL)")}>
                  <Paperclip />
                </button>
                <input
                  ref={file}
                  type="file"
                  hidden
                  multiple
                  accept=".txt,.json,.jsonl,.ndjson,text/plain,application/json"
                  aria-label={t("Chat-Dateien", "Chat files")}
                  onChange={(e) => {
                    if (e.target.files?.length) void open(e.target.files);
                    e.target.value = "";
                  }}
                />
                <p className="soft">
                  {quota &&
                    quota.remaining > 0 &&
                    `${many > 1 ? t(`Das sind ${many} Prüfungen. `, `This uses ${many} checks. `) : ""}${t(`Heute noch ${quota.remaining} von ${quota.limit} kostenlos.`, `${quota.remaining} of ${quota.limit} free checks left today.`)}`}
                </p>
                {turns.length > 0 && draft.raw.trim() && (
                  <button type="button" className="btn" onClick={addMessage}>
                    <Plus aria-hidden="true" /> {t("Hinzufügen", "Add")}
                  </button>
                )}
                <button type="button" className="btn blue" onClick={check} disabled={Boolean(blocked)} title={t("Strg oder Cmd + Enter", "Ctrl or Cmd + Enter")}>
                  {many > 1 ? t(`${many} Chats prüfen`, `Check ${many} chats`) : t("Chat prüfen", "Check chat")}
                </button>
              </div>
            </div>
            <p className="legal">
              {t("Ihr Text geht an einen KI-Dienst, der die Antwort erstellt. Wir speichern ihn nicht, fertige Prüfungen bleiben nur in Ihrem Browser. Geben Sie keine persönlichen oder vertraulichen Daten ein.", "Your text goes to an AI service to create the answer. We do not store it, finished checks stay in your browser only. Do not enter personal or confidential data.")}{" "}
              <Link href="/privacy">{t("Datenschutz", "Privacy")}</Link>
            </p>
          </div>
        )}
      </section>
      <aside className="side" aria-label={t("Fakten", "Facts")}>
        <h1 className="side-title">{t("Fakten zum Chat", "Facts for this chat")}</h1>
        <div className="side-in">
          <SideHead>
            <h2>{t("Fakten zum Chat", "Facts for this chat")}</h2>
          </SideHead>
          <div className="side-body">
            <Facts draft={draft} />
          </div>
        </div>
      </aside>
    </>
  );
}

/** Phones and narrow windows: what is on the side panel, in one line above the box. */
function ContextLine({ draft }: { draft: Draft }) {
  const { t } = useLang();
  const { masking } = useStore();
  const { go } = usePlace();
  const n = useMemo(() => mask(preview(draft)).found.length, [draft]);
  return (
    <button type="button" className="context-line" onClick={() => go({ view: "side" })}>
      <span>
        <b>{draft.facts.trim() ? t("Fakten ansehen", "See the facts") : t("Fakten ergänzen", "Add facts")}</b>
        {n > 0 && ` · ${masking ? t(`${n} ersetzt vor dem Senden`, `${n} replaced before sending`) : t(`${n} bleiben sichtbar`, `${n} stay visible`)}`}
      </span>
      <ChevronRight aria-hidden="true" />
    </button>
  );
}

function Facts({ draft }: { draft: Draft }) {
  const { t } = useLang();
  const { drafts, update } = useStore();
  const error = draft.error?.field === "facts" ? draft.error.code : "";
  const others = drafts.filter((d) => d.id !== draft.id && !isEmpty(d) && d.facts !== draft.facts);
  return (
    <>
      <div className="field">
        <label htmlFor="facts">{t("Was hätte der Support wissen müssen?", "What should support have known?")}</label>
        <p id="facts-hint" className="soft">
          {t("Freiwillig. Ohne Fakten können wir Zusagen, Preise und Lieferzeiten nicht prüfen.", "Optional. Without facts we cannot check promises, prices and delivery times.")}
        </p>
        <textarea
          id="facts"
          readOnly={draft.state !== "draft"}
          value={draft.facts}
          onChange={(e) => update(draft.id, { facts: e.target.value })}
          aria-describedby={`facts-hint${error ? " facts-error" : ""}`}
          aria-invalid={error ? true : undefined}
          rows={9}
          placeholder={`${t("Zum Beispiel:", "For example:")}\nVersand 4,90 €, ab 60 € kostenlos\nWiderruf: 14 Tage\nRabatte: keine\nHeute ist der 18. November\nJacke, geliefert am 10. November`}
        />
        {error && (
          <p className="message error" id="facts-error" role="alert">
            <CircleAlert aria-hidden="true" /> {errorText(t, error)}
          </p>
        )}
        {draft.facts.trim() && others.length > 0 && (
          <button type="button" className="btn" onClick={() => others.forEach((d) => update(d.id, { facts: draft.facts }))}>
            {t("Für alle Entwürfe übernehmen", "Use for all drafts")}
          </button>
        )}
      </div>
      <Masking draft={draft} />
    </>
  );
}

function Masking({ draft }: { draft: Draft }) {
  const { t, lang } = useLang();
  const { masking, setMasking } = useStore();
  const { chat, found } = useMemo(() => mask(preview(draft)), [draft]);
  const words = {
    email: t(["E-Mail-Adresse", "E-Mail-Adressen"], ["email address", "email addresses"]),
    phone: t(["Telefonnummer", "Telefonnummern"], ["phone number", "phone numbers"]),
    iban: ["IBAN", "IBAN"],
    order: t(["Bestell- oder andere Nummer", "Bestell- oder andere Nummern"], ["order or other number", "order or other numbers"]),
  };
  const counts = (["email", "phone", "iban", "order"] as const)
    .map((kind) => ({ kind, n: found.filter((f) => f.kind === kind).length }))
    .filter((c) => c.n)
    .map((c) => `${c.n} ${words[c.kind][c.n > 1 ? 1 : 0]}`);
  const mark = (text: string): ReactNode => text.split(/(\[(?:E-Mail|Telefon|IBAN|Nummer) [A-Z]+\])/).map((part, k) => (k % 2 ? <mark key={k} title={unmask(part, found)}>{part}</mark> : part));
  return (
    <section className="masking" aria-labelledby="masking">
      <h3 id="masking">{t("Persönliche Daten", "Personal data")}</h3>
      {found.length > 0 && (
        <>
          <label className="switch">
            <span>
              {new Intl.ListFormat(lang).format(counts)} {t("vor dem Senden ersetzen", "to replace before sending")}
            </span>
            <input type="checkbox" role="switch" checked={masking} onChange={(e) => setMasking(e.target.checked)} />
          </label>
          {masking ? (
            <details>
              <summary>{t("Vorschau: das wird gesendet", "Preview: this is what will be sent")}</summary>
              <div className="preview" lang="de">
                {[...chat.turns.map((x) => x.text), chat.facts].filter(Boolean).map((text, i) => (
                  <p key={i}>{mark(text)}</p>
                ))}
              </div>
            </details>
          ) : (
            <p className="message error">
              <CircleAlert aria-hidden="true" /> {t("Diese Angaben werden so gesendet, wie sie dastehen.", "These details will be sent as they are.")}
            </p>
          )}
        </>
      )}
      <p className="soft">
        {t("Wir finden E-Mail-Adressen, Telefonnummern, IBANs und Bestellnummern. Namen und Adressen erkennen wir nicht. Entfernen Sie sie selbst.", "We find email addresses, phone numbers, IBANs and order numbers. We do not recognise names or postal addresses. Remove those yourself.")}
      </p>
    </section>
  );
}

/** One switch per name, for chats with real names or several people. */
function Speakers({ turns, set }: { turns: EditTurn[]; set: (turns: EditTurn[]) => void }) {
  const { t } = useLang();
  const names = [...new Set(turns.map((x) => x.speaker).filter((x): x is string => Boolean(x)))];
  if (names.length < 2 || names.every((n) => /^(?:kund(?:e|in)|customer|user|support|agent|assistant)$/i.test(n))) return null;
  return (
    <ul className="speakers" aria-label={t("Wer ist wer?", "Who is who?")}>
      {names.map((name) => (
        <li key={name}>
          <label>
            <span>{name}</span>
            <select value={turns.find((x) => x.speaker === name)!.role} onChange={(e) => set(turns.map((x) => (x.speaker === name ? { ...x, role: e.target.value as EditTurn["role"] } : x)))}>
              <option value="customer">{roleName(t, "customer")}</option>
              <option value="agent">{roleName(t, "agent")}</option>
            </select>
          </label>
        </li>
      ))}
    </ul>
  );
}

/** The real steps, as the server reports them. */
function Progress({ draft }: { draft: Draft }) {
  const { t } = useLang();
  const { steps, stop, progress, active } = useStore();
  const mine = active === draft.id;
  const names: Record<string, string> = {
    read: t("Chat lesen und bewerten", "Reading and judging the chat"),
    quotes: t("Zitate im Chat suchen", "Finding the quotes in the chat"),
    reply: t("Bessere Antwort schreiben und nachprüfen", "Writing and checking a better reply"),
  };
  return (
    <section className="composer">
      <div className="dock progress">
        <h2 aria-live="polite">
          {mine ? (progress.of > 1 ? t(`Chat ${progress.at} von ${progress.of} wird geprüft`, `Checking chat ${progress.at} of ${progress.of}`) : t("Der Chat wird geprüft", "Checking the chat")) : t("Wartet auf die Chats davor", "Waiting for the chats before it")}
        </h2>
        {mine && (
          <ol aria-live="polite">
            {Object.entries(names).map(([id, name]) => {
              const step = steps.find((s) => s.id === id);
              const state = step?.state ?? (id === "read" ? "active" : "waiting");
              return (
                <li key={id} className={state}>
                  <i aria-hidden="true" />
                  {name}
                  <small>
                    {state === "active" && t("läuft", "running")}
                    {state === "done" && (step?.total ? t(`${step.done} von ${step.total} gefunden`, `${step.done} of ${step.total} found`) : t("fertig", "done"))}
                    {state === "skipped" && t("nicht nötig", "not needed")}
                  </small>
                </li>
              );
            })}
          </ol>
        )}
        <button type="button" className="btn" onClick={stop}>
          <Square aria-hidden="true" /> {progress.of > 1 ? t("Alle stoppen", "Stop all") : t("Stoppen", "Stop")}
        </button>
      </div>
    </section>
  );
}
