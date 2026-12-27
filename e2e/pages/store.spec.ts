// 매장 손님 화면 (/[slug]/...) — 없는 매장 처리
import { test, expect } from "../fixtures";

test("없는 매장 주소는 404", async ({ page }) => {
  const res = await page.goto("/e2e-no-store");
  expect(res!.status()).toBe(404);
});

for (const sub of ["menu", "products", "cart", "consult"]) {
  test(`없는 매장의 /${sub} 도 404 화면`, async ({ page }) => {
    await page.goto(`/e2e-no-store/${sub}`);
    // 로딩 화면(loading.tsx)이 있는 페이지는 응답을 먼저 보내서 상태 코드가 200일 수 있다 — 화면으로 확인
    await expect(page.getByRole("heading", { name: "404" })).toBeVisible();
  });
}

// 실제 매장 데이터가 있는 손님 화면은 e2e/testdb/store-customer.spec.ts (테스트 DB)
