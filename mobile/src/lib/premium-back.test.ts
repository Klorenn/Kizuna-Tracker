import { leavePremium, PREMIUM_RETURN_PATH } from "./premium-back";

// The web opens Plus with router.replace("/premium") (WebScreen onNative): under the root Slot there is no
// history, so router.back() did nothing and "‹ Perfil" looked dead (beta report, Android WebView).
function fakeRouter(canGoBack: boolean) {
  return { canGoBack: jest.fn(() => canGoBack), back: jest.fn(), replace: jest.fn() };
}

test("with no history it returns to the web settings screen", () => {
  const router = fakeRouter(false);
  leavePremium(router, 42);
  expect(router.back).not.toHaveBeenCalled();
  expect(router.replace).toHaveBeenCalledWith(`/?path=${encodeURIComponent(PREMIUM_RETURN_PATH)}&n=42`);
  expect(PREMIUM_RETURN_PATH).toBe("/perfil/ajustes");
});

test("with history it goes back", () => {
  const router = fakeRouter(true);
  leavePremium(router);
  expect(router.back).toHaveBeenCalled();
  expect(router.replace).not.toHaveBeenCalled();
});
