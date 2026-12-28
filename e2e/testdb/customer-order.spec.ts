// 손님 주문 흐름 — 메뉴에서 고른 상품이 결제(또는 무통장 입금 접수)까지 이어지는지 화면으로 확인한다
// 토스 결제창은 가짜(e2e/toss.ts). 무통장 입금은 IP당 1분 3건 제한이 있어 화면 테스트는 한 번만 한다.
import type { Page } from "@playwright/test";
import { expect, test } from "../fixtures";
import { dbValue } from "../helpers";
import { confirmFlowerNotice, fillOrderForm, payButton } from "../orderForm";
import { STORE } from "../testData";
import { fakeTossWindow, payKey, tossCalls } from "../toss";

const base = `/${STORE.slug}`;
const ROSE = { id: STORE.firstProductId, name: STORE.products[0], price: 50000 };
const BASKET = { name: STORE.products[2], price: 120000 };

/** 손님 전화번호 — 데스크톱·모바일이 같은 테스트를 돌려도 주문이 섞이지 않게 화면마다 다르게 */
const phoneOf = (n: number) => `0106${test.info().project.name === "mobile" ? 1 : 0}00000${n}`;

/** 이 전화번호로 저장된 주문 한 줄의 칸들 (없으면 빈 글자) */
const orderOf = (phone: string, cols: string) => dbValue(`select ${cols} from reservations where orderer_phone = '${phone}'`);
const ordersOf = (phone: string) => Number(dbValue(`select count(*) from reservations where orderer_phone = '${phone}'`));

/** 상품 상세에서 수량을 n개로 */
async function setQuantity(page: Page, n: number) {
  const plus = page.locator("span", { hasText: /^수량$/ }).filter({ visible: true }).locator("xpath=..").getByRole("button").last();
  for (let i = 1; i < n; i++) await plus.click();
}

const cartRows = (page: Page) => page.evaluate((key) => JSON.parse(localStorage.getItem(key) ?? "[]") as { name: string; quantity: number }[], `cart_${STORE.slug}`);

test.describe("상품 상세 → 장바구니 → 결제", () => {
  test("수량을 바꿔 담으면 장바구니에 그 수량과 금액으로 들어가고, 장바구니에서 늘리고 줄이고 지울 수 있다", async ({ page }) => {
    await page.goto(`${base}/products/${ROSE.id}`);
    await setQuantity(page, 2);
    await expect(page.getByText("100,000원").filter({ visible: true }).first()).toBeVisible();
    await page.getByRole("button", { name: "장바구니 담기" }).click();
    await expect(page.getByRole("button", { name: "담겼습니다 ✓" })).toBeVisible();
    expect(await cartRows(page)).toMatchObject([{ name: ROSE.name, quantity: 2 }]);

    await page.goto(`${base}/cart`);
    const bar = page.locator("div.fixed.bottom-0");
    await expect(bar.getByText("100,000원")).toBeVisible();

    // 담긴 상품이 하나라 수량·삭제 칸도 하나
    const controls = page.locator("div.flex.flex-col.items-end.gap-2");
    const qty = controls.locator("> div.flex.items-center.gap-2");
    await qty.getByRole("button").last().click(); // +
    await expect(bar.getByText("150,000원")).toBeVisible();
    await qty.getByRole("button").first().click(); // −
    await expect(bar.getByText("100,000원")).toBeVisible();
    expect((await cartRows(page))[0].quantity).toBe(2);

    // 지우기 (X) — 장바구니가 비고 주문하기를 누를 수 없다
    await controls.locator("> button").click();
    await expect.poll(() => cartRows(page)).toEqual([]);
    await expect(page.getByRole("button", { name: "주문하기" })).toHaveCount(0);
  });

  test("담은 상품을 주문하기 → 생화 안내 확인 → 주문서 → 카드 결제까지 하면 장바구니 주문으로 저장된다 @mobile", async ({ page }) => {
    const phone = phoneOf(1);
    const key = payKey("ok", "cartui");
    await fakeTossWindow(page, { paymentKey: key });

    await page.goto(`${base}/products/${ROSE.id}`);
    await setQuantity(page, 2);
    await page.getByRole("button", { name: "장바구니 담기" }).click();
    await page.goto(`${base}/cart`);
    await page.getByRole("button", { name: "주문하기" }).click();
    await confirmFlowerNotice(page);
    await expect(page).toHaveURL(new RegExp(`${base}/cart/checkout$`));

    await page.getByRole("button", { name: "건너뛰기" }).click();
    await fillOrderForm(page, { name: "장바구니손님", phone });
    await payButton(page, ROSE.price * 2).click();

    await expect(page.getByRole("heading", { name: "결제가 완료되었습니다" })).toBeVisible({ timeout: 20_000 });
    expect(orderOf(phone, `order_path || '|' || paid || '|' || paid_amount || '|' || coalesce(payment_method, '카드') || '|' || (items::text like '%${ROSE.name}%')`)).toBe(
      `cart|true|${ROSE.price * 2}|카드|true`,
    );
    // 결제가 끝나면 장바구니에서 주문한 상품이 빠진다
    await expect.poll(() => cartRows(page)).toEqual([]);
  });
});

