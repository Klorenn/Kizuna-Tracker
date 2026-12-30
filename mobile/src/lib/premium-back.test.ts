import { leavePremium, PREMIUM_RETURN_PATH } from "./premium-back";

// A push or a link can open Plus first: with no history router.back() does nothing and "‹ Perfil" looked dead.
function fakeRouter(canGoBack: boolean) {
  return { canGoBack: jest.fn(() => canGoBack), back: jest.fn(), replace: jest.fn() };
}

test("with no history it returns to the settings screen", () => {
  const router = fakeRouter(false);
  leavePremium(router);
  expect(router.back).not.toHaveBeenCalled();
  expect(router.replace).toHaveBeenCalledWith(PREMIUM_RETURN_PATH);
  expect(PREMIUM_RETURN_PATH).toBe("/perfil/ajustes");
});

test("with history it goes back", () => {
  const router = fakeRouter(true);
  leavePremium(router);
  expect(router.back).toHaveBeenCalled();
  expect(router.replace).not.toHaveBeenCalled();
});
