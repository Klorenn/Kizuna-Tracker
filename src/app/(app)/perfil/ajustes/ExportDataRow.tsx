import { DownloadSimple } from "@phosphor-icons/react/dist/ssr";
import { ListRow } from "@/components/ui/ListRow";

/** Ajustes > Tus datos: the basic check-in CSV, free for everyone (GET /api/export/checkins, cookie session). */
export function ExportDataRow() {
  return (
    <ListRow
      href="/api/export/checkins"
      download
      icon={<DownloadSimple size={20} weight="light" />}
      label="Exportar mis datos (CSV)"
      hint="Tus registros de hábitos: fecha, hábito y hora. Sin fotos."
    />
  );
}
