// 손님 카드 결제 — 토스는 가짜(e2e/toss-mock.cjs). 우리 서버가 토스 응답을 제대로 다루는지 본다.
// 결제창 화면 흐름 1번 + 서버 판단(승인·거절·금액 불일치·중복·위조)은 결제 API에 바로 보낸다.
import { expect, test } from "../fixtures";
import { dbValue } from "../helpers";
import { OWNER, STORE } from "../testData";
import { fakeTossWindow, payKey, tomorrowKST, tossCalls } from "../toss";

const PRICE = 50000;
const ITEM = {
  productId: STORE.firstProductId,
  name: STORE.products[0],
  price: PRICE,
  image_url: null,
  product_type: "꽃다발",
  bag_included: false,
  quantity: 1,
  shoppingBagCount: 0,
  preservativeCount: 0,
  messageCardCount: 0,
  messageCardContents: [],
};

/** 장바구니 주문 API(/api/order)에 보내는 내용 — 결제창에서 돌아온 브라우저가 보내는 것과 같은 모양 */
const orderBody = (paymentKey: string, over: Record<string, unknown> = {}) => ({
  slug: STORE.slug,
  companyName: STORE.name,
  items: [ITEM],
  orderer: { name: "결제손님", phone: "01088880000" },
  deliveryType: "픽업",
  delivery: null,
  desiredDate: tomorrowKST(),
  desiredTime: "12:00",
  requests: "",
  finalPrice: PRICE,
  paymentKey,
  paymentOrderId: `order-${paymentKey}`,
  paymentAmount: PRICE,
  ...over,
});

const ordersWith = (paymentKey: string) => Number(dbValue(`select count(*) from reservations where payment_id = '${paymentKey}'`));

test.describe("장바구니 결제 화면", () => {
  const cartItem = { ...ITEM, checked: true };

  test.beforeEach(async ({ page }) => {
    await page.addInitScript(
      ([key, value]) => localStorage.setItem(key, value),
      [`cart_${STORE.slug}`, JSON.stringify([cartItem])],
    );
  });

  /** 주문서를 채우고 결제하기를 누른다 */
  async function fillAndPay(page: import("@playwright/test").Page, gift: "fill" | "skip", phone = "01099990000") {
    await page.goto(`/${STORE.slug}/cart/checkout`);
    // 1단계 선물 정보 — 고르고 다음, 또는 건너뛰기
    if (gift === "fill") {
      await page.getByRole("button", { name: "축하", exact: true }).click();
      await page.getByRole("button", { name: "여성", exact: true }).click();
      await page.getByRole("button", { name: "30대", exact: true }).click();
      await page.getByRole("button", { name: "다음", exact: true }).click();
    } else {
      await page.getByRole("button", { name: "건너뛰기" }).click();
    }
    await page.getByPlaceholder("홍길동").first().fill("화면손님");
    await page.getByPlaceholder("010-1234-5678").first().fill(phone);
    await page.getByRole("button", { name: "픽업", exact: true }).click();

    // 달력에서 내일 — 다음 달로 넘어가면 달을 넘긴다
    const tomorrow = tomorrowKST();
    const day = Number(tomorrow.slice(8, 10));
    if (day === 1) await page.locator(".react-datepicker__navigation--next").click();
    await page
      .locator(`.react-datepicker__day--${String(day).padStart(3, "0")}:not(.react-datepicker__day--outside-month)`)
      .click();
    // 사장님이 오늘 꽃 색을 등록해 둔 날이면(대시보드 테스트가 등록한다) 가까운 날짜는 색을 골라야 한다
    const leaveIt = page.getByRole("button", { name: "사장님께 맡길게요" }).filter({ visible: true });
    if (await leaveIt.count()) await leaveIt.first().click();

    // 날짜를 고르면 시간이 비워지므로, 고른 시간이 실제로 선택됐는지 확인한다
    const slot = page.getByRole("button", { name: "12:00", exact: true });
    await slot.click();
    await expect(slot).toHaveClass(/bg-gold-500/);

    // 동의 두 개 (화면 크기에 따라 보이는 결제 상자 하나)
    const box = page.locator("label").filter({ visible: true });
    await box.filter({ hasText: "개인정보" }).first().click();
    await box.filter({ hasText: "환불" }).first().click();
    const pay = page.getByRole("button", { name: `${PRICE.toLocaleString()}원 결제하기` }).filter({ visible: true });
    await expect(pay).toBeEnabled();
    await pay.click();
  }

  test("결제가 승인되면 완료 화면이 나오고 주문이 결제 완료로 저장된다 @mobile", async ({ page }) => {
    const key = payKey("ok", "ui");
    await fakeTossWindow(page, { paymentKey: key });
    await fillAndPay(page, "fill");

    await expect(page.getByRole("heading", { name: "결제가 완료되었습니다" })).toBeVisible({ timeout: 20_000 });
    await expect(page.getByRole("link", { name: "주문 진행 확인하기" })).toBeVisible();
    expect(
      dbValue(`select paid || '|' || paid_amount || '|' || orderer_name || '|' || purpose || '|' || recipient_gender || '|' || recipient_age from reservations where payment_id = '${key}'`),
    ).toBe(`true|${PRICE}|화면손님|축하|여성|30대`);

    // 손님 주문 확인 페이지까지
    await page.getByRole("link", { name: "주문 진행 확인하기" }).click();
    await expect(page).toHaveURL(new RegExp(`/${STORE.slug}/order/`));
    await expect(page.getByText(STORE.products[0]).first()).toBeVisible();
  });

  test("결제창을 닫으면 안내가 나오고 입력한 주문서가 그대로 남는다", async ({ page }) => {
    await fakeTossWindow(page, "cancel");
    await fillAndPay(page, "skip", "01099991111");

    await expect(page.getByText("사용자에 의해 결제가 취소되었습니다.").filter({ visible: true }).first()).toBeVisible({ timeout: 20_000 });
    await expect(page.getByPlaceholder("홍길동").first()).toHaveValue("화면손님");
    expect(Number(dbValue(`select count(*) from reservations where orderer_phone = '01099991111'`))).toBe(0);
  });
});

