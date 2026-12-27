// 상품 관리 탭 — 추가·수정·상태 바꾸기·삭제 (CRUD 전용 매장)
// 로그인·탭 열림은 login/owner-dashboard 테스트가 확인하므로 저장해 둔 로그인 상태로 바로 시작한다.
import type { Page } from "@playwright/test";
import { expect, test } from "../fixtures";
import { dbValue } from "../helpers";
import { CRUD } from "../testData";

test.use({ storageState: CRUD.state });

const productsTab = `/${CRUD.slug}/admin/dashboard?tab=products`;
const productCount = (name: string) => Number(dbValue(`select count(*) from products where company_id = '${CRUD.companyId}' and name = '${name}'`));
const productRow = (page: Page, name: string) => page.locator("tr").filter({ hasText: name });

/** 열린 상품 창 (추가·수정 공통) */
const productForm = (page: Page) => page.locator("form").filter({ hasText: "상품명" });
const nameInput = (page: Page) => productForm(page).locator('div:has(> label:has-text("상품명")) input');
const priceInput = (page: Page) => productForm(page).locator('input[placeholder="0"]').first();

async function openRowMenu(page: Page, name: string, action: "수정" | "복사" | "삭제") {
  await productRow(page, name).getByRole("button", { name: "관리" }).click();
  await page.getByRole("menuitem", { name: action }).click();
}

test("상품 추가 — 필수 칸이 비면 저장되지 않고, 채우면 목록과 손님 메뉴에 나온다", async ({ page }) => {
  const name = `E2E 새 상품 ${Date.now()}`;
  await page.goto(productsTab);
  await page.getByRole("button", { name: "+ 상품 추가" }).click();
  const form = productForm(page);
  await expect(form).toBeVisible();

  // 실패 — 상품명·색상 없이 추가
  await form.getByRole("button", { name: "상품 추가" }).click();
  await expect(form.locator("label", { hasText: "상품명" })).toHaveClass(/text-red-500/);
  await expect(form.locator("label", { hasText: /^색상/ })).toHaveClass(/text-red-500/);
  expect(productCount(name)).toBe(0);

  // 성공
  await nameInput(page).fill(name);
  await priceInput(page).fill("35000");
  await form.locator('div:has(> label:has-text("상품 유형")) button').first().click();
  await form.getByRole("button", { name: "꽃바구니", exact: true }).click();
  await form.getByRole("button", { name: "색상 선택" }).click();
  await form.getByRole("button", { name: "노란색" }).click();
  await form.locator("label", { hasText: "상품명" }).click(); // 색상 목록 닫기
  await form.getByRole("button", { name: "상품 추가" }).click();

  await expect(form).toBeHidden();
  await expect(productRow(page, name)).toBeVisible();
  expect(dbValue(`select price || '|' || product_type || '|' || array_to_string(flower_colors, ',') || '|' || status from products where name = '${name}'`)).toBe(
    "35000|꽃바구니|노란색|active",
  );

  // 손님 메뉴판에도
  await page.goto(`/${CRUD.slug}/menu`);
  await expect(page.getByText(name).first()).toBeVisible();
});

test("상품 수정 — 이름·가격을 바꾸면 저장되고, 취소하면 그대로", async ({ page }) => {
  const newName = `${CRUD.editProduct} 수정됨`;
  await page.goto(productsTab);

  // 취소 — 바꾼 내용이 저장되지 않는다
  await openRowMenu(page, CRUD.editProduct, "수정");
  await nameInput(page).fill("저장하면 안 되는 이름");
  await productForm(page).getByRole("button", { name: "취소" }).click();
  await expect(productForm(page)).toBeHidden();
  expect(productCount("저장하면 안 되는 이름")).toBe(0);

  // 저장
  await openRowMenu(page, CRUD.editProduct, "수정");
  const form = productForm(page);
  await nameInput(page).fill(newName);
  await priceInput(page).fill("45000");
  await form.getByRole("button", { name: "수정 완료" }).click();
  await expect(form).toBeHidden();

  await expect(productRow(page, newName)).toBeVisible();
  expect(dbValue(`select name || '|' || price from products where id = '88888888-0000-0000-0000-000000000001'`)).toBe(`${newName}|45000`);
  // 새로고침해도 남아 있다
  await page.reload();
  await expect(productRow(page, newName)).toBeVisible();
});

test("상품 상태 — 누르면 비활성화로 바뀌고 손님 메뉴에서 빠진다", async ({ page }) => {
  // 수정 테스트와 겹치지 않게 새 상품으로
  const name = `E2E 상태 상품 ${Date.now()}`;
  dbValue(`insert into products (company_id, name, price, product_type, flower_colors, wrapping_color) values ('${CRUD.companyId}', '${name}', 10000, '꽃다발', '{흰색}', '밝은 계열')`);
  await page.goto(productsTab);
  await productRow(page, name).getByRole("button", { name: /상태: 활성화/ }).click();
  await expect(productRow(page, name).getByRole("button", { name: /상태: 비활성화/ })).toBeVisible();
  await expect.poll(() => dbValue(`select status from products where name = '${name}'`)).toBe("inactive");

  await page.goto(`/${CRUD.slug}/menu`);
  await expect(page.getByText(name)).toHaveCount(0);
});

test("상품 삭제 — 확인 창에서 취소하면 남고, 확인하면 지워진다", async ({ page }) => {
  await page.goto(productsTab);

  page.once("dialog", (d) => d.dismiss());
  await openRowMenu(page, CRUD.deleteProduct, "삭제");
  await expect(productRow(page, CRUD.deleteProduct)).toBeVisible();
  expect(productCount(CRUD.deleteProduct)).toBe(1);

  page.once("dialog", (d) => d.accept());
  await openRowMenu(page, CRUD.deleteProduct, "삭제");
  await expect(productRow(page, CRUD.deleteProduct)).toHaveCount(0);
  await expect.poll(() => productCount(CRUD.deleteProduct)).toBe(0);
});

test("상품 복사 — 같은 내용으로 새 상품이 하나 더 생긴다", async ({ page }) => {
  const base = `E2E 복사 원본 ${Date.now()}`;
  dbValue(`insert into products (company_id, name, price, product_type, flower_colors, wrapping_color) values ('${CRUD.companyId}', '${base}', 22000, '꽃다발', '{보라색}', '밝은 계열')`);
  await page.goto(productsTab);
  await openRowMenu(page, base, "복사");
  const form = productForm(page);
  await nameInput(page).fill(`${base} 사본`);
  await form.getByRole("button", { name: "상품 추가" }).click();
  await expect(form).toBeHidden();
  expect(dbValue(`select price || '|' || array_to_string(flower_colors, ',') from products where name = '${base} 사본'`)).toBe("22000|보라색");
  expect(productCount(base)).toBe(1);
});
