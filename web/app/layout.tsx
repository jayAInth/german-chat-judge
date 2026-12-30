import "@fontsource-variable/inter/wght.css";
import "./globals.css";
import type { Metadata, Viewport } from "next";
import { cookies } from "next/headers";
import type { ReactNode } from "react";
import { LangProvider } from "@/components/lang";
import { Shell } from "@/components/shell";
import { StoreProvider } from "@/components/store";
import { type Theme, ThemeProvider } from "@/components/theme";
import { serverLang } from "@/lib/lang-server";

export async function generateMetadata(): Promise<Metadata> {
  const { lang, t } = await serverLang();
  const title = t("Support-Chat prüfen | German Chat Judge", "Check a support chat | German Chat Judge");
  const description = t(
    "Deutschen Support-Chat einfügen und sehen, was falsch ist, warum, und wie die Antwort besser klingt. Kostenlos und ohne Anmeldung.",
    "Paste a German support chat and see what is wrong, why, and what a better reply looks like. Free, no account.",
  );
  return {
    metadataBase: new URL(process.env.SITE_URL?.trim() || "https://german-chat-judge.amplify.app"),
    title: { default: title, template: "%s | German Chat Judge" },
    description,
    openGraph: { title, description, type: "website", locale: lang === "de" ? "de_DE" : "en_US", images: [{ url: "/preview.png", width: 1200, height: 630 }] },
    twitter: { card: "summary_large_image" },
  };
}
export const viewport: Viewport = {
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#eceef2" },
    { media: "(prefers-color-scheme: dark)", color: "#131417" },
  ],
  interactiveWidget: "resizes-content",
};

export default async function Layout({ children }: { children: ReactNode }) {
  const { lang } = await serverLang();
  const saved = (await cookies()).get("theme")?.value;
  const theme: Theme = saved === "light" || saved === "dark" ? saved : "system";
  return (
    <html lang={lang} data-theme={theme}>
      <body>
        <ThemeProvider initial={theme}>
          <LangProvider initial={lang}>
            <StoreProvider>
              <Shell>{children}</Shell>
            </StoreProvider>
          </LangProvider>
        </ThemeProvider>
      </body>
    </html>
  );
}
