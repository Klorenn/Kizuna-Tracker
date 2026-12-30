import { render, screen } from "@testing-library/react-native";
import { barHeight, barPath, columns, monotonePath, stack } from "./geometry";
import { ComparisonBars, MonthlyBars, ProgressLine, StackedBars, WeekBars, WeeklyBars, WeightLine, linePoints, weightScale } from "./index";

const kg = (n: number) => `${n} kg`;

describe("geometry", () => {
  it("columns fill the width and segments stack without gaps", () => {
    const c = columns(6, 302, 4);
    expect(c[5].x + c[5].w).toBeCloseTo(302);
    const s = stack([3, 0, 1], 4, 100);
    expect(s).toEqual([{ y: 25, h: 75 }, { y: 25, h: 0 }, { y: 0, h: 25 }]);
  });
  it("a tiny value still shows; zero draws nothing", () => {
    expect([barHeight(1, 5000, 96), barHeight(0, 10, 96), barHeight(-10, 20, 96)]).toEqual([2, 0, 48]);
    expect(barPath({ x: 0, w: 10 }, 100, 50)).toContain("V54Q0 50 4 50");
    expect(barPath({ x: 0, w: 10 }, 100, 50, true)).toContain("V146Q0 150 4 150");
  });
  it("pace flips the axis: fewer seconds sit higher", () => {
    const [slow, fast] = linePoints([400, 300], true);
    expect(fast.y).toBeLessThan(slow.y);
    expect(linePoints([80, 90])[1].y).toBe(8);
    expect(linePoints([80])).toEqual([{ x: 160, y: 70 }]);
  });
  it("the weight curve goes through every point and stays flat at a peak", () => {
    const d = monotonePath([{ x: 0, y: 10 }, { x: 30, y: 0 }, { x: 60, y: 10 }]);
    expect(d).toMatch(/^M0 10C/);
    expect(d).toContain("20 0 30 0C40 0"); // horizontal tangent at the peak
    expect(d).toMatch(/60 10$/);
    expect(weightScale([70.2, 71])).toEqual({ lo: 69, hi: 72, ticks: [69, 71, 72] });
  });
});

describe("accessible summaries", () => {
  it("each chart is one image that says its data as the web does", async () => {
    await render(
      <>
        <WeeklyBars data={[{ weekStart: "2026-11-16", count: 2 }, { weekStart: "2026-11-23", count: 5 }]} target={3} color="salvia" />
        <MonthlyBars data={[{ month: "2026-10", count: 0 }, { month: "2026-11", count: 4 }]} color="salvia" />
        <StackedBars kind="week" rows={[{ bucket: "2026-11-23", total: 3, a: 1, b: 2 }]} series={[{ id: "a", name: "A", color: "rosa" }, { id: "b", name: "B", color: "cielo" }]} />
        <WeekBars data={[{ weekStart: "2026-11-02", value: 0 }, { weekStart: "2026-11-09", value: 12 }]} color="rosa" format={kg} label="Kg por semana" />
        <ComparisonBars data={[{ month: "2026-09", value: null }, { month: "2026-10", value: -5 }, { month: "2026-11", value: 40 }]} signed color="rosa" format={kg} label="Cambio" />
        <ProgressLine data={[{ date: "2026-11-02", bestKg: 60 }, { date: "2026-11-09", bestKg: 62.5 }]} color="rosa" label="Mejor peso" />
        <WeightLine data={[{ date: "2026-11-02", kg: 70 }]} today="2026-11-30" />
      </>,
    );
    for (const label of [
      "Check-ins por semana: S47 2, S48 5",
      "Check-ins por mes: Oct 0, Nov 4",
      "Check-ins por semana, todos los hábitos: S48 3",
      "Kg por semana: S45 0 kg, S46 12 kg",
      "Cambio: Sep sin dato, Oct -5 kg, Nov +40 kg",
      "Mejor peso: 2 de noviembre 60 kg, 9 de noviembre 62,5 kg",
    ])
      expect(screen.getByLabelText(label)).toBeTruthy();
    expect(screen.getByLabelText(/^Evolución del peso: 1 registro/)).toBeTruthy();
  });

  it("no data: a sentence, never an empty chart", async () => {
    await render(
      <>
        <MonthlyBars data={[{ month: "2026-11", count: 0 }]} color="rosa" />
        <WeekBars data={[{ weekStart: "2026-11-02", value: 0 }]} color="rosa" format={kg} label="Kg" />
        <ProgressLine data={[]} color="rosa" label="Mejor" />
      </>,
    );
    expect(screen.getByText(/Todavía no hay check-ins/)).toBeTruthy();
    expect(screen.getByText("Sin datos en las semanas de este mes.")).toBeTruthy();
    expect(screen.getByText("Todavía no hay datos para el gráfico.")).toBeTruthy();
  });
});
