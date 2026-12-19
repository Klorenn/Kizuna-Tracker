import { CaretLeft } from "@phosphor-icons/react/dist/ssr";
import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { ExploreGroups } from "./ExploreGroups";
import { LoadFailed } from "@/components/LoadFailed";
import { OfflineLink } from "@/components/OfflineLink";
import { EXPLORE_PAGE_SIZE, loadExploreGroups } from "@/lib/groups-data";
import { getSessionUser } from "@/lib/viewer";

export const metadata: Metadata = { title: "Explorar grupos" };

const LONG_QUERY_COPY = "Esa búsqueda es demasiado larga.";

export default async function ExplorarGruposPage({ searchParams }: { searchParams: Promise<{ q?: string | string[] }> }) {
  const { q: rawQ } = await searchParams;
  const q = typeof rawQ === "string" ? rawQ.trim() : "";
  const user = await getSessionUser();
  if (!user) redirect("/bienvenida");

  const tooLong = q.length > 40;
  const query = q === "" ? null : q;
  const here = query ? `/grupos/explorar?q=${encodeURIComponent(q)}` : "/grupos/explorar";
  const result = tooLong ? null : await loadExploreGroups(query, 0, EXPLORE_PAGE_SIZE);

  return (
    <main className="mx-auto flex max-w-md flex-col gap-4 px-5 pb-6 pt-1">
      <div className="flex flex-col gap-1">
        <OfflineLink href="/grupos" className="-ml-1 flex h-11 w-fit items-center gap-1 pr-2 text-body text-accent">
          <CaretLeft size={20} weight="light" aria-hidden />
          Grupos
        </OfflineLink>
        <h1 className="text-display font-semibold text-ink">Explorar grupos</h1>
      </div>

      <form action="/grupos/explorar" role="search" className="flex">
        <label className="flex h-12 w-full items-center gap-3 rounded-lg bg-field px-4 focus-within:ring-2 focus-within:ring-inset focus-within:ring-accent">
          <span className="sr-only">Buscar por nombre</span>
          <input
            name="q"
            defaultValue={q}
            placeholder="Buscar por nombre"
            autoCapitalize="none"
            autoCorrect="off"
            maxLength={41}
            className="min-w-0 flex-1 bg-transparent text-body text-ink outline-none placeholder:text-muted"
          />
        </label>
      </form>

      {tooLong ? (
        <p role="status" className="text-body text-muted">
          {LONG_QUERY_COPY}
        </p>
      ) : result && !result.ok ? (
        <LoadFailed href={here} />
      ) : result ? (
        <ExploreGroups
          key={query ?? ""}
          groups={result.data.groups}
          query={query}
          retryHref={here}
          hasMore={result.data.hasMore}
        />
      ) : (
        <LoadFailed href={here} />
      )}
    </main>
  );
}
