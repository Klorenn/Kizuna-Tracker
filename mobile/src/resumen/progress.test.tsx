import { fireEvent, render, screen } from "@testing-library/react-native";
import { CardioProgress } from "./CardioProgress";
import { ReadingProgress } from "./ReadingProgress";
import { TimeProgress } from "./TimeProgress";
import { WorkoutProgress } from "./WorkoutProgress";

const mockPush = jest.fn();
jest.mock("expo-router", () => ({ useRouter: () => ({ push: mockPush }) }));
const base = { habitId: "h", month: "2026-12", today: "2026-12-15" };

it("the PROGRESO cards link to the day's entry and to the month view", async () => {
  await render(
    <>
      <ReadingProgress {...base} books={[{ id: "b", title: "Dune", author: null, totalPages: 400, status: "reading", finishedOn: null }]} entries={[{ date: "2026-12-02", bookId: "b", fromPage: 0, toPage: 40 }]} todayEntry={{ logged: true }} />
      <WorkoutProgress {...base} exercises={[]} sets={[]} sessions={[]} visits={[]} todayEntry={null} pendingDate="2026-12-10" />
      <CardioProgress {...base} entries={[]} todayEntry={null} />
      <TimeProgress {...base} entries={[]} todayEntry={null} />
    </>,
  );
  expect(screen.getByText(/página 40 de 400/i)).toBeTruthy();
  await fireEvent.press(screen.getByLabelText("Editar registro de hoy"));
  expect(mockPush).toHaveBeenLastCalledWith("/habitos/h/lectura?fecha=2026-12-15");
  await fireEvent.press(screen.getByLabelText("Registrar entrenamiento · 10 de diciembre"));
  expect(mockPush).toHaveBeenLastCalledWith("/habitos/h/entrenamiento?fecha=2026-12-10");
  await fireEvent.press(screen.getByLabelText("Medir tiempo"));
  expect(mockPush).toHaveBeenLastCalledWith("/habitos/h/pomodoro");
  expect(JSON.stringify(screen.toJSON())).not.toContain("—");
});
