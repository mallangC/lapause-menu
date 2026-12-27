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

test("매장 정보 입력 미리보기 /setup/preview", async ({ page, pageErrors }) => {
  await openOk(page, "/setup/preview");
  await expect(page.getByRole("heading", { level: 1 })).toContainText("반가워요, 사장님!");
  expectNoPageErrors(pageErrors);
});
