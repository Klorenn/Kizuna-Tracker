import { act, fireEvent, render, screen } from "@testing-library/react-native";
import { Text } from "react-native";
import { PLAY_STORE_URL, UpdateGate } from "./UpdateGate";

const child = <Text>la app</Text>;

async function flush() {
  await act(async () => {
    await Promise.resolve();
  });
}

describe("UpdateGate", () => {
  it("shows the app while checking and when the version is fine", async () => {
    await render(
      <UpdateGate platform="android" installed="1.1.4" readMin={async () => "1.1.4"} openUrl={jest.fn()}>
        {child}
      </UpdateGate>,
    );
    expect(screen.getByText("la app")).toBeTruthy();
    await flush();
    expect(screen.getByText("la app")).toBeTruthy();
    expect(screen.queryByText("Actualiza Kizuna")).toBeNull();
  });
  it("blocks below the minimum and opens the Play Store listing", async () => {
    const openUrl = jest.fn();
    await render(
      <UpdateGate platform="android" installed="1.1.4" readMin={async () => "1.1.5"} openUrl={openUrl}>
        {child}
      </UpdateGate>,
    );
    await flush();
    expect(screen.getByText("Actualiza Kizuna")).toBeTruthy();
    expect(screen.queryByText("la app")).toBeNull();
    await fireEvent.press(screen.getByText("Actualizar en Google Play"));
    expect(openUrl).toHaveBeenCalledWith(PLAY_STORE_URL);
    expect(PLAY_STORE_URL).toBe("https://play.google.com/store/apps/details?id=com.kizunatracker.app");
  });
  it("fails open when the read fails", async () => {
    await render(
      <UpdateGate platform="android" installed="1.1.4" readMin={async () => Promise.reject(new Error("offline"))} openUrl={jest.fn()}>
        {child}
      </UpdateGate>,
    );
    await flush();
    expect(screen.getByText("la app")).toBeTruthy();
  });
  it("does not check outside Android", async () => {
    const readMin = jest.fn(async () => "9.9.9");
    await render(
      <UpdateGate platform="ios" installed="1.1.4" readMin={readMin} openUrl={jest.fn()}>
        {child}
      </UpdateGate>,
    );
    await flush();
    expect(readMin).not.toHaveBeenCalled();
    expect(screen.getByText("la app")).toBeTruthy();
  });
});
