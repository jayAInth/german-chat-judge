import { checkChat, checkInput } from "@/lib/judge/check";
import { liveRoute } from "@/lib/live/route";

export const maxDuration = 60;
export const POST = liveRoute({ input: checkInput, maxBytes: 64_000, run: checkChat });
