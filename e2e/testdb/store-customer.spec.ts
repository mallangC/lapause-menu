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

// 유입 출처 — 채널 표시(?utm_source=)가 없으면 넘어온 사이트로 정한다 (사장님 통계 '유입 분석')
test.describe("유입 출처 기억", () => {
  const savedSource = (page: import("@playwright/test").Page) =>
    page.evaluate((key) => {
      const raw = localStorage.getItem(key);
      return raw ? (JSON.parse(raw) as { source: string }).source : null;
    }, `flo_traffic_source_${STORE.slug}`);

  for (const [from, expected] of [
    ["https://m.search.naver.com/search.naver?query=%EA%BD%83%EC%A7%91", "naver_search"],
    ["https://www.google.co.kr/", "google_search"],
    ["https://search.daum.net/search?q=x", "daum_search"],
    ["https://m.place.naver.com/place/123", "naver"],
    ["https://l.instagram.com/", "instagram"],
  ] as const) {
    test(`${new URL(from).hostname} 에서 오면 ${expected}`, async ({ page }) => {
      await page.goto(base, { referer: from });
      await expect.poll(() => savedSource(page)).toBe(expected);
    });
  }

  test("채널 표시가 있으면 검색에서 왔어도 채널이 먼저", async ({ page }) => {
    await page.goto(`${base}?utm_source=kakao`, { referer: "https://www.google.com/" });
    await expect.poll(() => savedSource(page)).toBe("kakao");
  });

  test("출처가 없거나 모르는 사이트면 기억하지 않는다 (직접 유입)", async ({ page }) => {
    await page.goto(base);
    await page.waitForTimeout(500);
    expect(await savedSource(page)).toBeNull();
    await page.goto(base, { referer: "https://example.com/somewhere" });
    await page.waitForTimeout(500);
    expect(await savedSource(page)).toBeNull();
  });

  test("검색으로 들어온 뒤 매장 안에서 이동해도 검색 출처가 유지된다", async ({ page }) => {
    await page.goto(base, { referer: "https://search.naver.com/search.naver?query=x" });
    await expect.poll(() => savedSource(page)).toBe("naver_search");
    await page.goto(`${base}/menu`, { referer: `http://localhost:3100${base}` });
    await page.waitForTimeout(500);
    expect(await savedSource(page)).toBe("naver_search");
  });
});
