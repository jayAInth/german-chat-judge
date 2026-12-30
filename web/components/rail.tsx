"use client";
import { BookOpen, Ellipsis, FlaskConical, Inbox, Languages, Monitor, Moon, Sun } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { APPS, SOURCE } from "@/lib/apps";
import { useLang } from "./lang";
import { useStore } from "./store";
import { type Theme, useTheme } from "./theme";
import { MenuButton, Tip } from "./ui";

/** Narrow icon rail on the left, a tab bar at the bottom on phones. */
export function Rail() {
  const { lang, t, setLang } = useLang();
  const { theme, setTheme } = useTheme();
  const { active } = useStore();
  const path = usePathname();
  const pages = [
    ["/", t("Posteingang", "Inbox"), Inbox],
    ["/examples", t("Beispiele", "Examples"), FlaskConical],
    ["/how-it-works", t("So funktioniert es", "How it works"), BookOpen],
  ] as const;
  const here = (href: string) => (href === "/" ? path === "/" : path.startsWith(href));
  const themes: [Theme, string, typeof Sun][] = [
    ["light", t("Hell", "Light"), Sun],
    ["dark", t("Dunkel", "Dark"), Moon],
    ["system", t("Wie das Gerät", "Match device"), Monitor],
  ];
  const ThemeIcon = themes.find(([id]) => id === theme)![2];
  return (
    <header className="rail">
      <Link href="/" className="mark" aria-label="German Chat Judge">
        <svg viewBox="0 0 32 32" aria-hidden="true">
          <path d="M8 3h16a6 6 0 0 1 6 6v9a6 6 0 0 1-6 6H14l-7 5v-5.200A6 6 0 0 1 2 18V9a6 6 0 0 1 6-6z" fill="currentColor" />
          <path d="m10 13.500 4 4 8-8" fill="none" stroke="var(--rail)" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      </Link>
      <nav aria-label={t("Bereiche", "Areas")}>
        {pages.map(([href, name, Icon]) => (
          <Tip key={href} text={name} side="right">
            <Link href={href} aria-current={here(href) ? "page" : undefined}>
              <Icon aria-hidden="true" />
              <span>{name}</span>
              {href === "/" && active && !here("/") && <i className="busy" role="status" aria-label={t("Eine Prüfung läuft", "A check is running")} />}
            </Link>
          </Tip>
        ))}
      </nav>
      <div className="rail-foot">
        <MenuButton
          side="right"
          trigger={
            <button type="button" className="rail-btn wide" aria-label={t("Sprache", "Language")} title={t("Sprache", "Language")}>
              <Languages />
            </button>
          }
          items={[
            { key: "de", label: "Deutsch", checked: lang === "de", act: () => setLang("de") },
            { key: "en", label: "English", checked: lang === "en", act: () => setLang("en") },
          ]}
        />
        <MenuButton
          side="right"
          trigger={
            <button type="button" className="rail-btn wide" aria-label={t("Hell oder dunkel", "Light or dark")} title={t("Hell oder dunkel", "Light or dark")}>
              <ThemeIcon />
            </button>
          }
          items={themes.map(([id, label, icon]) => ({ key: id, label, icon, checked: theme === id, act: () => setTheme(id) }))}
        />
        <MenuButton
          side="right"
          trigger={
            <button type="button" className="rail-btn" aria-label={t("Mehr", "More")} title={t("Mehr", "More")}>
              <Ellipsis />
              <span>{t("Mehr", "More")}</span>
            </button>
          }
          items={[
            { head: "Built by Jayanth Balaji Uppu" },
            { key: "source", label: t("Quellcode", "Source code"), href: SOURCE },
            { key: "privacy", label: t("Datenschutz", "Privacy"), href: "/privacy" },
            "line",
            { head: t("Sprache", "Language") },
            { key: "de", label: "Deutsch", checked: lang === "de", act: () => setLang("de") },
            { key: "en", label: "English", checked: lang === "en", act: () => setLang("en") },
            { head: t("Hell oder dunkel", "Light or dark") },
            ...themes.map(([id, label, icon]) => ({ key: id, label, icon, checked: theme === id, act: () => setTheme(id) })),
            "line",
            { head: t("Weitere Apps", "Other apps") },
            ...APPS.map(([name, href]) => ({ key: href, label: name, href })),
          ]}
        />
      </div>
    </header>
  );
}
