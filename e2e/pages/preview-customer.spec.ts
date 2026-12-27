// 손님 화면 미리보기 (/preview/customer/...) — 목업 매장이라 실제 데이터를 쓰지 않는다
import { test, expect, openOk, expectNoPageErrors } from "../fixtures";

test.describe("손님 화면 미리보기", () => {
  test("홈 — 첫 화면 안내 코치와 매장 인사말 @mobile", async ({ page, pageErrors }) => {
    await openOk(page, "/preview/customer");
    await expect(page.getByText("채팅으로 상담하는 첫 화면이에요")).toBeVisible();
    await expect(page.getByText("안녕하세요, Brand Name입니다.")).toBeVisible();
    expectNoPageErrors(pageErrors);
  });

  test("메뉴 — 상품 종류와 상품 목록이 보인다 @mobile", async ({ page, pageErrors }) => {
    await openOk(page, "/preview/customer/menu");
    await expect(page.getByText("전체 상품").first()).toBeVisible();
    await expect(page.getByText("꽃다발").first()).toBeVisible();
    await expect(page.getByText(/\d{1,3}(,\d{3})+원/).first()).toBeVisible();
    expectNoPageErrors(pageErrors);
  });

  test("메뉴에서 상품을 누르면 상품 상세가 열린다", async ({ page, pageErrors }) => {
    await openOk(page, "/preview/customer/menu");
    // 첫 방문 설명(코치) 창을 닫는다 — 사장님이 보는 안내라 건너뛰기가 있어야 한다
    await page.getByRole("button", { name: "건너뛰기" }).click();
    // 상품 카드는 링크가 아니라 누르면 이동하는 카드 — 첫 상품의 가격을 누른다
    await page.getByText(/\d{1,3}(,\d{3})+원/).first().click();
    await expect(page).toHaveURL(/\/preview\/customer\/products\/[^/]+$/);
    await expect(page.getByText(/\d{1,3}(,\d{3})+원/).first()).toBeVisible();
    expectNoPageErrors(pageErrors);
  });

  test("없는 상품 번호는 404", async ({ page }) => {
    const res = await page.goto("/preview/customer/products/e2e-no-product");
    expect(res!.status()).toBe(404);
  });

  test("장바구니 — 제목이 보인다", async ({ page, pageErrors }) => {
    await openOk(page, "/preview/customer/cart");
    await expect(page.getByRole("heading", { level: 1 })).toContainText("장바구니");
    expectNoPageErrors(pageErrors);
  });

  test("주문하기 — 고른 상품이 없으면 장바구니로 돌아가기 안내", async ({ page }) => {
    await openOk(page, "/preview/customer/cart/checkout");
    await expect(page.getByText("선택된 상품이 없습니다.")).toBeVisible();
    await page.getByText("장바구니로 돌아가기").click();
    await expect(page).toHaveURL(/\/preview\/customer\/cart$/);
  });

  test("맞춤 주문 — 1단계 선물 정보 선택지가 보인다 @mobile", async ({ page, pageErrors }) => {
    await openOk(page, "/preview/customer/consult");
    await expect(page.getByText("선물 정보").filter({ visible: true }).first()).toBeVisible();
    await expect(page.getByText("선물 목적").filter({ visible: true }).first()).toBeVisible();
    await expect(page.getByText("받는 분 연령대").filter({ visible: true }).first()).toBeVisible();
    expectNoPageErrors(pageErrors);
  });

  test("준비 중인 화면은 COMING SOON 안내", async ({ page }) => {
    await openOk(page, "/preview/customer/checkout");
    await expect(page.getByText("COMING SOON")).toBeVisible();
  });
});
