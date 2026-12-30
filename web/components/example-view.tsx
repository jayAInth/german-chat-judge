"use client";
import { ArrowLeftRight } from "lucide-react";
import Link from "next/link";
import type { ReactNode } from "react";
import type { Chat, CheckResult } from "@/lib/judge/types";
import { Checked } from "./checked";
import { useLang } from "./lang";
import { useStore } from "./store";
import { usePlace } from "./view";

/** A saved result with its own address, shown exactly like one of the visitor's checks. */
export function ExampleView({ title, chat, result, event, note, other }: { title: string; chat: Chat; result: CheckResult; event: string; note?: ReactNode; other?: { href: string; label: string } }) {
  const { t } = useLang();
  const { create } = useStore();
  const { side, router } = usePlace();
  return (
    <div className="stage" data-screen={side ? "side" : "center"}>
      <Checked
        title={title}
        sub={t("Beispiel, erfunden", "Example, invented")}
        chat={chat}
        result={result}
        event={event}
        note={note}
        extra={
          other && (
            <Link className="btn" href={other.href} replace>
              <ArrowLeftRight aria-hidden="true" /> <span>{other.label}</span>
            </Link>
          )
        }
        onEdit={() => router.push(`/?chat=${create(chat)}`)}
        editLabel={t("Selbst probieren", "Try it yourself")}
        onBack={() => router.push("/examples")}
      />
    </div>
  );
}
