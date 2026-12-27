// 로그인·회원가입·비밀번호 화면 (실제 로그인·가입 요청은 보내지 않는다)
import { test, expect, openOk, expectNoPageErrors } from "../fixtures";

test.describe("로그인 /login", () => {
  test("소셜 로그인 버튼과 이메일 로그인 폼이 보인다 @mobile", async ({ page, pageErrors }) => {
    await openOk(page, "/login");
    await expect(page.getByText("관리자 로그인")).toBeVisible();
    await expect(page.getByRole("button", { name: /Google로 계속하기/ })).toBeVisible();
    await expect(page.getByRole("button", { name: /카카오로 계속하기/ })).toBeVisible();
    await expect(page.locator('input[type="password"]')).toBeVisible();
    expectNoPageErrors(pageErrors);
  });

  test("비밀번호 찾기·회원가입으로 이동할 수 있다", async ({ page }) => {
    await openOk(page, "/login");
    await page.getByRole("link", { name: /비밀번호를 잊으셨나요/ }).click();
    await expect(page).toHaveURL(/\/forgot-password/);
    await openOk(page, "/login");
    await page.getByRole("link", { name: /이메일로 회원가입/ }).click();
    await expect(page).toHaveURL(/\/signup/);
  });
});

test("회원가입 /signup — 제목과 소셜 가입 버튼이 보인다", async ({ page, pageErrors }) => {
  await openOk(page, "/signup");
  await expect(page.getByRole("heading", { level: 1 })).toContainText("회원가입");
  await expect(page.getByRole("button", { name: /Google/ })).toBeVisible();
  expectNoPageErrors(pageErrors);
});

test("가입 메일 확인 /signup/verify", async ({ page }) => {
  await openOk(page, "/signup/verify");
  await expect(page.getByRole("heading", { level: 1 })).toContainText("메일함을 확인해주세요");
});

test("비밀번호 찾기 /forgot-password", async ({ page }) => {
  await openOk(page, "/forgot-password");
  await expect(page.getByRole("heading", { level: 1 })).toContainText("비밀번호 찾기");
  await expect(page.locator('input[type="email"]')).toBeVisible();
});

for (const path of ["/reset-password", "/auth/reset-password"]) {
  test(`새 비밀번호 설정 ${path}`, async ({ page }) => {
    await openOk(page, path);
    await expect(page.getByText("새 비밀번호 설정").first()).toBeVisible();
  });
}
