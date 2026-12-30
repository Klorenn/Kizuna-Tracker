import { useOpen } from "../nav/open-path";
import { Segmented } from "../ui";
import { useGoTo } from "./parts";

const OPTIONS = [
  { value: "retos", label: "Retos" },
  { value: "grupos", label: "Grupos" },
] as const;

/** The switch on top of /retos (a tab) and /grupos (a screen over it). */
export function RetosGruposSwitch({ current }: { current: "retos" | "grupos" }) {
  const open = useOpen();
  const goTo = useGoTo();
  return (
    <Segmented
      label="Retos y grupos"
      options={OPTIONS}
      value={current}
      onChange={(to) => {
        if (to === current) return;
        if (to === "grupos") open("/grupos");
        else goTo("/retos");
      }}
    />
  );
}
