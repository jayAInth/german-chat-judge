export type Role = "customer" | "agent";
export type Turn = { role: Role; text: string };
export type Chat = { facts: string; turns: Turn[] };
export type Lang = "de" | "en";
export type Status = "pass" | "fail" | "unverified" | "unchecked";
export type Verdict = "pass" | "fail" | "review";

/** Offsets count characters (code points) of the message, as in the Python tool. */
export type Evidence = { turn: number; quote: string; verified: boolean; start: number | null; end: number | null };
export type Score = {
  id: string;
  level: number;
  status: Status;
  finding: string;
  evidence: Evidence[];
  /** Positions in `legal_notes`, only for the criterion "legal". */
  notes?: number[];
};
export type Judged = { overall: number; verdict: Verdict; scores: Score[] };

export type Reply =
  | { state: "ok"; turn: number; text: string }
  | { state: "withheld"; turn: number; found: string[] }
  | { state: "failed" }
  | { state: "none" };
export type CheckResult = Judged & { lang: Lang; reply: Reply };
