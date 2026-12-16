import { CaretLeft } from "@phosphor-icons/react/dist/ssr";
import type { Metadata } from "next";
import { LoadFailed } from "@/components/LoadFailed";
import { OfflineLink } from "@/components/OfflineLink";
import { Card } from "@/components/ui/Card";
import { ListSection } from "@/components/ui/ListRow";
import {
  FEEDBACK_KIND_LABEL,
  FEEDBACK_STATUS_LABEL,
  isFeedbackStatus,
  type FeedbackKind,
} from "@/lib/feedback/feedback";
import { createServerClient } from "@/lib/supabase/server";
import { FeedbackForm } from "./FeedbackForm";

export const metadata: Metadata = { title: "Reportar un problema o sugerir algo" };

const dateFmt = new Intl.DateTimeFormat("es-CL", { day: "numeric", month: "short", year: "numeric" });

export default async function ComentariosPage() {
  const supabase = await createServerClient();
  const { data, error } = await supabase
    .from("feedback")
    .select("id, kind, body, status, created_at")
    .order("created_at", { ascending: false })
    .limit(20);

  return (
    <main className="mx-auto flex max-w-md flex-col gap-6 px-5 pb-10 pt-1">
      <div className="flex flex-col gap-1">
        <OfflineLink href="/perfil/ajustes" className="-ml-1 flex h-11 w-fit items-center gap-1 pr-2 text-[17px] text-accent">
          <CaretLeft size={20} weight="light" aria-hidden />
          Ajustes
        </OfflineLink>
        <h1 className="text-display font-semibold text-ink">Reportar un problema o sugerir algo</h1>
      </div>

      <FeedbackForm />

      <ListSection id="comentarios-envios" label="Tus envíos">
        {error ? (
          <div className="border-b border-line px-4 py-3">
            <LoadFailed href="/perfil/comentarios" />
          </div>
        ) : !data || data.length === 0 ? (
          <p className="px-4 py-3 text-small text-muted">Todavía no enviaste nada.</p>
        ) : (
          data.map((f) => (
            <Card key={f.id} className="flex flex-col gap-2 p-4">
              <div className="flex items-center justify-between gap-2 text-small text-muted">
                <span>
                  {FEEDBACK_KIND_LABEL[f.kind as FeedbackKind] ?? f.kind} · {dateFmt.format(new Date(f.created_at))}
                </span>
                <span className="rounded-full bg-field px-2 py-0.5 text-ink">
                  {isFeedbackStatus(f.status) ? FEEDBACK_STATUS_LABEL[f.status] : f.status}
                </span>
              </div>
              <p className="whitespace-pre-wrap break-words text-body text-ink">{f.body}</p>
            </Card>
          ))
        )}
      </ListSection>
    </main>
  );
}
