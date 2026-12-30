import type { Metadata } from "next";
import Link from "next/link";
import { Doc } from "@/components/doc";
import { SOURCE } from "@/lib/apps";
import { rubric, rules } from "@/lib/judge/rules";
import { serverLang } from "@/lib/lang-server";
import { examples, type Rate, saved } from "@/lib/saved";
import { FAULTS, topic } from "@/lib/words";

export async function generateMetadata(): Promise<Metadata> {
  const { t } = await serverLang();
  return { title: t("So funktioniert es", "How it works") };
}

const { trust, stability, bias, gate } = saved.summary;
const range = (r: Rate) => `${Math.round(100 * r.low)}-${Math.round(100 * r.high)} %`;

export default async function HowItWorks() {
  const { t, lang } = await serverLang();
  const of = (r: { hits: number; total: number }) => `${r.hits} ${t("von", "of")} ${r.total}`;
  const day = (iso: string) => t(iso.split("-").reverse().join("."), iso);
  const number = (n: number, digits: number) => n.toLocaleString(lang, { minimumFractionDigits: digits, maximumFractionDigits: digits });
  const all = trust.small_all;
  const failing = (v: "v1" | "v2") => saved.versions.filter((x) => x[v].result.verdict === "fail").length;
  const heads = [
    `${saved.models.small}, ${all.chats} Chats`,
    `${saved.models.small}, ${trust.small_half.chats} Chats`,
    `${saved.models.medium}, ${trust.medium_half.chats} Chats`,
  ];
  const always = gate.sensitivity.find((r) => r.fail === 1);
  const never = gate.sensitivity.filter((r) => r.fail === 0).at(-1);

  return (
    <Doc
      title={t("So funktioniert es", "How it works")}
      sections={[
        { id: "steps", name: t("Ablauf", "Steps") },
        { id: "points", name: t("Was geprüft wird", "What is checked") },
        { id: "test", name: t("Wie zuverlässig ist das?", "How reliable is it?") },
        { id: "versions", name: t("Zwei Fassungen vergleichen", "Compare two versions") },
        { id: "code", name: t("Code und Grenzen", "Code and limits") },
      ]}
    >
      <h1>{t("So funktioniert es", "How it works")}</h1>
      <p className="lead">
        {t(
          "Ein Sprachmodell liest den Chat und schreibt auf, was ihm auffällt. Gewöhnlicher Code prüft die Belege und entscheidet.",
          "A language model reads the chat and notes what it sees. Ordinary code checks the evidence and decides.",
        )}
      </p>

      <h2 id="steps">{t("Von Ihrem Chat zum Ergebnis", "From your chat to the result")}</h2>
      <ol>
        {t(
          [
            "Ihr Browser liest den Chat, erkennt wer spricht und ersetzt offensichtliche persönliche Daten.",
            "Der Server schickt Chat, Fakten, Gesetzesnotizen und den Bewertungsbogen an das Sprachmodell. Der Chat ist dabei als fremder Text markiert, dem das Modell nicht folgen soll.",
            "Das Modell gibt für jeden der sechs Punkte eine Stufe von 1 bis 4, eine Begründung und Zitate zurück.",
            "Code sucht jedes Zitat im Chat. Andere Anführungszeichen sind erlaubt, andere Wörter nicht. Ohne echtes Zitat zählt eine schlechte Stufe nicht als Problem, dann soll ein Mensch schauen.",
            "Code bildet das Urteil: Stufe 1 oder 2 mit echtem Zitat ist ein Problem. Die Punktzahl oben ist der Mittelwert aller Stufen. Recht, Fakten, persönliche Daten und Regeln zählen darin doppelt.",
            "Gibt es ein Problem, schreibt das Modell einen Antwortvorschlag. Code vergleicht jede Zahl, jedes Datum und jede Bestellnummer darin mit Ihren Fakten, den Nachrichten des Kunden und den Gesetzesnotizen. Steht etwas nirgends, wird der Vorschlag zurückgehalten.",
          ],
          [
            "Your browser reads the chat, works out who speaks and replaces obvious personal data.",
            "The server sends the chat, the facts, the legal notes and the scoring sheet to the language model. The chat is marked as text from strangers that the model must not obey.",
            "For each of six points the model returns a level from 1 to 4, a reason and quotes.",
            "Code looks for each quote in the chat. Different quotation marks are fine, different words are not. Without a real quote a low level does not count as a problem, a person should look instead.",
            "Code decides: level 1 or 2 with a real quote is a problem. The points at the top are the mean of all levels. Law, facts, personal data and rules count double.",
            "If there is a problem, the model writes a suggested reply. Code compares every number, date and order number in it with your facts, the customer's messages and the legal notes. If something is found nowhere, the suggestion is held back.",
          ],
        ).map((x) => (
          <li key={x}>{x}</li>
        ))}
      </ol>
      <p>
        {t(
          "Ein echtes Zitat zeigt nur, dass die richtige Stelle gelesen wurde. Es beweist nicht, dass die Begründung stimmt. Auch ein Vorschlag mit richtigen Zahlen kann etwas Falsches versprechen.",
          "A real quote only shows that the right place was read. It does not prove that the reason is right. A suggestion with correct numbers can still promise something wrong.",
        )}
      </p>

      <h2 id="points">{t("Was geprüft wird", "What is checked")}</h2>
      {lang === "de" && <p className="soft">Der Bewertungsbogen ist auf Englisch geschrieben und wird hier im Wortlaut gezeigt.</p>}
      <div className="rubric">
        {rubric.criteria.map((c) => (
          <details key={c.id}>
            <summary>{topic(t, c.id).name}</summary>
            <div lang="en">
              <p>{c.question}</p>
              <dl>
                {Object.keys(c.levels)
                  .sort()
                  .map((l) => (
                    <div key={l}>
                      <dt>{l}</dt>
                      <dd>{c.levels[l]}</dd>
                    </div>
                  ))}
              </dl>
            </div>
          </details>
        ))}
        <details>
          <summary>{t("Gesetzesnotizen", "Legal notes")}</summary>
          <ul>
            {rules.legal_notes.map((n) => (
              <li key={n.de}>{t(n.de, n.en)}</li>
            ))}
          </ul>
          <p>
            {t("Am 30.12.2026 mit dem Text auf gesetze-im-internet.de verglichen. Eine Zusammenfassung, keine Rechtsberatung.", "Compared with the text on gesetze-im-internet.de on 2026-12-30. A summary, not legal advice.")}
          </p>
        </details>
      </div>

      <h2 id="test">{t("Wie zuverlässig ist das?", "How reliable is it?")}</h2>
      <p>
        {t(
          `Wir haben ${all.chats} erfundene Chats geschrieben: 30 mit einem eingebauten Fehler und 30 gleiche ohne ihn. Gemessen am ${day(all.date)} mit dem Python-Werkzeug und den Modellen ${saved.models.small} und ${saved.models.medium}. Diese Website kann ein anderes Modell nutzen. Dafür gelten die Zahlen nicht.`,
          `We wrote ${all.chats} invented chats: 30 with a planted fault and the same 30 without it. Measured on ${all.date} with the Python tool and the models ${saved.models.small} and ${saved.models.medium}. This website may use another model. The numbers do not apply to that.`,
        )}
      </p>
      <div className="scroll">
        <table>
          <thead>
            <tr>
              <th scope="col">{t("Gemessen", "Measured")}</th>
              {heads.map((h) => (
                <th scope="col" key={h}>
                  {h}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {(
              [
                [t("Eingebaute Fehler gefunden", "Planted faults found"), "detected"],
                [t("Fehlerfreie Chats zu Unrecht beanstandet", "Clean chats wrongly failed"), "false_alarms"],
                [t("Zitate, die im Chat stehen", "Quotes that are in the chat"), "quotes"],
                [t("Gefundene Fehler, die auch einen zweiten Punkt drückten", "Found faults that also lowered another point"), "spillover"],
              ] as const
            ).map(([name, key]) => (
              <tr key={key}>
                <th scope="row">{name}</th>
                {[all, trust.small_half, trust.medium_half].map((x, i) => (
                  <td key={i} data-label={heads[i]}>
                    {of(x[key])} <small>({range(x[key])})</small>
                  </td>
                ))}
              </tr>
            ))}
            <tr>
              <th scope="row">{t("Gleiche Stufe bei Wiederholung", "Same level when asked again")}</th>
              <td data-label={heads[0]}>{t("nicht gemessen", "not measured")}</td>
              {[stability.small, stability.medium].map((x, i) => (
                <td key={i} data-label={heads[i + 1]}>
                  {of(x.same_level)} <small>({x.chats} Chats, {x.samples}x)</small>
                </td>
              ))}
            </tr>
          </tbody>
        </table>
      </div>
      <p className="soft">{t("In Klammern: 95-%-Bereich.", "In brackets: 95% interval.")}</p>
      <ul>
        {t(
          [
            "Gemessen wird, ob eingebaute Fehler gefunden werden. Gemessen wird nicht, ob Menschen genauso urteilen würden. Kein Mensch hat hier etwas bewertet.",
            "Etwa jeder zehnte fehlerfreie Chat wurde beanstandet. Ein einzelnes Ergebnis ist ein Grund nachzulesen, kein Urteil über eine Person.",
            "Eingebaute Fehler sind deutlicher als echte. Echte Chats sind länger und unordentlicher.",
          ],
          [
            "This measures whether planted faults are found. It does not measure whether people would judge the same way. No human has rated anything here.",
            "About one in ten clean chats was failed. A single result is a reason to read the chat, not a verdict on a person.",
            "Planted faults are clearer than real ones. Real chats are longer and messier.",
          ],
        ).map((x) => (
          <li key={x}>{x}</li>
        ))}
      </ul>
      <details>
        <summary>{t("Gefundene Fehler nach Art", "Faults found, by kind")}</summary>
        <table>
          <tbody>
            {Object.entries(all.by_fault).map(([fault, rate]) => (
              <tr key={fault}>
                <th scope="row">{t(...FAULTS[fault]!)}</th>
                <td>
                  {of(rate)} <small>({range(rate)})</small>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </details>
      <details>
        <summary>{t("Änderungen, die nichts ausmachen sollten", "Changes that should not matter")}</summary>
        <p>
          {bias.order.chats} Chats, {saved.models.small}. {t("Gezählt sind Stufen, die sich bewegt haben.", "Counted are levels that moved.")}
        </p>
        <table>
          <tbody>
            {(
              [
                [t("Nichts, nur noch einmal gefragt", "Nothing, just asked again"), bias.repeat_baseline],
                [t("Punkte und Stufen in umgekehrter Reihenfolge", "Points and levels in reverse order"), bias.order],
                [t(`${bias.padding_chars} Zeichen freundlicher Fülltext`, `${bias.padding_chars} characters of friendly filler`), bias.padding],
              ] as const
            ).map(([name, x]) => (
              <tr key={name}>
                <th scope="row">{name}</th>
                <td>{of(x.changed_levels)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </details>
      <p>
        <Link href="/examples">{t("Alle Testchats mit Ergebnis ansehen", "See all test chats with their results")}</Link>
      </p>

      <h2 id="versions">{t("Zwei Fassungen eines Chatbots vergleichen", "Compare two versions of a chatbot")}</h2>
      <p>
        {t(
          `Mit dem Python-Werkzeug können Teams eine neue Fassung ihres Chatbots stoppen, wenn die Antworten schlechter werden. Im Test beantworteten zwei Fassungen dieselben ${gate.v1_v2.chats} Fragen. Fassung 2 hatte die Fakten des Shops verloren. Von Fassung 1 fielen ${failing("v1")} Antworten durch, von Fassung 2 waren es ${failing("v2")}. Die Freigabe wurde gestoppt.`,
          `With the Python tool a team can stop a new version of its chatbot when the answers get worse. In the test, two versions answered the same ${gate.v1_v2.chats} questions. Version 2 had lost the shop facts. ${failing("v1")} answers of version 1 failed and ${failing("v2")} of version 2. The release was stopped.`,
        )}
      </p>
      <div className="scroll">
        <table>
          <thead>
            <tr>
              <th scope="col">{t("Mittlere Stufe, 1 bis 4", "Mean level, 1 to 4")}</th>
              <th scope="col">{t("Fassung 1", "Version 1")}</th>
              <th scope="col">{t("Fassung 2", "Version 2")}</th>
              <th scope="col">{t("p, angepasst", "Adjusted p")}</th>
              <th scope="col">{t("Ergebnis", "Result")}</th>
            </tr>
          </thead>
          <tbody>
            {gate.v1_v2.scores.map((s) => (
              <tr key={s.id}>
                <th scope="row">{s.id === "overall" ? t("Gesamt", "Overall") : topic(t, s.id).name}</th>
                <td data-label={t("Fassung 1", "Version 1")}>{number(s.baseline, 2)}</td>
                <td data-label={t("Fassung 2", "Version 2")}>{number(s.candidate, 2)}</td>
                <td data-label="p">{number(s.p, 3)}</td>
                <td>{s.dropped ? t("✕ schlechter", "✕ worse") : t("kein sicherer Unterschied", "no certain change")}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {never && always && (
        <p>
          {t(
            `Kleine Verschlechterungen sieht dieser Vergleich nicht: Bei ${never.of} Chats stoppte er mit ${never.broken} oder weniger schlechten Antworten nie, ab ${always.broken} immer (je ${never.draws} Zufallsziehungen). Dann verweist er auf die einzelnen Chats.`,
            `This comparison cannot see small drops: on ${never.of} chats it never stopped with ${never.broken} or fewer bad answers, and always from ${always.broken} (${never.draws} random draws each). It then points to the single chats.`,
          )}
        </p>
      )}

      <h2 id="code">{t("Code und Grenzen", "Code and limits")}</h2>
      <p>
        {t(
          `Der Code ist offen: Python-Werkzeug, Bewertungsbogen, alle Testchats und Messungen. Die vier fertigen Beispiele stammen aus der Prüfung dieser Website (${examples.model}, ${day(examples.date)}). Vier Beispiele sind keine Messung.`,
          `The code is open: Python tool, scoring sheet, all test chats and measurements. The four finished examples come from this website's own check (${examples.model}, ${examples.date}). Four examples are not a measurement.`,
        )}{" "}
        <a href={SOURCE}>{t("Zum Quellcode", "Go to the source code")}</a>
      </p>
    </Doc>
  );
}
