// 지출 관리 탭 — 지출 적기·고치기·지우기, 거래처 자동 저장·수정·삭제 (CRUD 전용 매장)
import type { Page } from "@playwright/test";
import { expect, test } from "../fixtures";
import { dbValue } from "../helpers";
import { CRUD } from "../testData";

test.use({ storageState: CRUD.state });
// 같은 매장의 지출 목록을 함께 쓰므로 순서대로
test.describe.configure({ mode: "serial" });

const expensesTab = `/${CRUD.slug}/admin/dashboard?tab=expenses`;
const expense = (item: string, cols: string) => dbValue(`select ${cols} from expenses where company_id = '${CRUD.companyId}' and item = '${item}'`);
const expenseRow = (page: Page, item: string) => page.locator("li").filter({ hasText: item }).filter({ visible: true });
const entry = (page: Page) => page.locator("div").filter({ has: page.getByText("지출 적기") }).last();

const ITEM = `E2E 장미 ${Date.now()}`;
const VENDOR = `E2E 꽃농장 ${Date.now()}`;

test("지출 적기 — 품목·총액이 비면 안내가 나오고, 다 적으면 목록에 저장되고 상호는 거래처로 저장된다", async ({ page }) => {
  await page.goto(expensesTab);
  const row = entry(page);

  // 실패 — 품목 없이
  await row.getByRole("button", { name: "추가", exact: true }).click();
  await expect(page.getByText("품목을 적어 주세요.")).toBeVisible();
  // 실패 — 총액 없이
  await row.getByLabel("품목").fill(ITEM);
  await row.getByRole("button", { name: "추가", exact: true }).click();
  await expect(page.getByText("총액을 적어 주세요.")).toBeVisible();
  expect(expense(ITEM, "count(*)")).toBe("0");

  // 성공
  await row.getByLabel("분류").selectOption({ index: 0 });
  await row.getByLabel("상호").fill(VENDOR);
  await row.getByLabel("품목").click(); // 추천 목록 닫기
  await row.getByLabel("갯수").fill("10");
  await row.getByLabel("총액").fill("50000");
  await row.getByRole("button", { name: "추가", exact: true }).click();

  await expect(expenseRow(page, ITEM)).toBeVisible();
  await expect.poll(() => expense(ITEM, "quantity || '|' || amount")).toBe("10|50000");
  expect(dbValue(`select count(*) from expense_vendors where company_id = '${CRUD.companyId}' and name = '${VENDOR}'`)).toBe("1");
  // 개당 금액
  await expect(expenseRow(page, ITEM).getByText("5,000원").first()).toBeVisible();
});

test("지출 고치기 — 총액·갯수를 바꾸면 저장된다", async ({ page }) => {
  await page.goto(expensesTab);
  await expenseRow(page, ITEM).getByRole("button", { name: "수정" }).click();
  const editing = page.locator("li").filter({ has: page.getByRole("button", { name: "저장" }) });
  await editing.getByLabel("갯수").fill("20");
  await editing.getByLabel("총액").fill("60000");
  await editing.getByRole("button", { name: "저장" }).click();

  await expect.poll(() => expense(ITEM, "quantity || '|' || amount")).toBe("20|60000");
  await page.reload();
  await expect(expenseRow(page, ITEM).getByText("60,000원").first()).toBeVisible();
});

test("지출 지우기 — 확인 창에서 취소하면 남고, 확인하면 지워진다", async ({ page }) => {
  await page.goto(expensesTab);

  page.once("dialog", (d) => d.dismiss());
  await expenseRow(page, ITEM).getByRole("button", { name: "삭제" }).click();
  await expect(expenseRow(page, ITEM)).toBeVisible();
  expect(expense(ITEM, "count(*)")).toBe("1");

  page.once("dialog", (d) => d.accept());
  await expenseRow(page, ITEM).getByRole("button", { name: "삭제" }).click();
  await expect(expenseRow(page, ITEM)).toHaveCount(0);
  await expect.poll(() => expense(ITEM, "count(*)")).toBe("0");
});

test("거래처 — 정보를 고치면 저장되고, 지우면 사라진다", async ({ page }) => {
  await page.goto(expensesTab);
  await page.getByRole("button", { name: "거래처 관리" }).click();
  const vendor = page.locator("li").filter({ has: page.getByRole("button", { name: new RegExp(VENDOR) }) });
  await vendor.getByRole("button", { name: new RegExp(VENDOR) }).click();

  await vendor.getByRole("button", { name: "정보 수정" }).click();
  await vendor.getByLabel("구매처").fill("양재 꽃시장");
  await vendor.getByLabel("전화번호").fill("01012345678");
  await vendor.getByRole("button", { name: "저장" }).click();
  await expect
    .poll(() => dbValue(`select place || '|' || phone from expense_vendors where company_id = '${CRUD.companyId}' and name = '${VENDOR}'`))
    .toMatch(/^양재 꽃시장\|010-?1234-?5678$/);

  page.once("dialog", (d) => d.accept());
  await vendor.getByRole("button", { name: "삭제" }).click();
  await expect.poll(() => dbValue(`select count(*) from expense_vendors where company_id = '${CRUD.companyId}' and name = '${VENDOR}'`)).toBe("0");
});
