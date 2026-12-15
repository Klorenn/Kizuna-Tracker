import { NextResponse } from "next/server";
import { siteOrigin } from "@/lib/site-url";
import { createServerClient } from "@/lib/supabase/server";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

/**
 * Where the recovery email points. The email template links here with `token_hash` (works in any
 * browser, e.g. when the reset was asked inside the Android app and the mail opens Chrome); the
 * person then confirms with a tap. A `code` link (the older template) only works in the browser
 * that asked for the reset, and is still exchanged here.
 */
export async function GET(request: Request) {
  const url = new URL(request.url);
  const supabase = await createServerClient();
  const code = url.searchParams.get("code");
  const tokenHash = url.searchParams.get("token_hash");
  const type = url.searchParams.get("type");
  let ok = false;
  if (code) {
    const { error } = await supabase.auth.exchangeCodeForSession(code);
    ok = !error;
  } else if (tokenHash && type === "recovery") {
    // not spent here: a mail scanner opening the link must not use it up. The person confirms with a tap.
    return NextResponse.redirect(new URL(`/recuperar/confirmar?token_hash=${encodeURIComponent(tokenHash)}`, siteOrigin(request.headers)), {
      headers: { "Cache-Control": "private, no-store", "Referrer-Policy": "no-referrer" },
    });
  }
  const next = ok ? "/recuperar/nueva" : "/recuperar?error=enlace";
  return NextResponse.redirect(new URL(next, siteOrigin(request.headers)), {
    headers: { "Cache-Control": "private, no-store", "Referrer-Policy": "no-referrer" },
  });
}
