# The review inbox

**Who comes.** Somebody who runs support for a German online shop: a team lead, a shop owner, a quality manager. They have one chat that felt wrong, or a few to spot-check. They know help desk software, so the app is built like one: a shared inbox with a quality score card beside the conversation.

**Their task.** "Is this answer correct, and what should we have written?" In under a minute, without an account.

**Steps.** Paste the chat into the box at the bottom. It turns into messages. Add what support should have known. Press "Chat prüfen". Read the marked words and the score card, change the better reply and copy it.

## Structure and measurements (1440 px)

| Part | Size | Content |
|---|---|---|
| Rail | 52 px | Inbox, Examples, How it works. At the foot language, light or dark, more (source code, privacy, other apps) |
| List | 312 px | Search, filter with counts, order. Groups: your chats, finished examples. A row has subject, last support message, points, time or "Beispiel" |
| Conversation | the rest | Head 60 px. Customer left, support right. Quoted words marked, below them a button to the criterion |
| Box at the bottom | width of the conversation column | Three uses of one place: write the chat, follow the steps while waiting, change and copy the better reply |
| Side panel | 372 px | While writing: facts and personal data. After the check: result, then every criterion with level, reason, quote and paragraph |

Type is Inter. Thin lines, few shadows, one blue accent. Red, amber and green only for results, always with an icon and words.

## Widths

| Width | What changes |
|---|---|
| 1240 and more | All four zones |
| 1024 to 1239 | List 252 px, side panel 324 px, "Neuer Chat" as an icon |
| 768 to 1023 | The side panel lies over the chat and starts closed. A line above the chat gives the result and opens it |
| under 768 | One zone at a time: list, chat, review. Areas move to a bar at the bottom. The browser's back button goes one screen back |

## States

| State | What the visitor sees |
|---|---|
| First visit | An empty chat with the box ready, and four finished examples in the list |
| Guessed speakers | "Wir mussten raten". Nothing is sent before a second press |
| Running | The chat, three real steps, Stop |
| Problems | Number of problems and points, problems first and open, the rest closed |
| Suspicion without a real quote | "Bitte selbst ansehen", amber, does not count as a problem |
| No facts | One criterion says what stays open and offers to add facts |
| Reply not safe | Held back, with the invented details named |
| Several chats | Each is a row with its own state. One CSV for all |
| Error | Beside the box, with what to do. The text stays |
| Limit reached, checks off | One sentence and the examples. The button is off |
| Reload | Finished checks are still there. For a draft the browser warns first |
| Deleted | Can be undone for a few seconds. Deleting all asks first |