test.describe("상품 상세 → 바로 예약하기", () => {
  test("1개면 맞춤 주문 화면으로 가서 선물 정보 → 주문서 → 카드 결제하고 '상품 상세' 주문으로 저장된다 @mobile", async ({ page }) => {
    const phone = phoneOf(2);
    const key = payKey("ok", "detail");
    await fakeTossWindow(page, { paymentKey: key });

    await page.goto(`${base}/products/${ROSE.id}`);
    await page.getByRole("button", { name: "바로 예약하기" }).click();
    await confirmFlowerNotice(page);
    await expect(page).toHaveURL(new RegExp(`${base}/consult\\?productId=${ROSE.id}`));

    // 1단계 선물 정보 → 바로 예약 확인 (상품을 이미 골랐으니 취향·상품 단계는 없다)
    await page.getByRole("button", { name: "감사", exact: true }).click();
    await page.getByRole("button", { name: "다음", exact: true }).click();
    await expect(page.getByText(ROSE.name).filter({ visible: true }).first()).toBeVisible();

    await fillOrderForm(page, { name: "바로예약손님", phone });
    await payButton(page, ROSE.price).click();

    await expect(page.getByRole("heading", { name: "결제가 완료되었습니다" })).toBeVisible({ timeout: 20_000 });
    expect(orderOf(phone, `order_path || '|' || paid || '|' || paid_amount || '|' || purpose || '|' || payment_id`)).toBe(
      `product_detail|true|${ROSE.price}|감사|${key}`,
    );
  });

  test("2개 이상이면 바로 예약 화면에서 결제하고, 담아 둔 장바구니는 그대로 남는다", async ({ page }) => {
    const phone = phoneOf(3);
    const key = payKey("ok", "direct");
    await fakeTossWindow(page, { paymentKey: key });

    // 장바구니에 다른 상품을 미리 담아 둔다
    await page.goto(`${base}/products/44444444-0000-0000-0000-000000000003`);
    await page.getByRole("button", { name: "장바구니 담기" }).click();
    await expect.poll(() => cartRows(page)).toHaveLength(1);

    await page.goto(`${base}/products/${ROSE.id}`);
    await setQuantity(page, 3);
    await page.getByRole("button", { name: "바로 예약하기" }).click();
    await confirmFlowerNotice(page);
    await expect(page).toHaveURL(new RegExp(`${base}/cart\\?direct=1`));
    await expect(page.getByRole("heading", { name: "바로 예약하기" })).toBeVisible();
    await expect(page.getByText(BASKET.name)).toHaveCount(0);

    await page.getByRole("button", { name: "주문하기" }).click();
    await expect(page).toHaveURL(new RegExp(`${base}/cart/checkout\\?direct=1`));
    await page.getByRole("button", { name: "건너뛰기" }).click();
    await fillOrderForm(page, { name: "여러개손님", phone });
    await payButton(page, ROSE.price * 3).click();

    await expect(page.getByRole("heading", { name: "결제가 완료되었습니다" })).toBeVisible({ timeout: 20_000 });
    expect(orderOf(phone, `paid || '|' || paid_amount || '|' || payment_id`)).toBe(`true|${ROSE.price * 3}|${key}`);
    expect(await cartRows(page)).toMatchObject([{ name: BASKET.name, quantity: 1 }]);
  });
});

