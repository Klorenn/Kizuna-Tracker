import { confirmRecovery, requestPasswordReset } from "@/app/(auth)/recuperar/actions";
import { guestAction } from "@/lib/mobile-guest-action";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

/** Native recovery: `{identifier}` sends the e-mail, `{token}` spends its link and returns the session. */
export function POST(request: Request) {
  return guestAction(request, (body) =>
    "token" in body ? confirmRecovery(body.token as string) : requestPasswordReset(body.identifier as string),
  );
}
