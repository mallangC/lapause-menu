// 운영자 대시보드 (/admin/dashboard)
import { test, expect, expectNoPageErrors } from "../fixtures";
import { dbValue } from "../helpers";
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

  test("매장 관리 탭을 연 채 새 매장이 생기면 새로고침 버튼으로 바로 보인다", async ({ page }) => {
    await page.goto("/admin/dashboard");
    await page.getByRole("button", { name: "매장 관리" }).click();
    await expect(page.getByText(STORE.name).filter({ visible: true }).first()).toBeVisible();

    // 매장이 없는 테스트 계정(메일 미인증)에 매장을 만든다 — 끝나면 지운다
    const name = `새로가입꽃집${Date.now() % 100000}`;
    const owner = "55555555-0000-0000-0000-000000000006";
    dbValue(`insert into companies (name, slug, owner_id) values ('${name}', 'e2e-refresh-${Date.now()}', '${owner}')`);
    try {
      await expect(page.getByText(name)).toHaveCount(0);
      await page.getByRole("button", { name: "새로고침" }).filter({ visible: true }).first().click();
      await expect(page.getByText(name).filter({ visible: true }).first()).toBeVisible({ timeout: 15_000 });
    } finally {
      dbValue(`delete from companies where owner_id = '${owner}'`);
    }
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
