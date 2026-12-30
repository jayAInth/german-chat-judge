"use client";
import { createContext, type ReactNode, useCallback, useContext, useEffect, useRef, useState } from "react";
import { type Kept, readHistory, writeHistory } from "@/lib/chat/history";
import { type Found, mask } from "@/lib/chat/mask";
import { type ReadChat, readChats } from "@/lib/chat/parse";
import { LIMITS } from "@/lib/judge/limits";
import type { Chat, CheckResult, Lang, Role } from "@/lib/judge/types";
import type { Quota } from "@/lib/live/quota";
import { type StepView, useLive } from "@/lib/live/use-live";
import { useLang } from "./lang";

/* Every chat of the visitor: drafts in memory, finished checks also in this browser's storage. */

export type EditTurn = { key: string; role: Role; text: string; speaker?: string };
type Base = { id: string; name?: string; at: number };
export type Draft = Base & {
  state: "draft" | "waiting" | "running";
  /** Text in the box at the bottom. Without messages it is the whole chat, otherwise the next message. */
  raw: string;
  writer: Role;
  turns: EditTurn[];
  facts: string;
  unsure: boolean;
  error?: { field: "chat" | "facts" | "run"; code: string };
  sent?: Chat;
  found: Found[];
};
export type Done = Base & { state: "done"; sent: Chat; result: CheckResult; found: Found[]; original?: { turns: EditTurn[]; facts: string } };
export type Conversation = Draft | Done;

const newId = () => (globalThis.crypto?.randomUUID?.() ?? String(Math.random()).slice(2)).slice(0, 8);
let count = 0;
export const newTurn = (role: Role, text = "", speaker?: string): EditTurn => ({ key: `t${++count}`, role, text, speaker });
const draft = (part: Partial<Draft> = {}): Draft => ({ id: newId(), at: Date.now(), state: "draft", raw: "", writer: "customer", turns: [], facts: "", unsure: false, found: [], ...part });
const fromRead = (c: ReadChat, facts: string): Partial<Draft> => ({
  name: c.name,
  turns: c.turns.map((t) => newTurn(t.role, t.text, t.speaker)),
  facts: c.facts ?? facts,
  unsure: c.unsure,
  raw: "",
});
export const isEmpty = (d: Draft) => !d.raw.trim() && !d.turns.some((t) => t.text.trim());
const toChat = (d: Draft): Chat => ({ facts: d.facts.trim(), turns: d.turns.map((t) => ({ role: t.role, text: t.text.trim() })) });
/** What the draft says so far, also while it is still plain text. */
export const preview = (d: Draft): Chat => (d.turns.length ? toChat(d) : { facts: d.facts.trim(), turns: d.raw.trim() ? [{ role: "customer", text: d.raw }] : [] });

/** What the server would refuse, found before a check is used up. */
export function findProblem({ turns, facts }: Chat): Draft["error"] {
  const bad = (code: string) => ({ field: "chat" as const, code });
  if (!turns.length) return bad("chat_empty");
  if (turns.some((t) => !t.text)) return bad("turn_empty");
  if (!turns.some((t) => t.role === "agent")) return bad("no_agent");
  if (turns.some((t) => t.text.length > LIMITS.turn)) return bad("turn_long");
  if (turns.length > LIMITS.turns || turns.reduce((n, t) => n + t.text.length, 0) > LIMITS.chat) return bad("chat_long");
  return facts.length > LIMITS.facts ? { field: "facts", code: "facts_long" } : undefined;
}
/** Errors that every following chat would hit too. */
const FATAL = /^(?:limit_|not_configured|forbidden)/;

type State = {
  all: Conversation[];
  drafts: Draft[];
  blank: Draft;
  loaded: boolean;
  update: (id: string, change: Partial<Draft>) => void;
  /** Puts read chats in place of a draft. Returns the id of the first one. */
  load: (chats: ReadChat[], into: string) => string | null;
  create: (from?: { turns: { role: Role; text: string; speaker?: string }[]; facts: string }) => string;
  remove: (ids: string[]) => void;
  undo?: () => void;
  masking: boolean;
  setMasking: (on: boolean) => void;
  steps: StepView[];
  active?: string;
  progress: { at: number; of: number };
  /** Returns the id to show. */
  start: (current: string) => string;
  stop: () => void;
  quota?: Quota;
  live?: { ready: boolean; message?: string };
  notSaved: boolean;
};
const Context = createContext<State | null>(null);
export const useStore = () => useContext(Context)!;