test.describe("결제 승인 — 서버 판단", () => {
  test("승인되면 결제 금액·결제 키와 함께 주문이 저장된다", async ({ request }) => {
    const key = payKey("ok");
    const res = await request.post("/api/order", { data: orderBody(key) });
    expect(res.status()).toBe(200);
    expect((await res.json()).success).toBe(true);

    expect(dbValue(`select status || '|' || paid || '|' || paid_amount || '|' || final_price from reservations where payment_id = '${key}'`)).toBe(
      `미확인|true|${PRICE}|${PRICE}`,
    );
    const confirm = tossCalls(key).filter((c) => c.path === "/v1/payments/confirm");
    expect(confirm).toHaveLength(1);
    expect(confirm[0].body.amount).toBe(PRICE);
  });

  test("같은 결제로 두 번 보내도 주문은 하나만 남고 토스 승인도 한 번만 한다", async ({ request }) => {
    const key = payKey("ok", "dup");
    const first = await (await request.post("/api/order", { data: orderBody(key) })).json();
    const second = await (await request.post("/api/order", { data: orderBody(key) })).json();
    expect(second.reservationId).toBe(first.reservationId);
    expect(ordersWith(key)).toBe(1);
    expect(tossCalls(key).filter((c) => c.path === "/v1/payments/confirm")).toHaveLength(1);
  });

  test("카드가 거절되면 토스 안내가 나오고 주문은 저장되지 않는다", async ({ request }) => {
    const key = payKey("reject");
    const res = await request.post("/api/order", { data: orderBody(key) });
    expect(res.status()).toBe(400);
    expect((await res.json()).error).toContain("한도초과");
    expect(ordersWith(key)).toBe(0);
  });

  test("토스가 승인한 금액이 주문 금액과 다르면 결제를 취소하고 주문은 저장하지 않는다", async ({ request }) => {
    const key = payKey("less");
    const res = await request.post("/api/order", { data: orderBody(key) });
    expect(res.status()).toBe(400);
    expect((await res.json()).error).toContain("결제를 취소했습니다");
    expect(ordersWith(key)).toBe(0);
    expect(tossCalls(key).filter((c) => c.path.endsWith("/cancel"))).toHaveLength(1);
  });

  test("입금 대기처럼 완료되지 않은 결제는 주문으로 받지 않는다", async ({ request }) => {
    const key = payKey("waiting");
    const res = await request.post("/api/order", { data: orderBody(key) });
    expect(res.status()).toBe(400);
    expect((await res.json()).error).toBe("결제가 완료되지 않았습니다.");
    expect(ordersWith(key)).toBe(0);
  });

  test("손님이 금액을 낮춰 보내면 토스 승인 전에 막는다", async ({ request }) => {
    const key = payKey("ok", "cheap");
    const res = await request.post("/api/order", { data: orderBody(key, { finalPrice: 1000, paymentAmount: 1000 }) });
    expect(res.status()).toBe(400);
    expect((await res.json()).error).toContain("주문 금액이 올바르지 않습니다");
    expect(tossCalls(key)).toHaveLength(0);
    expect(ordersWith(key)).toBe(0);
  });

  test("결제창 금액과 주문 금액이 다르면 토스 승인 전에 막는다", async ({ request }) => {
    const key = payKey("ok", "mismatch");
    const res = await request.post("/api/order", { data: orderBody(key, { paymentAmount: PRICE - 1 }) });
    expect(res.status()).toBe(400);
    expect((await res.json()).error).toBe("결제 금액이 주문 금액과 다릅니다.");
    expect(tossCalls(key)).toHaveLength(0);
  });

  test("숨긴 상품은 결제 승인 전에 막는다", async ({ request }) => {
    const key = payKey("ok", "hidden");
    const hidden = { ...ITEM, productId: "44444444-0000-0000-0000-000000000009", name: STORE.hiddenProduct, price: 30000 };
    const res = await request.post("/api/order", { data: orderBody(key, { items: [hidden], finalPrice: 30000, paymentAmount: 30000 }) });
    expect(res.status()).toBeGreaterThanOrEqual(400);
    expect(tossCalls(key)).toHaveLength(0);
    expect(ordersWith(key)).toBe(0);
  });
});

