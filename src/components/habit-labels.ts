import type { IconKey, Visibility } from "@/domain/presets";

export const ICON_LABEL: Record<IconKey, string> = {
  barbell: "Pesas",
  drop: "Gota",
  "book-open": "Libro abierto",
  book: "Libro",
  laptop: "Laptop",
  desk: "Escritorio",
  television: "Televisión",
  "sneaker-move": "Zapatilla",
  moon: "Luna",
  "fork-knife": "Cubiertos",
  flame: "Llama",
  target: "Objetivo",
  clock: "Reloj",
  timer: "Temporizador",
  "calendar-blank": "Calendario",
  bell: "Campana",
  camera: "Cámara",
  "pencil-simple": "Lápiz",
  gear: "Engranaje",
  trophy: "Trofeo",
  "chart-bar": "Gráfico",
  house: "Casa",
  users: "Personas",
  "globe-simple": "Globo",
  image: "Imagen",
  receipt: "Recibo",
  flag: "Bandera",
  check: "Check",
};

export const VISIBILITY_LABEL: Record<Visibility, string> = {
  private: "Solo yo",
  friends: "Amigos",
  public: "Público",
};

export const VISIBILITY_HELP: Record<Visibility, string> = {
  private: "Solo tú ves este hábito y tus fotos.",
  friends: "Tus amigos ven tu racha y tus fotos. Las fotos nunca son públicas.",
  public: "Tu racha aparece en tu perfil público. Las fotos nunca son públicas.",
};
