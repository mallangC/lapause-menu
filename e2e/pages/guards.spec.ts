// 로그인해야 들어갈 수 있는 화면 — 로그인하지 않으면 막혀야 한다
import { test, expect } from "../fixtures";

const toLogin = ["/plan", "/announcements", "/admin/dashboard"];
for (const path of toLogin) {
  test(`${path} — 로그인하지 않으면 로그인 화면으로 간다`, async ({ page }) => {
    await page.goto(path);
    await expect(page).toHaveURL(/\/login/);
  });
}

test("/setup — 로그인하지 않으면 첫 화면으로 간다", async ({ page }) => {
  await page.goto("/setup");
  await expect(page).toHaveURL(/\/$/);
});

for (const sub of ["dashboard", "onboarding", "verify-2fa"]) {
  test(`/[slug]/admin/${sub} — 로그인하지 않으면 매장 로그인으로 보낸다`, async ({ request }) => {
    const res = await request.get(`/e2e-no-store/admin/${sub}`, { maxRedirects: 0 });
    expect(res.status()).toBe(307);
    expect(res.headers()["location"]).toMatch(/\/e2e-no-store\/admin$/);
  });
}
