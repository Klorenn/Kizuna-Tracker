import {
  Barbell,
  Bell,
  Book,
  BookOpen,
  CalendarBlank,
  Camera,
  ChartBar,
  Check,
  Clock,
  Desk,
  Drop,
  Flag,
  Flame,
  ForkKnife,
  Gear,
  GlobeSimple,
  House,
  Image as ImageIcon,
  Laptop,
  Lock,
  Moon,
  PencilSimple,
  Receipt,
  SneakerMove,
  Target,
  Television,
  Timer,
  Trophy,
  Users,
} from "@phosphor-icons/react/dist/ssr";
import type { Icon } from "@phosphor-icons/react";
import type { IconKey, Visibility } from "@/domain/presets";
import { ICON_LABEL, VISIBILITY_LABEL } from "./habit-labels";

const ICONS: Record<IconKey, Icon> = {
  barbell: Barbell,
  drop: Drop,
  "book-open": BookOpen,
  book: Book,
  laptop: Laptop,
  desk: Desk,
  television: Television,
  "sneaker-move": SneakerMove,
  moon: Moon,
  "fork-knife": ForkKnife,
  flame: Flame,
  target: Target,
  clock: Clock,
  timer: Timer,
  "calendar-blank": CalendarBlank,
  bell: Bell,
  camera: Camera,
  "pencil-simple": PencilSimple,
  gear: Gear,
  trophy: Trophy,
  "chart-bar": ChartBar,
  house: House,
  users: Users,
  "globe-simple": GlobeSimple,
  image: ImageIcon,
  receipt: Receipt,
  flag: Flag,
  check: Check,
};

export { ICON_LABEL, VISIBILITY_LABEL };

export function HabitIcon({ name, size = 20 }: { name: IconKey; size?: number }) {
  const C = ICONS[name] ?? Target;
  return <C size={size} weight="light" aria-hidden />;
}

/** 14 px: lock = solo yo, users = amigos, globe = público. */
export function VisibilityIcon({ value, size = 14 }: { value: Visibility; size?: number }) {
  const C = value === "private" ? Lock : value === "public" ? GlobeSimple : Users;
  return <C size={size} weight="light" aria-label={VISIBILITY_LABEL[value]} role="img" />;
}