test.describe("맞춤 주문 (선물 정보 → 취향·금액 → 추천 상품)", () => {
  test("취향을 다 고르기 전에는 추천 상품을 볼 수 없다", async ({ page }) => {
    await page.goto(`${base}/consult`);
    await page.getByRole("button", { name: "건너뛰기" }).click();
    const next = page.getByRole("button", { name: "추천 상품 보기" });
    await expect(next).toBeDisabled();
    await page.getByRole("button", { name: "꽃바구니", exact: true }).click();
    await page.getByRole("button", { name: "밝고 화사한", exact: true }).click();
    await expect(next).toBeDisabled();
    // 금액 '기타'는 직접 입력해야 넘어간다
    await page.getByRole("button", { name: "기타", exact: true }).last().click();
    await expect(next).toBeDisabled();
    await page.getByPlaceholder("직접 입력").fill("12");
    await expect(next).toBeEnabled();
  });

  test("추천에서 고른 상품을 무통장 입금으로 예약하면 입금 계좌가 나오고 결제 전 주문으로 저장된다 @mobile", async ({ page }) => {
    const phone = phoneOf(4);
    await page.goto(`${base}/consult`);
    await page.getByRole("button", { name: "축하", exact: true }).click();
    await page.getByRole("button", { name: "다음", exact: true }).click();

    await page.getByRole("button", { name: "꽃바구니", exact: true }).click();
    await page.getByRole("button", { name: "밝고 화사한", exact: true }).click();
    await page.getByRole("button", { name: "12만원", exact: true }).click();
    await page.getByRole("button", { name: "추천 상품 보기" }).click();

    const next = page.getByRole("button", { name: "다음", exact: true });
    await expect(next).toBeDisabled();
    await page.getByRole("button", { name: new RegExp(BASKET.name) }).click();
    await next.click();
    await confirmFlowerNotice(page);

    await fillOrderForm(page, { name: "입금손님", phone });
    await page.getByRole("button", { name: "무통장 입금" }).filter({ visible: true }).first().click();
    await payButton(page, BASKET.price, true).click();

    await expect(page.getByRole("heading", { name: "예약이 접수되었습니다" })).toBeVisible({ timeout: 20_000 });
    await expect(page.getByText("테스트은행").filter({ visible: true }).first()).toBeVisible();
    await expect(page.getByText("1002123456789").filter({ visible: true }).first()).toBeVisible();
    expect(orderOf(phone, `order_path || '|' || paid || '|' || payment_method || '|' || final_price || '|' || coalesce(payment_id, '없음') || '|' || purpose || '|' || cash_receipt_type`)).toBe(
      `recommend|false|transfer|${BASKET.price}|없음|축하|신청 안 함`,
    );
  });
});

test.describe("주문서 — 결제되면 안 되는 경우", () => {
  test("빈 칸이 있으면 결제창을 열지 않고 빠진 칸을 표시한다", async ({ page }) => {
    const key = payKey("ok", "empty");
    await fakeTossWindow(page, { paymentKey: key });
    await page.goto(`${base}/consult?productId=${ROSE.id}`);
    await page.getByRole("button", { name: "건너뛰기" }).click();

    await payButton(page, ROSE.price).click();
    await expect(page.getByText("이름 *필수").filter({ visible: true }).first()).toBeVisible();
    await expect(page.getByText("휴대전화 *필수").filter({ visible: true }).first()).toBeVisible();
    await expect(page).toHaveURL(new RegExp(`${base}/consult\\?productId=${ROSE.id}$`));
    expect(tossCalls(key)).toHaveLength(0);
  });

  test("카드가 거절되면 오류가 나오고 입력한 주문서가 남으며 주문은 저장되지 않는다", async ({ page }) => {
    const phone = phoneOf(5);
    await fakeTossWindow(page, { paymentKey: payKey("reject", "ui") });
    await page.goto(`${base}/consult?productId=${ROSE.id}`);
    await page.getByRole("button", { name: "건너뛰기" }).click();
    await fillOrderForm(page, { name: "거절손님", phone });
    await payButton(page, ROSE.price).click();

    await expect(page.getByText(/한도초과/).filter({ visible: true }).first()).toBeVisible({ timeout: 20_000 });
    await expect(page.getByPlaceholder("홍길동").first()).toHaveValue("거절손님");
    expect(ordersOf(phone)).toBe(0);
  });

  test("무통장 입금에서 현금영수증 번호가 틀리면 예약하지 않는다", async ({ page }) => {
    const phone = phoneOf(6);
    await page.goto(`${base}/consult?productId=${ROSE.id}`);
    await page.getByRole("button", { name: "건너뛰기" }).click();
    await fillOrderForm(page, { name: "영수증손님", phone });
    await page.getByRole("button", { name: "무통장 입금" }).filter({ visible: true }).first().click();
    await page.getByRole("button", { name: "지출증빙" }).filter({ visible: true }).first().click();
    await page.getByPlaceholder("123-45-67890").filter({ visible: true }).first().fill("12345");
    await payButton(page, ROSE.price, true).click();

    await expect(page.getByText("사업자등록번호 10자리를 입력해주세요.").filter({ visible: true }).first()).toBeVisible();
    expect(ordersOf(phone)).toBe(0);
  });
});

