"use client";
import { Check, type LucideIcon } from "lucide-react";
import { DropdownMenu as Menu, Tooltip } from "radix-ui";
import { type ComponentProps, type ReactNode, useEffect, useState } from "react";
import { CircleAlert, CircleCheck, CircleHelp, CircleMinus } from "lucide-react";
import type { Status, Verdict } from "@/lib/judge/types";
import { useLang } from "./lang";

export function Tip({ text, side = "bottom", children }: { text: string; side?: "bottom" | "right" | "top"; children: ReactNode }) {
  return (
    <Tooltip.Root>
      <Tooltip.Trigger asChild>{children}</Tooltip.Trigger>
      <Tooltip.Portal>
        <Tooltip.Content className="tip" side={side} sideOffset={6} collisionPadding={8}>
          {text}
        </Tooltip.Content>
      </Tooltip.Portal>
    </Tooltip.Root>
  );
}

/** An icon without words: it always has a name for screen readers and a tooltip. */
export function IconButton({ icon: Icon, label, side, className = "", ...rest }: { icon: LucideIcon; label: string; side?: "bottom" | "right" | "top" } & ComponentProps<"button">) {
  return (
    <Tip text={label} side={side}>
      <button type="button" className={`icon-btn ${className}`} aria-label={label} {...rest}>
        <Icon />
      </button>
    </Tip>
  );
}

export type Choice = { key: string; label: ReactNode; icon?: LucideIcon; note?: string; checked?: boolean; danger?: boolean; disabled?: boolean; href?: string; act?: () => void } | "line" | { head: string };

/** One menu for everything: actions, links and choices with a tick. */
export function MenuButton({ trigger, items, align = "end", side = "bottom" }: { trigger: ReactNode; items: Choice[]; align?: "start" | "end"; side?: "bottom" | "right" | "top" }) {
  return (
    <Menu.Root modal={false}>
      <Menu.Trigger asChild>{trigger}</Menu.Trigger>
      <Menu.Portal>
        <Menu.Content className="menu" align={align} side={side} sideOffset={6} collisionPadding={8}>
          {items.map((item, i) => {
            if (item === "line") return <Menu.Separator key={i} className="menu-line" />;
            if ("head" in item)
              return (
                <Menu.Label key={i} className="menu-head">
                  {item.head}
                </Menu.Label>
              );
            const Icon = item.icon;
            const inner = (
              <>
                {Icon && <Icon />}
                <span>{item.label}</span>
                {item.note && <small>{item.note}</small>}
                {item.checked && <Check className="tick" />}
              </>
            );
            if (item.href)
              return (
                <Menu.Item key={item.key} asChild className="menu-item">
                  <a href={item.href}>{inner}</a>
                </Menu.Item>
              );
            if (item.checked !== undefined)
              return (
                <Menu.CheckboxItem key={item.key} className="menu-item" checked={item.checked} onSelect={item.act} disabled={item.disabled}>
                  {inner}
                </Menu.CheckboxItem>
              );
            return (
              <Menu.Item key={item.key} className={`menu-item${item.danger ? " danger" : ""}`} onSelect={item.act} disabled={item.disabled}>
                {inner}
              </Menu.Item>
            );
          })}
        </Menu.Content>
      </Menu.Portal>
    </Menu.Root>
  );
}

export const VERDICT_ICON: Record<Verdict, LucideIcon> = { fail: CircleAlert, review: CircleHelp, pass: CircleCheck };
export const STATUS_ICON: Record<Status, LucideIcon> = { fail: CircleAlert, unverified: CircleHelp, unchecked: CircleMinus, pass: CircleCheck };

/** Weighted mean of the levels, 1 to 4. */
export function Points({ value, verdict }: { value: number; verdict: Verdict }) {
  const { lang, t } = useLang();
  const Icon = VERDICT_ICON[verdict];
  const n = value.toLocaleString(lang, { minimumFractionDigits: 1, maximumFractionDigits: 1 });
  return (
    <span className={`points ${verdict}`}>
      <Icon aria-hidden="true" />
      <span className="sr">{{ fail: t("Probleme gefunden", "Problems found"), review: t("Selbst ansehen", "Look yourself"), pass: t("Keine Probleme", "No problems") }[verdict]}, </span>
      {n}
      <span className="sr"> {t("von 4", "of 4")}</span>
    </span>
  );
}

export function CopyButton({ text, label, className = "btn", icon: Icon }: { text: () => string; label: string; className?: string; icon?: LucideIcon }) {
  const { t } = useLang();
  const [state, set] = useState<"" | "ok" | "no">("");
  useEffect(() => {
    if (!state) return;
    const timer = setTimeout(() => set(""), 2_500);
    return () => clearTimeout(timer);
  }, [state]);
  return (
    <button type="button" className={className} onClick={() => navigator.clipboard.writeText(text()).then(() => set("ok"), () => set("no"))}>
      {state === "ok" ? <Check /> : Icon && <Icon />}
      <span aria-live="polite">{state === "ok" ? t("Kopiert", "Copied") : state === "no" ? t("Kopieren ging nicht", "Could not copy") : label}</span>
    </button>
  );
}

export function download(name: string, text: string) {
  const url = URL.createObjectURL(new Blob([text], { type: "text/csv;charset=utf-8" }));
  const link = Object.assign(document.createElement("a"), { href: url, download: name });
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 1_000);
}
