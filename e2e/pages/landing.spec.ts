// 소개 첫 화면 (/)
import { test, expect, openOk, expectNoPageErrors } from "../fixtures";

test.describe("소개 첫 화면 /", () => {
  test("첫 화면 문구와 시작하기 버튼이 보인다 @mobile", async ({ page, pageErrors }) => {
    await openOk(page, "/");
    await expect(page.getByRole("heading", { level: 1 })).toContainText("반복되는 상담은");
    await expect(page.getByRole("link", { name: /30일 무료로 시작하기/ }).first()).toBeVisible();
    expectNoPageErrors(pageErrors);
  });

  test("로그인 링크를 누르면 로그인 화면으로 간다", async ({ page }) => {
    await openOk(page, "/");
    await page.getByRole("link", { name: "로그인", exact: true }).first().click();
    await expect(page).toHaveURL(/\/login/);
  });

  test("/preview 는 첫 화면의 체험 영역(#try)으로 보낸다", async ({ page }) => {
    await page.goto("/preview");
    await expect(page).toHaveURL(/\/#try$/);
  });
});
