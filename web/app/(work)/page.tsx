import { Inbox } from "@/components/inbox";
import { examples } from "@/lib/saved";

export default function Page() {
  return <Inbox finished={examples.results} date={examples.date} />;
}
