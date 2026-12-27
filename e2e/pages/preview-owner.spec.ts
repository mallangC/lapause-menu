// 사장님 화면 미리보기 (/preview/owner) · 매장 정보 입력 미리보기 (/setup/preview)
import { test, expect, openOk, expectNoPageErrors } from "../fixtures";

test.describe("사장님 화면 미리보기 /preview/owner", () => {
  test("대시보드와 왼쪽 메뉴가 보인다", async ({ page, pageErrors }) => {
    await openOk(page, "/preview/owner");
    for (const menu of ["대시보드", "예약 관리", "문의 관리", "상품 관리", "통계", "매장 정보"]) {
      await expect(page.getByText(menu, { exact: true }).filter({ visible: true }).first()).toBeVisible();
    }
    await expect(page.getByText("링크 공유")).toBeVisible();
    expectNoPageErrors(pageErrors);
  });
});

test("통계 미리보기 — 검색으로 찾아온 방문은 '직접 검색'으로 따로 보인다", async ({ page, pageErrors }) => {
  await openOk(page, "/preview/owner");
  await page.getByRole("button", { name: "건너뛰기" }).click(); // 첫 안내 닫기
  await page.getByText("통계", { exact: true }).filter({ visible: true }).first().click();
  const naverSearch = page.locator("li").filter({ hasText: "네이버 검색" }).filter({ visible: true }).first();
  await expect(naverSearch).toBeVisible();
  await expect(naverSearch.getByText("직접 검색")).toBeVisible();
  // 사장님 링크 채널(인스타그램)에는 붙지 않는다
  const instagram = page.locator("li").filter({ hasText: "인스타그램" }).filter({ visible: true }).first();
  await expect(instagram.getByText("직접 검색")).toHaveCount(0);
  expectNoPageErrors(pageErrors);
});

test("매장 정보 입력 미리보기 /setup/preview", async ({ page, pageErrors }) => {
  await openOk(page, "/setup/preview");
  await expect(page.getByRole("heading", { level: 1 })).toContainText("반가워요, 사장님!");
  expectNoPageErrors(pageErrors);
});
