"use client";
import { ChevronRight } from "lucide-react";
import type { ReactNode } from "react";
import { APPS, SOURCE } from "@/lib/apps";
import { useLang } from "./lang";

/** Reading pages keep the frame: their sections stand where the chat list is. */
export function Doc({ title, sections, children }: { title: string; sections: { id: string; name: string }[]; children: ReactNode }) {
  const { t } = useLang();
  return (
    <>
      <nav className="list doc-nav" aria-label={t("Abschnitte", "Sections")}>
        <div className="head">
          <h2>{title}</h2>
        </div>
        <ul>
          {sections.map((s) => (
            <li key={s.id}>
              <a href={`#${s.id}`}>
                {s.name} <ChevronRight aria-hidden="true" />
              </a>
            </li>
          ))}
        </ul>
      </nav>
      <main id="main" tabIndex={-1} className="doc">
        <div>
          {children}
          <footer>
            <p>Built by Jayanth Balaji Uppu</p>
            <ul>
              <li>
                <a href={SOURCE}>{t("Quellcode", "Source code")}</a>
              </li>
              <li>
                <a href="/privacy">{t("Datenschutz", "Privacy")}</a>
              </li>
              {APPS.map(([name, url]) => (
                <li key={url}>
                  <a href={url}>{name}</a>
                </li>
              ))}
            </ul>
          </footer>
        </div>
      </main>
    </>
  );
}