test.describe("맞춤 주문 API — 서버 판단", () => {
  const body = (over: Record<string, unknown> = {}) => ({
    slug: STORE.slug,
    companyName: STORE.name,
    form: {
      purpose: "", purposeCustom: "", recipientGender: "", recipientAge: "", relationship: "", relationshipCustom: "",
      productType: "", productTypeCustom: "", mood: "", budget: "", budgetCustom: "",
      deliveryType: "픽업", desiredDate: new Date(Date.now() + 33 * 3600_000).toISOString().slice(0, 10), desiredTime: "12:00",
      requests: "", messageCard: "없음", messageCardContent: "", shoppingBag: "없음", preservative: "없음",
    },
    product: { id: ROSE.id, name: ROSE.name, price: ROSE.price, product_type: "꽃다발", image_url: null, bag_included: false },
    orderer: { name: "API손님", phone: "01060000007" },
    delivery: null,
    finalPrice: ROSE.price,
    orderPath: "product_detail",
    ...over,
  });

  test("카드 결제 금액을 상품 값보다 낮춰 보내면 토스 승인 전에 막는다", async ({ request }) => {
    const key = payKey("ok", "lowconsult");
    const res = await request.post("/api/reservation", { data: body({ finalPrice: 1000, paymentKey: key, paymentOrderId: `o-${key}`, paymentAmount: 1000 }) });
    expect(res.status()).toBe(400);
    expect((await res.json()).error).toContain("결제 금액이 주문 금액보다 작습니다");
    expect(tossCalls(key)).toHaveLength(0);
    expect(Number(dbValue(`select count(*) from reservations where payment_id = '${key}'`))).toBe(0);
  });

  test("무통장 입금이라면서 결제 키를 같이 보내면 받지 않는다", async ({ request }) => {
    const key = payKey("ok", "mixed");
    const res = await request.post("/api/reservation", {
      data: body({ paymentMethod: "transfer", cashReceipt: { type: "신청 안 함", number: "" }, paymentKey: key, paymentOrderId: `o-${key}`, paymentAmount: ROSE.price }),
    });
    expect(res.status()).toBe(400);
    expect((await res.json()).error).toBe("결제 정보가 올바르지 않습니다.");
    expect(tossCalls(key)).toHaveLength(0);
  });

  test("숨긴 상품은 예약할 수 없다", async ({ request }) => {
    const key = payKey("ok", "hiddenconsult");
    const res = await request.post("/api/reservation", {
      data: body({
        product: { id: "44444444-0000-0000-0000-000000000009", name: STORE.hiddenProduct, price: 30000, product_type: "꽃다발", image_url: null, bag_included: false },
        finalPrice: 30000, paymentKey: key, paymentOrderId: `o-${key}`, paymentAmount: 30000,
      }),
    });
    expect(res.status()).toBeGreaterThanOrEqual(400);
    expect(tossCalls(key)).toHaveLength(0);
    expect(Number(dbValue(`select count(*) from reservations where payment_id = '${key}'`))).toBe(0);
  });
});