test.describe("사장님이 결제된 주문을 취소하면 환불", () => {
  test.use({ storageState: OWNER.state });

  test("취소하면 토스 환불이 요청되고 예약이 취소된다", async ({ page }) => {
    const key = payKey("ok", "refund");
    const { reservationId } = await (await page.request.post("/api/order", { data: orderBody(key) })).json();

    const res = await page.request.patch(`/api/reservation/${reservationId}/status`, {
      data: { status: "취소", previousStatus: "미확인", cancelReason: "테스트 취소" },
    });
    expect(res.status()).toBe(200);
    expect(dbValue(`select status from reservations where id = '${reservationId}'`)).toBe("취소");
    const cancel = tossCalls(key).filter((c) => c.path.endsWith("/cancel"));
    expect(cancel).toHaveLength(1);
    expect(cancel[0].body.cancelReason).toBe("테스트 취소");
  });

  test("토스 환불이 실패하면 예약은 취소되지 않고 오류가 나온다", async ({ page }) => {
    const key = payKey("ok", "cancelfail");
    const { reservationId } = await (await page.request.post("/api/order", { data: orderBody(key) })).json();

    const res = await page.request.patch(`/api/reservation/${reservationId}/status`, {
      data: { status: "취소", previousStatus: "미확인", cancelReason: "테스트 취소" },
    });
    expect(res.status()).toBe(500);
    expect((await res.json()).error).toContain("환불 실패");
    expect(dbValue(`select status from reservations where id = '${reservationId}'`)).toBe("미확인");
  });
});

test.describe("결제 링크", () => {
  // 한 예약으로 순서대로 — 금액 부족 → 거절 → 승인 → 다시 결제
  test.describe.configure({ mode: "serial" });
  const token = "e2e-paylink-open";
  const linkPaid = () => dbValue(`select paid from reservations where id = '77777777-0000-0000-0000-000000000001'`);

  test("결제 링크 화면이 열리고 결제 금액이 보인다", async ({ page }) => {
    await page.goto(`/${STORE.slug}/pay/${token}`);
    await expect(page.getByText("50,000원").first()).toBeVisible();
  });

  test("주문 금액보다 적게 결제하면 막는다", async ({ request }) => {
    const res = await request.post("/api/pay-link/confirm", { data: { token, paymentKey: payKey("ok", "link"), orderId: "o1", amount: 40000 } });
    expect(res.status()).toBe(400);
    expect(linkPaid()).toBe("f");
  });

  test("카드가 거절되면 결제 전 그대로 남는다", async ({ request }) => {
    const res = await request.post("/api/pay-link/confirm", { data: { token, paymentKey: payKey("reject", "link"), orderId: "o2", amount: PRICE } });
    expect(res.status()).toBe(400);
    expect(linkPaid()).toBe("f");
  });

  test("승인되면 결제 완료로 바뀌고 링크는 더 쓸 수 없다", async ({ request }) => {
    const key = payKey("ok", "link");
    const res = await request.post("/api/pay-link/confirm", { data: { token, paymentKey: key, orderId: "o3", amount: PRICE } });
    expect(res.status()).toBe(200);
    expect(
      dbValue(`select paid || '|' || paid_amount || '|' || payment_id || '|' || order_path || '|' || coalesce(payment_token, '없음') from reservations where id = '77777777-0000-0000-0000-000000000001'`),
    ).toBe(`true|${PRICE}|${key}|pay_link|없음`);

    const again = await request.post("/api/pay-link/confirm", { data: { token, paymentKey: payKey("ok", "link"), orderId: "o4", amount: PRICE } });
    expect(again.status()).toBe(404);
  });

  test("만료된 결제 링크는 결제할 수 없다", async ({ request }) => {
    const res = await request.post("/api/pay-link/confirm", {
      data: { token: "e2e-paylink-expired", paymentKey: payKey("ok", "expired"), orderId: "o5", amount: PRICE },
    });
    expect(res.status()).toBe(400);
    expect((await res.json()).error).toBe("만료된 결제 링크입니다.");
  });
});
