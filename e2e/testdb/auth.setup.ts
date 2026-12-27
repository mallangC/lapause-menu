// 로그인 상태 저장 — 사장님·운영자로 한 번씩 로그인해 쿠키를 e2e/.auth/*.json 에 남긴다 (테스트 DB 전용)
import { test as setup, expect } from "@playwright/test";
import { CRUD, OWNER, OPERATOR, PASSWORD, STORE } from "../testData";

for (const { who, account, landing } of [
  { who: "사장님", account: OWNER, landing: new RegExp(`/${STORE.slug}/admin/dashboard`) },
  { who: "운영자", account: OPERATOR, landing: /\/admin\/dashboard/ },
  { who: "CRUD 매장 사장님", account: CRUD, landing: new RegExp(`/${CRUD.slug}/admin/dashboard`) },
]) {
  setup(`${who} 로그인`, async ({ page }) => {
    await page.goto("/login");
    await page.getByPlaceholder("이메일").fill(account.email);
    await page.getByPlaceholder("비밀번호").fill(PASSWORD);
    await page.locator('button[type="submit"]').click();
    await expect(page).toHaveURL(landing, { timeout: 30_000 });
    await page.context().storageState({ path: account.state });
  });
}
