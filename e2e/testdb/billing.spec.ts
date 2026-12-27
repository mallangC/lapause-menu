// 사장님 구독 결제 — 카드 등록(빌링키) 뒤 처리. 토스는 가짜(e2e/toss-mock.cjs).
// 카드 인증창은 토스 화면이라, 인증을 마치고 돌아온 브라우저가 보내는 요청(/api/billing/confirm-auth)부터 확인한다.
import { expect, test } from "../fixtures";
import { dbValue, submitLogin } from "../helpers";
import { OWNER } from "../testData";
import { tossCalls } from "../toss";

const MONTHLY = 13900; // src/lib/constants.ts PLAN_PRICES.monthly
const ACCOUNTS = {
  trial: { email: "billtrial@e2e.test", slug: "e2e-billtrial", companyId: "66666666-0000-0000-0000-000000000008" },
  expired: { email: "billexpired@e2e.test", slug: "e2e-billexpired", companyId: "66666666-0000-0000-0000-000000000009" },
  decline: { email: "billdecline@e2e.test", slug: "e2e-billdecline", companyId: "66666666-0000-0000-0000-000000000010" },
};

const sub = (companyId: string, cols: string) => dbValue(`select ${cols} from company_subscriptions where company_id = '${companyId}'`);
const confirmAuth = (companyId: string, authKey: string) => ({
  data: { companyId, subscriptionPlan: "monthly", authKey, customerKey: companyId },
});

async function login(page: import("@playwright/test").Page, a: { email: string; slug: string }) {
  await submitLogin(page, a.email);
  await expect(page).toHaveURL(new RegExp(`/${a.slug}/admin/dashboard`));
}

test("로그인하지 않으면 카드를 등록할 수 없다", async ({ request }) => {
  const res = await request.post("/api/billing/confirm-auth", confirmAuth(ACCOUNTS.trial.companyId, "e2e_ok_nologin"));
  expect(res.status()).toBe(401);
});

test.describe("다른 매장", () => {
  test.use({ storageState: OWNER.state });
  test("다른 사장님 매장으로는 카드를 등록할 수 없다", async ({ page }) => {
    const res = await page.request.post("/api/billing/confirm-auth", confirmAuth(ACCOUNTS.expired.companyId, "e2e_ok_other"));
    expect(res.status()).toBe(404);
    expect(sub(ACCOUNTS.expired.companyId, "plan")).toBe("none");
  });
});

test("무료 체험 중 카드를 등록하면 결제 없이 카드만 저장되고 체험은 그대로", async ({ page }) => {
  const a = ACCOUNTS.trial;
  const trialEnds = sub(a.companyId, "trial_ends_at");
  await login(page, a);

  const authKey = `e2e_ok_trial${Date.now()}`;
  const res = await page.request.post("/api/billing/confirm-auth", confirmAuth(a.companyId, authKey));
  expect(res.status()).toBe(200);
  expect(await res.json()).toMatchObject({ ok: true, trial: true });

  expect(sub(a.companyId, "plan || '|' || billing_key || '|' || coalesce(plan_expires_at::text, '없음')")).toBe(`monthly|bk_${authKey}|없음`);
  expect(sub(a.companyId, "trial_ends_at")).toBe(trialEnds);
  // 정기결제 요청은 가지 않는다
  expect(tossCalls(`bk_${authKey}`).filter((c) => c.path.startsWith("/v1/billing/bk_"))).toHaveLength(0);
});

test("체험이 끝난 매장은 카드 인증이 실패하면 그대로, 성공하면 바로 결제되고 30일 이용", async ({ page }) => {
  const a = ACCOUNTS.expired;
  await login(page, a);

  // 실패 — 카드 인증 실패면 아무것도 바뀌지 않는다
  const bad = await page.request.post("/api/billing/confirm-auth", confirmAuth(a.companyId, `e2e_bad_${Date.now()}`));
  expect(bad.status()).toBe(400);
  expect(sub(a.companyId, "plan")).toBe("none");

  // 성공 — 바로 결제
  const authKey = `e2e_ok_resub${Date.now()}`;
  const res = await page.request.post("/api/billing/confirm-auth", confirmAuth(a.companyId, authKey));
  expect(res.status()).toBe(200);
  expect(await res.json()).toMatchObject({ ok: true, trial: false });

  expect(sub(a.companyId, "plan")).toBe("monthly");
  const days = Number(sub(a.companyId, "round(extract(epoch from plan_expires_at - now()) / 86400)"));
  expect(days).toBe(30);
  const charge = tossCalls(`bk_${authKey}`).filter((c) => c.path === `/v1/billing/bk_${authKey}`);
  expect(charge).toHaveLength(1);
  expect(charge[0].body.amount).toBe(MONTHLY);
  expect(dbValue(`select amount || '|' || success from billing_logs where company_id = '${a.companyId}' and amount > 0`)).toBe(`${MONTHLY}|true`);

  // 손님 메뉴판이 다시 열린다
  await page.goto(`/${a.slug}`);
  await expect(page.getByRole("heading", { name: "현재 메뉴 운영이 중단되었습니다" })).toHaveCount(0);

  // 버튼을 또 눌러도 두 번 결제되지 않는다
  const twice = await page.request.post("/api/billing/confirm-auth", confirmAuth(a.companyId, `e2e_ok_twice${Date.now()}`));
  expect(twice.status()).toBe(409);
});

test("체험이 끝난 매장에서 카드사가 결제를 거절하면 구독이 시작되지 않는다", async ({ page }) => {
  const a = ACCOUNTS.decline;
  await login(page, a);

  const authKey = `e2e_ok_decline${Date.now()}`;
  const res = await page.request.post("/api/billing/confirm-auth", confirmAuth(a.companyId, authKey));
  expect(res.status()).toBe(400);
  expect((await res.json()).error).toBe("카드사에서 결제를 거절했습니다.");

  expect(sub(a.companyId, "coalesce(plan_expires_at::text, '없음')")).toBe("없음");
  expect(dbValue(`select success || '|' || error_message from billing_logs where company_id = '${a.companyId}'`)).toBe("false|카드사에서 결제를 거절했습니다.");
  // 결제가 안 됐으니 손님 메뉴판은 계속 닫혀 있어야 한다
  expect(sub(a.companyId, "plan")).toBe("none");
  await page.goto(`/${a.slug}`);
  await expect(page.getByRole("heading", { name: "현재 메뉴 운영이 중단되었습니다" })).toBeVisible();
});