export function StoreProvider({ children }: { children: ReactNode }) {
  const { lang } = useLang();
  const live = useLive<CheckResult>("/api/check");
  const [all, setAll] = useState<Conversation[]>(() => [{ ...draft(), id: "neu", at: 0 }]);
  const [loaded, setLoaded] = useState(false);
  const [masking, setMasking] = useState(true);
  const [run, setRun] = useState<{ id: string; queue: string[]; lang: Lang; of: number } | null>(null);
  const [removed, setRemoved] = useState<Conversation[]>([]);
  const [notSaved, setNotSaved] = useState(false);
  const now = useRef(all);
  now.current = all;

  useEffect(() => {
    const read = () => {
      const kept = readHistory(localStorage).map((k): Done => ({ ...k, state: "done", found: [] }));
      setAll((old) => {
        const mine = new Map(old.map((c) => [c.id, c]));
        return [...old.filter((c) => c.state !== "done"), ...kept.map((k) => (mine.get(k.id) as Done | undefined) ?? k)];
      });
    };
    read();
    // The page arrives from the server with a fixed name for the empty draft. Every visit needs its own.
    setAll((old) => old.map((c) => (c.id === "neu" ? { ...c, id: newId() } : c)));
    setLoaded(true);
    // Another tab checked or deleted something.
    const sync = (e: StorageEvent) => (e.key === null || e.key === "chats") && read();
    addEventListener("storage", sync);
    return () => removeEventListener("storage", sync);
  }, []);
  const save = useCallback((next: Conversation[]) => {
    const kept = next.filter((c): c is Done => c.state === "done").sort((a, b) => b.at - a.at);
    setNotSaved(!writeHistory(localStorage, kept.map(({ id, name, at, sent, result }): Kept => ({ id, name, at, sent, result }))));
  }, []);

  const change = useCallback((ids: string[], f: (d: Draft) => Conversation) => {
    setAll((old) => (now.current = old.map((c) => (ids.includes(c.id) && c.state !== "done" ? f(c) : c))));
  }, []);
  const { run: send, status, result, error } = live;
  const go = useCallback(
    (id: string, queue: string[], language: Lang, of: number, sent: Chat) => {
      setRun({ id, queue, lang: language, of });
      change([id], (d) => ({ ...d, state: "running" }));
      void send({ lang: language, ...sent });
    },
    [change, send],
  );

  // One request at a time. When it ends, note how, then send the next chat.
  useEffect(() => {
    if (!run || status === "running") return;
    if (status === "idle" && error?.code !== "cancelled") return;
    const code = status === "done" ? "" : (error?.code ?? "internal");
    const back = (c: string) => (d: Draft): Draft => ({ ...d, state: "draft", error: { field: "run", code: c } });
    if (status === "done" && result) {
      const next = now.current.map((c): Conversation =>
        c.id === run.id && c.state !== "done"
          ? { id: c.id, name: c.name, at: Date.now(), state: "done", sent: c.sent!, found: c.found, result, original: { turns: c.turns, facts: c.facts } }
          : c,
      );
      now.current = next;
      setAll(next);
      save(next);
    } else change([run.id], back(code));
    const [next, ...rest] = run.queue;
    if (next && !(code === "cancelled" || FATAL.test(code))) return go(next, rest, run.lang, run.of, (now.current.find((c) => c.id === next) as Draft).sent!);
    change(run.queue, code === "cancelled" ? (d) => ({ ...d, state: "draft" }) : back(code));
    setRun(null);
  }, [status, result, error, run, change, go, save]);

  const drafts = all.filter((c): c is Draft => c.state !== "done");
  const unsaved = drafts.some((d) => !isEmpty(d));
  useEffect(() => {
    if (!unsaved) return;
    const warn = (e: BeforeUnloadEvent) => e.preventDefault();
    addEventListener("beforeunload", warn);
    return () => removeEventListener("beforeunload", warn);
  }, [unsaved]);
  useEffect(() => {
    if (!removed.length) return;
    const timer = setTimeout(() => setRemoved([]), 8_000);
    return () => clearTimeout(timer);
  }, [removed]);

  // There is always one empty draft to write into. It appears in the list once it has text.
  const free = drafts.find((d) => isEmpty(d));
  useEffect(() => {
    if (!free) setAll((old) => (old.some((c) => c.state !== "done" && isEmpty(c)) ? old : [draft(), ...old]));
  }, [free]);
  const blank = free ?? drafts[0]!;

  const load: State["load"] = (chats, into) => {
    const target = drafts.find((d) => d.id === into);
    if (!chats.length || !target) return null;
    const others = drafts.filter((d) => d.id !== into && !isEmpty(d)).length;
    const fits = chats.slice(0, Math.max(1, LIMITS.chats - others));
    const made = fits.map((c, i) => draft({ ...fromRead(c, target.facts), ...(i ? {} : { id: into }) }));
    if (fits.length < chats.length) made[0]!.error = { field: "chat", code: "too_many" };
    setAll((old) => old.flatMap((c) => (c.id === into ? made : [c])));
    return into;
  };

  const start: State["start"] = (current) => {
    if (run) return current;
    const written = drafts.filter((d) => !isEmpty(d) || (d.id === current && drafts.every(isEmpty)));
    const guessed = new Set<string>();
    // Typed text becomes messages first. If that needed a guess, the visitor sees it before anything is sent.
    const ready = written.flatMap((d): Draft[] => {
      const clean = { ...d, error: undefined };
      if (!d.raw.trim()) return [clean];
      if (d.turns.length) return [{ ...clean, raw: "", turns: [...d.turns, newTurn(d.writer, d.raw.trim())] }];
      return readChats(d.raw).map((c, i) => {
        const made = draft({ ...fromRead(c, d.facts), ...(i ? {} : { id: d.id }) });
        if (c.unsure) guessed.add(made.id);
        return made;
      });
    });
    const unread = written.find((d) => !ready.some((r) => r.id === d.id));
    let stop: { id: string; error: NonNullable<Draft["error"]> } | undefined;
    if (unread) stop = { id: unread.id, error: { field: "chat", code: "unreadable" } };
    for (const d of ready) {
      const error = stop ? undefined : findProblem(toChat(d));
      if (error) stop = { id: d.id, error };
    }
    if (!stop && ready.length > LIMITS.chats) stop = { id: current, error: { field: "chat", code: "too_many_ready" } };
    if (!stop && guessed.size) stop = { id: [...guessed][0]!, error: { field: "chat", code: "check_roles" } };
    if (!stop && live.quota && live.quota.remaining > 0 && ready.length > live.quota.remaining) stop = { id: current, error: { field: "run", code: "not_enough" } };

    const prepared = ready.map((d): Draft => {
      if (stop) return stop.id === d.id ? { ...d, error: stop.error } : d;
      const chat = toChat(d);
      const masked = masking ? mask(chat) : { chat, found: [] };
      return { ...d, state: "waiting", sent: masked.chat, found: masked.found };
    });
    if (unread) prepared.push({ ...unread, error: stop!.error });
    const known = new Set(all.map((c) => c.id));
    const next = [...prepared.filter((d) => !known.has(d.id)), ...all.map((c) => prepared.find((p) => p.id === c.id) ?? c)];
    now.current = next;
    setAll(next);
    if (stop) return stop.id;
    // The chat on screen goes first.
    const ids = prepared.map((d) => d.id).sort((a, b) => Number(b === current) - Number(a === current));
    go(ids[0]!, ids.slice(1), lang, ids.length, prepared.find((d) => d.id === ids[0])!.sent!);
    return ids[0]!;
  };

  const value: State = {
    all,
    drafts,
    blank,
    loaded,
    update: (id, part) => change([id], (d) => ({ ...d, error: undefined, ...part })),
    load,
    create: (from) => {
      const made = draft(from ? { facts: from.facts, turns: from.turns.map((t) => newTurn(t.role, t.text, t.speaker)) } : {});
      setAll((old) => [made, ...old]);
      return made.id;
    },
    remove: (ids) => {
      const gone = all.filter((c) => ids.includes(c.id));
      const next = all.filter((c) => !ids.includes(c.id));
      setRemoved(gone);
      setAll(next);
      save(next);
    },
    undo: removed.length
      ? () => {
          const next = [...all, ...removed];
          setRemoved([]);
          setAll(next);
          save(next);
        }
      : undefined,
    masking,
    setMasking,
    steps: live.steps,
    active: run?.id,
    progress: { at: run ? run.of - run.queue.length : 0, of: run?.of ?? 0 },
    start,
    stop: live.stop,
    quota: live.quota,
    live: live.live,
    notSaved,
  };
  return <Context value={value}>{children}</Context>;
}
