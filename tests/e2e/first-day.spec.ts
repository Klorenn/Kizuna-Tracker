import { expect, test } from "@playwright/test";
import { randomHandle, signUp } from "./helpers";

test.skip(!process.env.E2E_SUPABASE, "needs the local stack");

/** "Primer día": empty Hoy quick start, one-tap habit, first check-in celebration (once). FIRST_DAY_SHOTS=<dir> also saves 375 px shots. */
test("first day: quick start, one-tap habit, first check-in celebration", async ({ page }) => {
  const dir = process.env.FIRST_DAY_SHOTS;
  await page.setViewportSize({ width: 375, height: 812 });
  await signUp(page, randomHandle("dia1"), "Primera");

  for (const scheme of ["light", "dark"] as const) {
    await page.emulateMedia({ colorScheme: scheme, reducedMotion: "reduce" });
    await page.goto("/");
    await expect(page.getByRole("heading", { name: "Elige tu primer hábito" })).toBeVisible();
    // the checklist waits while the quick start shows
    await expect(page.getByText("Empieza con Kizuna")).toHaveCount(0);
    await expect(page.getByRole("link", { name: "Crear el mío" })).toBeVisible();
    if (dir) await page.screenshot({ path: `${dir}/1-quickstart-${scheme}.png`, fullPage: true });
  }

  await page.emulateMedia({ colorScheme: "light", reducedMotion: "reduce" });
  await page.getByRole("button", { name: "Empezar con Dormir 8 h" }).click();
  const check = page.getByRole("checkbox", { name: "Dormir 8 h" });
  await expect(check).toBeVisible();
  await expect(page.getByRole("heading", { name: "Elige tu primer hábito" })).toHaveCount(0);
  await expect(page.getByText("Empieza con Kizuna")).toBeVisible();
  if (dir) await page.screenshot({ path: `${dir}/2-after-create-light.png`, fullPage: true });
  await page.emulateMedia({ colorScheme: "dark", reducedMotion: "reduce" });
  if (dir) await page.screenshot({ path: `${dir}/2-after-create-dark.png`, fullPage: true });

  await check.click();
  const dialog = page.getByRole("dialog", { name: "¡Primer check-in!" });
  await expect(dialog).toBeVisible();
  await expect(dialog.getByText("Mañana vuelve para empezar tu racha.")).toBeVisible();
  if (dir) await page.screenshot({ path: `${dir}/3-celebration-dark.png` });
  await page.emulateMedia({ colorScheme: "light", reducedMotion: "reduce" });
  if (dir) await page.screenshot({ path: `${dir}/3-celebration-light.png` });
  await dialog.getByRole("button", { name: "Listo" }).click();
  await expect(dialog).toHaveCount(0);

  // never twice: a reload (same check-in, flag stored) shows nothing
  await page.reload();
  await expect(page.getByRole("heading", { name: "Hoy" })).toBeVisible();
  await page.waitForTimeout(500);
  await expect(page.getByRole("dialog", { name: "¡Primer check-in!" })).toHaveCount(0);
});
