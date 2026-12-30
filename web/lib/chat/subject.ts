/** A short subject from the first message. Half of all chats start with the same greeting, which says nothing in a list. */
export function subject(message: string): string {
  const text = message.replace(/\s+/g, " ").trim();
  const rest = text.replace(/^(?:guten (?:tag|morgen|abend)|hallo|hi|hey|moin)[^,.!?]{0,24}[,.!]\s*/i, "") || text;
  const line = rest.charAt(0).toUpperCase() + rest.slice(1);
  return line.length > 60 ? `${line.slice(0, 58).trimEnd()}…` : line;
}
