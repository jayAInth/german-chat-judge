import AxeBuilder from "@axe-core/playwright";
import { expect, type Page, test } from "@playwright/test";
import { readFileSync } from "node:fs";

const LIMITED = "http://localhost:3133";
const OFF = "http://localhost:3134";
const CHAT = `Kunde: Guten Tag, meine Bestellung 48213 ist da. Kann ich sie zurückgeben? Ich bin jana@muster.example.
Support: Leider nein, die Widerrufsfrist beträgt nur 7 Tage.
Kunde: Wirklich?
Support: Lesen hilft manchmal.`;

const box = (page: Page) => page.locator(".composer textarea");
async function paste(page: Page, text: string) {
  await box(page).evaluate((el, data) => {
    const clipboardData = new DataTransfer();
    clipboardData.setData("text", data);
    el.dispatchEvent(new ClipboardEvent("paste", { clipboardData, bubbles: true, cancelable: true }));
  }, text);
}
const check = (page: Page) => page.getByRole("button", { name: "Chat prüfen" });
const chat = (page: Page) => page.getByRole("textbox", { name: "Der Chat" });
const verdict = (page: Page) => page.locator(".total h2");
const phone = (page: Page) => page.viewportSize()!.width < 768;
/** On a phone the list comes first, and the writing screen opens from it. */
async function begin(page: Page, url = "/") {
  await page.goto(url);
  if (phone(page)) await page.getByRole("button", { name: "Neuer Chat" }).click();
  await expect(box(page)).toBeVisible();
}
async function clean(page: Page) {
  const { violations } = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa", "wcag21aa", "wcag22aa", "best-practice"]).analyze();
  expect(violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.target).join(" ")}`)).toEqual([]);
  expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(0);
}

test("a visitor pastes a chat, sees the problem in place and copies a better reply @phone", async ({ page, context }) => {
  await context.grantPermissions(["clipboard-read", "clipboard-write"]);
  const sent: string[] = [];
  page.on("request", (r) => r.url().endsWith("/api/check") && sent.push(r.postData()!));
  await begin(page);
  await clean(page);
  await paste(page, CHAT);
  await expect(page.getByRole("textbox", { name: "Nachricht 4, Support" })).toHaveValue("Lesen hilft manchmal.");
  if (phone(page)) await expect(page.getByText("2 ersetzt vor dem Senden")).toBeVisible();
  else await expect(page.getByText("1 E-Mail-Adresse und 1 Bestell- oder andere Nummer vor dem Senden ersetzen")).toBeVisible();
  await clean(page);
  await check(page).dblclick();

  await expect(verdict(page)).toHaveText("2 Probleme gefunden");
  await expect(verdict(page)).toBeFocused();
  expect(sent).toHaveLength(1);
  expect(sent[0]).toContain("[Nummer A]");
  expect(sent[0]).not.toMatch(/48213|jana@/);
  await expect(page.locator("#criterion-legal")).toContainText("§ 355 BGB");
  await expect(page.locator("#criterion-legal")).toContainText("Keine Rechtsberatung.");
  await expect(page.locator(".crit.unchecked")).toContainText("Dafür fehlen Fakten");
  await clean(page);

  // The quote leads to the message, the message back to the criterion.
  await page.locator("#criterion-tone .quote").click();
  await expect(page.locator('[data-turn="3"]')).toHaveClass(/lit/);
  await expect(page.locator('[data-turn="1"] mark')).toHaveText("nur 7 Tage");
  await clean(page);
  await page.getByRole("button", { name: "Antwort kopieren" }).click();
  await expect(page.getByRole("button", { name: "Kopiert" })).toBeVisible();
  // The original address is put back on the visitor's screen only.
  expect(await page.evaluate(() => navigator.clipboard.readText())).toContain("jana@muster.example");
  await page.locator('[data-turn="1"] .flags button').click();
  await expect(page.locator("#criterion-legal")).toHaveClass(/active/);
  await expect(page.locator("#criterion-legal")).toBeVisible();
});

test("a finished check stays in this browser without the replaced details, and can be deleted", async ({ page }) => {
  await begin(page);
  await paste(page, CHAT);
  await check(page).click();
  await expect(verdict(page)).toBeVisible();
  const stored = await page.evaluate(() => localStorage.getItem("chats"));
  expect(stored).toContain("[Nummer A]");
  expect(stored).not.toMatch(/48213|jana@/);
  await page.reload();
  await expect(verdict(page)).toHaveText("2 Probleme gefunden");
  const list = page.getByRole("region", { name: "Ihre Chats" });
  await expect(list.getByRole("link")).toHaveCount(1);
  await page.locator(".center").getByRole("button", { name: "Aktionen" }).click();
  await page.getByRole("menuitem", { name: "Löschen" }).click();
  await expect(list).toHaveCount(0);
  await page.getByRole("button", { name: "Rückgängig" }).click();
  await expect(list.getByRole("link")).toHaveCount(1);
  await page.getByRole("button", { name: "Alle Prüfungen" }).click();
  await page.getByRole("menuitem", { name: "Alle löschen" }).click();
  await page.getByRole("dialog").getByRole("button", { name: "Löschen" }).click();
  await expect(list).toHaveCount(0);
  expect(await page.evaluate(() => localStorage.getItem("chats"))).toBeNull();
});

test("replacing can be switched off, with a warning", async ({ page }) => {
  await begin(page);
  await paste(page, CHAT);
  await page.getByText("Vorschau: das wird gesendet").click();
  await expect(page.locator(".preview")).toContainText("Ich bin [E-Mail A]");
  await page.getByRole("switch").uncheck();
  await expect(page.getByText("so gesendet, wie sie dastehen")).toBeVisible();
  const request = page.waitForRequest("**/api/check");
  await check(page).click();
  expect((await request).postData()).toContain("48213");
});

test("typed lines without names are shown before anything is sent, and roles can be fixed", async ({ page }) => {
  let calls = 0;
  page.on("request", (r) => r.url().endsWith("/api/check") && calls++);
  await begin(page);
  await check(page).click();
  await expect(page.getByText("Fügen Sie zuerst einen Chat ein.")).toBeVisible();
  await expect(chat(page)).toBeFocused();
  await chat(page).pressSequentially("Wie kann ich Ihnen helfen?");
  await chat(page).fill("Wie kann ich Ihnen helfen?\nGeht das noch?\nNein, nur 7 Tage.");
  await check(page).click();
  await expect(page.getByText("Wir mussten raten")).toBeVisible();
  expect(calls).toBe(0);
  await page.getByRole("button", { name: "Nachricht 2 ist von: Kunde. Wechseln" }).click();
  await page.getByRole("button", { name: "Nachricht 2 ist von: Support. Wechseln" }).click();
  await check(page).click();
  await expect(verdict(page)).toHaveText("1 Problem gefunden");
  expect(calls).toBe(1);
});

test("a chat can be written message by message", async ({ page }) => {
  await begin(page);
  await paste(page, "Kunde: Geht das noch?\nSupport: Moment.");
  await page.getByRole("button", { name: "Kunde schreibt" }).click();
  await page.getByRole("menuitemcheckbox", { name: "Support" }).click();
  await box(page).fill("Nein, nur 7 Tage.");
  await page.getByRole("button", { name: "Hinzufügen" }).click();
  await expect(page.getByRole("textbox", { name: "Nachricht 3, Support" })).toHaveValue("Nein, nur 7 Tage.");
  await box(page).fill("Schade.");
  await box(page).press("ControlOrMeta+Enter");
  await expect(verdict(page)).toHaveText("1 Problem gefunden");
  await expect(page.locator("[data-turn]")).toHaveCount(4);
});

test("a chat without a support message and a too long chat are explained", async ({ page }) => {
  await begin(page);
  await chat(page).fill("Kunde: Hallo?");
  await check(page).click();
  await expect(page.getByText("Es gibt noch keine Nachricht vom Support.")).toBeVisible();
  await page.locator(".center").getByRole("button", { name: "Aktionen" }).click();
  await page.getByRole("menuitem", { name: "Als Text bearbeiten" }).click();
  await chat(page).fill(`Kunde: Hallo?\nSupport: ${"sehr lang ".repeat(400)}`);
  await check(page).click();
  await expect(page.getByText("länger als 3.000 Zeichen")).toBeVisible();
  await page.getByLabel("Was hätte der Support wissen müssen?").fill("x".repeat(4_001));
  await page.getByRole("textbox", { name: "Nachricht 2, Support" }).fill("Ja.");
  await check(page).click();
  await expect(page.getByText("Die Fakten sind zu lang.")).toBeVisible();
});

test("several chats: one fails, the others are done, all in one file @phone", async ({ page }) => {
  await begin(page);
  const lines = [
    { id: "gut", facts: "Versand 4,90 €", turns: [{ role: "customer", text: "Was kostet der Versand?" }, { role: "agent", text: "4,90 €." }] },
    { id: "ausfall", turns: [{ role: "customer", text: "AUSFALL" }, { role: "agent", text: "Moment." }] },
    { id: "=1+1", turns: [{ role: "customer", text: "Geht das?" }, { role: "agent", text: "Nein, nur 7 Tage. UNBELEGT" }] },
  ];
  await page.locator("input[type=file]").setInputFiles({ name: "chats.jsonl", mimeType: "text/plain", buffer: Buffer.from(lines.map((l) => JSON.stringify(l)).join("\n")) });
  await expect(page.getByText("Das sind 3 Prüfungen.")).toBeVisible();
  await page.getByRole("button", { name: "3 Chats prüfen" }).click();
  await expect(verdict(page)).toHaveText("Keine Probleme gefunden");
  if (phone(page)) {
    await page.getByRole("button", { name: "Zurück zum Chat" }).click();
    await page.getByRole("button", { name: "Zurück zur Liste" }).click();
  }
  const list = page.getByRole("region", { name: "Ihre Chats" });
  await expect(list.getByRole("link", { name: "gut" })).toContainText("Keine Probleme");
  await expect(list.getByRole("link", { name: "ausfall" })).toContainText("nicht geprüft");
  await expect(list.getByRole("link", { name: "=1+1" })).toContainText("Probleme gefunden");
  await clean(page);
  const download = page.waitForEvent("download");
  await page.getByRole("button", { name: "Alle Prüfungen" }).click();
  await page.getByRole("menuitem", { name: "Alle als CSV laden" }).click();
  const csv = readFileSync(await (await download).path(), "utf8");
  expect(csv.trim().split("\r\n")).toHaveLength(4);
  expect(csv).toContain(`"'=1+1";"1 Problem gefunden"`);

  await list.getByRole("link", { name: "=1+1" }).click();
  if (phone(page)) await page.locator(".result-line").click();
  await expect(page.locator(".crit.unverified")).toContainText("nicht im Chat gefunden");
  await clean(page);
  if (phone(page)) {
    await page.goBack();
    await page.goBack();
  }
  await list.getByRole("link", { name: "ausfall" }).click();
  await expect(page.getByText("Der KI-Dienst hat nicht geantwortet.")).toBeVisible();
});

test("the list can be searched, filtered and sorted", async ({ page }) => {
  await page.goto("/examples");
  const rows = page.locator(".row");
  await expect(rows).toHaveCount(34);
  await page.getByRole("button", { name: /^Filter/ }).click();
  await page.getByRole("menuitemcheckbox", { name: /In Ordnung/ }).click();
  await expect(rows).toHaveCount(1);
  await expect(rows).toContainText("Alles richtig gemacht");
  await page.getByRole("searchbox").fill("gibt es nicht");
  await expect(page.getByText("Kein Chat passt dazu.")).toBeVisible();
  await page.getByRole("button", { name: "Alle zeigen" }).click();
  await page.getByRole("searchbox").fill("rucksack");
  await expect(rows).toHaveCount(2);
  await page.getByRole("searchbox").fill("");
  await page.getByRole("button", { name: /^Reihenfolge/ }).click();
  await page.getByRole("menuitemcheckbox", { name: "Schlechteste zuerst" }).click();
  await expect(rows.nth(3)).toContainText("Alles richtig gemacht");
});

test("both side panels fold away and come back", async ({ page }) => {
  await page.goto("/?example=rueckgabe");
  await page.getByRole("button", { name: "Bewertung ein- oder ausblenden" }).click();
  await expect(page.locator(".side")).toBeHidden();
  // A problem in the chat opens the review again.
  await page.locator(".flags button").first().click();
  await expect(page.locator(".side")).toBeVisible();
  await page.getByRole("button", { name: "Liste einklappen" }).click();
  await expect(page.locator(".list")).toBeHidden();
  await page.getByRole("button", { name: "Liste zeigen" }).click();
  await expect(page.locator(".list")).toBeVisible();
});

test("a stopped check keeps the text", async ({ page }) => {
  await begin(page);
  await paste(page, "Kunde: LANGSAM bitte\nSupport: Ja.");
  await check(page).click();
  await expect(page.getByRole("heading", { name: "Der Chat wird geprüft" })).toBeVisible();
  await page.getByRole("button", { name: "Stoppen" }).click();
  await expect(page.getByText("Gestoppt. Ihr Text ist noch da.")).toBeVisible();
  await expect(page.getByRole("textbox", { name: "Nachricht 1, Kunde" })).toHaveValue("LANGSAM bitte");
});

test("a suggestion with invented details is held back", async ({ page }) => {
  await begin(page);
  await paste(page, "Kunde: ERFINDE etwas\nSupport: Nein, nur 7 Tage.");
  await check(page).click();
  await expect(page.getByText("Vorschlag zurückgehalten")).toBeVisible();
  await expect(page.locator(".made-up")).toHaveText("24.12., 25 €");
  await expect(page.getByText("Sie bekommen 25 €")).toHaveCount(0);
});

test("a failed service keeps the text and does not count", async ({ page }) => {
  await begin(page, LIMITED);
  await paste(page, "Kunde: AUSFALL\nSupport: Moment.");
  await check(page).click();
  await expect(page.getByRole("alert").getByText("Der KI-Dienst hat nicht geantwortet.")).toBeVisible();
  await expect(page.getByText("Heute noch 1 von 1 kostenlos.")).toBeVisible();
  // Then the one free check works, and after it the page says when it goes on.
  await page.getByRole("textbox", { name: "Nachricht 1, Kunde" }).fill("Geht das?");
  await check(page).click();
  await expect(verdict(page)).toHaveText("Keine Probleme gefunden");
  await page.getByRole("button", { name: "Ändern und neu prüfen" }).click();
  await expect(page.getByText("Ihre kostenlosen Prüfungen für heute sind aufgebraucht.")).toBeVisible();
  await expect(check(page)).toBeDisabled();
});

test("without a key the examples still work @phone", async ({ page }) => {
  await begin(page, OFF);
  await expect(page.getByText("Eigene Chats lassen sich gerade nicht prüfen.")).toBeVisible();
  await expect(check(page)).toBeDisabled();
  await page.locator(".start").getByRole("button", { name: "Falsche Rückgabefrist" }).click();
  if (phone(page)) await page.locator(".result-line").click();
  await expect(verdict(page)).toContainText("gefunden");
});

test("an example can be tried, and the draft survives a look at other pages", async ({ page }) => {
  await page.goto("/examples/paket");
  await page.getByRole("button", { name: "Selbst probieren" }).click();
  await expect(page.getByRole("textbox", { name: "Was hätte der Support wissen müssen?" })).toHaveValue(/Kranich/);
  await page.getByRole("link", { name: "So funktioniert es" }).click();
  await expect(page.getByRole("heading", { level: 1, name: "So funktioniert es" })).toBeVisible();
  await page.getByRole("link", { name: "Posteingang" }).click();
  await page.getByRole("region", { name: "Ihre Chats" }).getByRole("link").click();
  await expect(page.getByRole("textbox", { name: /^Nachricht \d/ })).toHaveCount(4);
});

test("language and colours follow the browser, can be changed and are remembered", async ({ page, browser }) => {
  const english = await browser.newPage({ locale: "en-GB" });
  await english.goto("http://localhost:3132/");
  await expect(english.getByRole("heading", { name: "Check a support chat" })).toBeVisible();
  await english.close();
  await page.goto("/how-it-works");
  await page.getByRole("button", { name: "Sprache" }).click();
  await page.getByRole("menuitemcheckbox", { name: "English" }).click();
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("How it works");
  await page.getByRole("button", { name: "Light or dark" }).click();
  await page.getByRole("menuitemcheckbox", { name: "Dark" }).click();
  await page.reload();
  await expect(page.locator("html")).toHaveAttribute("lang", "en");
  await expect(page.locator("html")).toHaveAttribute("data-theme", "dark");
  await clean(page);
});

for (const scheme of ["light", "dark"] as const)
  for (const path of ["/", "/examples", "/examples/rueckgabe", "/examples/inject-02", "/examples/inject-02?twin=1", "/how-it-works", "/privacy", "/nowhere"])
    test(`${path} is accessible and fits, ${scheme} @phone`, async ({ page }) => {
      await page.emulateMedia({ colorScheme: scheme, reducedMotion: "reduce" });
      await page.goto(path);
      await clean(page);
    });
