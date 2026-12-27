// 테스트 매장 손님 화면 (/e2e-shop/...) — 로그인 없이 손님으로
import { test, expect, expectNoPageErrors } from "../fixtures";
import { STORE } from "../testData";

const base = `/${STORE.slug}`;

test("매장 홈이 열리고 매장 이름이 보인다 @mobile", async ({ page, pageErrors }) => {
  const res = await page.goto(base);
  expect(res!.status()).toBe(200);
  await expect(page.getByText(STORE.name).filter({ visible: true }).first()).toBeVisible();
  expectNoPageErrors(pageErrors);
});

test("메뉴에 판매 중인 상품만 보인다 @mobile", async ({ page, pageErrors }) => {
  await page.goto(`${base}/menu`);
  for (const name of STORE.products) {
    await expect(page.getByText(name).filter({ visible: true }).first()).toBeVisible();
  }
  await expect(page.getByText(STORE.hiddenProduct)).toHaveCount(0);
  expectNoPageErrors(pageErrors);
});

test("메뉴에서 상품을 누르면 상품 상세로 간다", async ({ page }) => {
  await page.goto(`${base}/menu`);
  await page.getByText(STORE.products[0]).filter({ visible: true }).first().click();
  await expect(page).toHaveURL(new RegExp(`/products/${STORE.firstProductId}`));
  await expect(page.getByText("50,000원").filter({ visible: true }).first()).toBeVisible();
});

test("상품 상세가 바로 열린다 @mobile", async ({ page, pageErrors }) => {
  const res = await page.goto(`${base}/products/${STORE.firstProductId}`);
  expect(res!.status()).toBe(200);
  await expect(page.getByText(STORE.products[0]).filter({ visible: true }).first()).toBeVisible();
  expectNoPageErrors(pageErrors);
});

test("숨긴 상품의 상세 주소는 열리지 않는다", async ({ page }) => {
  await page.goto(`${base}/products/44444444-0000-0000-0000-000000000009`);
  await expect(page.getByText("테스트 숨김 상품").filter({ visible: true })).toHaveCount(0);
});

test("장바구니가 열린다", async ({ page, pageErrors }) => {
  const res = await page.goto(`${base}/cart`);
  expect(res!.status()).toBe(200);
  expectNoPageErrors(pageErrors);
});

test("맞춤 주문 1단계가 열린다 @mobile", async ({ page, pageErrors }) => {
  await page.goto(`${base}/consult`);
  await expect(page.getByText("선물 목적").filter({ visible: true }).first()).toBeVisible();
  expectNoPageErrors(pageErrors);
});
