import { render, screen } from "@testing-library/react-native";
import { act } from "react";
import { createMMKV } from "react-native-mmkv";
import { BACKGROUNDS } from "@/lib/background";
import { parseLookPrefs } from "@/lib/look-fields";
import { ThemeProvider, useTheme } from "../theme/ThemeProvider";
import { Txt } from "../ui/Txt";
import { Backdrop, isPicture } from "./Backdrop";
import { backdropXml } from "./backdrop-svg";
import { oklchFrom, turn } from "./color";
import { DEFAULT_LOOK, getLook, setLook } from "./store";

const ACCENT = "#4d4da7";
const page = { accent: ACCENT, ink: "#111111", paper: "#fafafa", width: 400, height: 800 };

it("the colour math round-trips and turns the hue", () => {
  expect(oklchFrom(ACCENT, (c) => c)).toBe(ACCENT);
  let red = { l: 0, c: 0, h: 0 };
  oklchFrom("#ff0000", (c) => (red = c));
  expect([red.l, red.c, red.h].map((v) => Number(v.toFixed(2)))).toEqual([0.63, 0.26, 29.23]);
  expect(turn(ACCENT, 70)).not.toBe(ACCENT);
});

it("every background is drawn or is a picture, at page and tile size, with no broken number", () => {
  for (const bg of BACKGROUNDS)
    for (const size of [page, { ...page, width: 100, height: 80, preview: true }]) {
      const xml = backdropXml(bg, size);
      expect([bg, xml === null]).toEqual([bg, bg === "liso" || isPicture(bg)]);
      if (xml) expect([bg, /NaN|undefined|Infinity/.test(xml)]).toEqual([bg, false]);
    }
});

it("a change shows at once everywhere, and is written on the phone for the next launch", async () => {
  const Probe = () => { const t = useTheme(); return <Txt>{`${t.isDark} ${t.colors.accent}`}</Txt>; };
  await render(<ThemeProvider><Backdrop /><Probe /></ThemeProvider>);
  expect(screen.queryByTestId("backdrop", { includeHiddenElements: true })).toBeNull();
  await act(async () => setLook({ theme: "dark", color: "sakura", background: "olas", strength: 50 }));
  expect(screen.getByText(/^true/)).toBeTruthy();
  expect(screen.getByTestId("backdrop", { includeHiddenElements: true }).props.style.opacity).toBe(0.5);
  expect(parseLookPrefs(createMMKV({ id: "look" }).getString("kizuna:look"))).toMatchObject({ theme: "dark", color: "sakura", background: "olas", strength: 50 });
  expect(getLook()).toEqual({ ...DEFAULT_LOOK, theme: "dark", color: "sakura", background: "olas", strength: 50 });
  await act(async () => setLook(DEFAULT_LOOK));
});
