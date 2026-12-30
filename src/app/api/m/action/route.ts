import { requireUser } from "@/lib/mobile-auth";
import { redirectPath, reviveArgs } from "@/lib/mobile-action-wire";
import { verifyJwt } from "@/lib/supabase/bearer";
import { createActionClient } from "@/lib/supabase/request-client";
import { runWithClient } from "@/lib/supabase/request-context";
import { respond } from "@/lib/widget-http";
import { findAction } from "./registry";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

const MAX_JSON = 256_000;
const MAX_FORM = 6 * 1024 * 1024;

async function readCall(request: Request): Promise<{ name: unknown; args: unknown[] } | null> {
  if (Number(request.headers.get("content-length") ?? 0) > MAX_FORM) return null;
  try {
    if (request.headers.get("content-type")?.startsWith("multipart/form-data")) {
      const form = await request.formData();
      const args = reviveArgs(JSON.parse(String(form.get("args"))), (part) => {
        const f = form.get(part);
        return f instanceof File ? f : null;
      });
      return args && { name: form.get("name"), args };
    }
    const text = await request.text();
    if (text.length > MAX_JSON) return null;
    const body = JSON.parse(text) as { name?: unknown; args?: unknown } | null;
    const args = reviveArgs(body?.args ?? []);
    return args && { name: body?.name, args };
  } catch {
    return null;
  }
}

/**
 * The native app's writes: runs one of the web's server actions as the owner of the bearer JWT, with the same checks,
 * messages and notifications. A `redirect()` inside the action comes back as a path for the app to open.
 */
export async function POST(request: Request) {
  const auth = await requireUser(request.headers, { verify: verifyJwt });
  if (!auth.ok) return respond({ status: 401, body: { ok: false, error: "unauthorized" } });
  const call = await readCall(request);
  if (!call) return respond({ status: 400, body: { ok: false, error: "invalid_body" } });
  const action = findAction(call.name);
  if (!action) return respond({ status: 404, body: { ok: false, error: "unknown_action" } });
  try {
    const value = await runWithClient(createActionClient(auth.jwt), () => action(...call.args));
    return respond({ status: 200, body: { ok: true, value: value ?? null } });
  } catch (e) {
    const path = redirectPath(e);
    if (path !== null) return respond({ status: 200, body: { ok: true, redirect: path } });
    console.error("mobile action failed", call.name, e);
    return respond({ status: 503, body: { ok: false, error: "unavailable" } });
  }
}
