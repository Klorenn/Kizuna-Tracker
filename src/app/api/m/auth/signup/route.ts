import { checkUsername, signUp } from "@/app/(auth)/registro/actions";
import { guestAction } from "@/lib/mobile-guest-action";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

/** Native sign-up: `{username}` asks if a handle is free, `{input}` creates the account and returns its session. */
export function POST(request: Request) {
  return guestAction(request, (body) =>
    "username" in body ? checkUsername(body.username as string) : signUp(body.input as Parameters<typeof signUp>[0]),
  );
}
