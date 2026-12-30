import type { Metadata } from "next";
import { Doc } from "@/components/doc";
import { serverLang } from "@/lib/lang-server";

export async function generateMetadata(): Promise<Metadata> {
  const { t } = await serverLang();
  return { title: t("Datenschutz", "Privacy") };
}

export default async function Privacy() {
  const { t } = await serverLang();
  const parts = t(
    [
      ["Was gesendet wird", "Wenn Sie auf „Chat prüfen“ drücken, gehen die Nachrichten und die Fakten an unseren Server und von dort an einen KI-Dienst: Groq (USA) oder, wenn dessen Gratis-Kontingent voll ist, OpenRouter (USA), das den Text an den Betreiber des Modells weitergibt. Namen von Sprechern, die vor einer Nachricht stehen, werden nicht gesendet, nur „Kunde“ oder „Support“. Namen im Text selbst werden gesendet."],
      ["Ersetzen vor dem Senden", "Ihr Browser sucht nach E-Mail-Adressen, Telefonnummern, IBANs und Bestellnummern und ersetzt sie, solange der Haken gesetzt ist. Er findet nur offensichtliche Muster. Die Originale bleiben in Ihrem Browser und werden dort wieder in den Antwortvorschlag eingesetzt."],
      ["Was gespeichert wird", "Auf unserem Server speichert die App weder Ihren Chat noch das Ergebnis und schreibt beides nicht in Protokolle. Was der KI-Dienst speichert, regelt dessen Vertrag: Groq (USA) oder OpenRouter (USA)."],
      ["Zählen der Prüfungen", "Damit das kostenlose Angebot nicht ausgenutzt wird, zählen wir die Prüfungen pro Tag. Dafür entsteht aus der IP-Adresse ein Code, der jeden Tag wechselt. Die IP-Adresse selbst speichert die App nicht. Der Code wird spätestens nach etwa zwei Tagen gelöscht. Beim Betrieb kann der Hoster IP-Adressen in eigenen Protokollen verarbeiten."],
      ["In Ihrem Browser", "Fertige Prüfungen bleiben im Speicher Ihres Browsers (Eintrag „chats“, höchstens 100), damit Sie sie wiederfinden: der Chat und die Fakten in der gesendeten Fassung und das Ergebnis. Ersetzte Angaben sind darin nicht enthalten. Jeder, der diesen Browser benutzt, kann sie lesen. Sie löschen eine Prüfung im Menü des Chats oder alle im Menü des Posteingangs. Entwürfe werden nicht aufbewahrt. Zwei Cookies merken sich ein Jahr lang Ihre Wahl für Sprache („lang“) und Hell oder Dunkel („theme“), sobald Sie sie umstellen. Es gibt keine Werbung und keine Statistik."],
      ["Kontakt", "Jayanth Balaji Uppu, j.uppu@yahoo.com"],
    ],
    [
      ["What is sent", 'When you press "Check chat", the messages and the facts go to our server and from there to an AI service: Groq (USA) or, when its free plan is full, OpenRouter (USA), which passes the text on to the company that runs the model. Speaker names in front of a message are not sent, only "customer" or "support". Names inside the text are sent.'],
      ["Replacing before sending", "Your browser looks for email addresses, phone numbers, IBANs and order numbers and replaces them while the box is ticked. It finds obvious patterns only. The originals stay in your browser, where they are put back into the suggested reply."],
      ["What is stored", "On our server the app stores neither your chat nor the result and does not write them to logs. What the AI service stores is set by its contract: Groq (USA) or OpenRouter (USA)."],
      ["Counting checks", "To protect the free offer we count checks per day. For that, a code is made from the IP address and it changes every day. The app does not store the IP address itself. The code is deleted after about two days at the latest. The hosting company may process IP addresses in its own logs."],
      ["In your browser", 'Finished checks stay in the storage of your browser (entry "chats", at most 100) so that you can find them again: the chat and the facts as they were sent, and the result. Details that were replaced are not in there. Anyone who uses this browser can read them. You delete one check in the menu of the chat, or all of them in the menu of the inbox. Drafts are not kept. Two cookies remember your choice of language ("lang") and light or dark ("theme") for a year once you change them. There are no ads and no analytics.'],
      ["Contact", "Jayanth Balaji Uppu, j.uppu@yahoo.com"],
    ],
  );
  return (
    <Doc title={t("Datenschutz", "Privacy")} sections={parts.map(([name], i) => ({ id: `p${i + 1}`, name: name! }))}>
      <h1>{t("Datenschutz", "Privacy")}</h1>
      {parts.map(([title, text], i) => (
        <section key={title}>
          <h2 id={`p${i + 1}`}>{title}</h2>
          <p>{text}</p>
        </section>
      ))}
    </Doc>
  );
}
