// 운영자 대시보드 (/admin/dashboard)
import { test, expect, expectNoPageErrors } from "../fixtures";
import { OPERATOR, OWNER, STORE } from "../testData";

test.describe("운영자", () => {
  test.use({ storageState: OPERATOR.state });

  test("현황 탭에 전체 매장 수가 보인다", async ({ page, pageErrors }) => {
    await page.goto("/admin/dashboard");
    // 불러오는 중 화면에도 같은 제목이 있어, 내용(전체 매장)이 나온 뒤에 확인한다
    await expect(page.getByText("전체 매장")).toBeVisible();
    await expect(page.getByText("운영자 대시보드").filter({ visible: true }).first()).toBeVisible();
    expectNoPageErrors(pageErrors);
  });

  test("매장 관리 탭에 테스트 매장이 보인다", async ({ page, pageErrors }) => {
    await page.goto("/admin/dashboard");
    await page.getByRole("button", { name: "매장 관리" }).click();
    await expect(page.getByText(STORE.name).filter({ visible: true }).first()).toBeVisible();
    expectNoPageErrors(pageErrors);
  });
});

test.describe("사장님 계정", () => {
  test.use({ storageState: OWNER.state });

  test("사장님은 운영자 대시보드에 들어갈 수 없다 — 자기 매장 대시보드로 간다", async ({ page }) => {
    await page.goto("/admin/dashboard");
    await expect(page).toHaveURL(new RegExp(`/${STORE.slug}/admin/dashboard`));
    await expect(page.getByText("운영자 대시보드")).toHaveCount(0);
  });
});
