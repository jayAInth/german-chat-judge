import type { ReactNode } from "react";
import { List, type ListData } from "@/components/list";
import { subject } from "@/lib/chat/subject";
import type { Judged } from "@/lib/judge/types";
import { samples } from "@/lib/samples";
import { examples, saved } from "@/lib/saved";

const short = ({ verdict, overall }: Judged) => ({ verdict, overall });
/** Only what a row shows. The full results stay on the server until one is opened. */
const data: ListData = {
  samples: {
    de: samples.map((s) => ({ id: s.id, ...short(examples.results[s.id]!.de) })),
    en: samples.map((s) => ({ id: s.id, ...short(examples.results[s.id]!.en) })),
  },
  tests: saved.pairs.map((p) => {
    const { turns, results } = p.chats.defective;
    return { id: p.id, fault: p.fault, title: subject(turns[0]!.text), text: turns.find((x) => x.role === "agent")!.text, ...short(results.small) };
  }),
};

export default function WorkLayout({ children }: { children: ReactNode }) {
  return (
    <main id="main" tabIndex={-1} className="work">
      <List data={data} />
      <div className="pane">{children}</div>
    </main>
  );
}
