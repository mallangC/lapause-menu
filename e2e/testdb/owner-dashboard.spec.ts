// 사장님 대시보드 (/[slug]/admin/dashboard) — 로그인한 사장님으로 탭마다 열어 본다
import { test, expect, expectNoPageErrors } from "../fixtures";
import { OWNER, STORE } from "../testData";

test.use({ storageState: OWNER.state });

const dashboard = `/${STORE.slug}/admin/dashboard`;

test("로그인한 사장님은 매장 로그인 화면에서 대시보드로 넘어간다", async ({ page }) => {
  await page.goto(`/${STORE.slug}/admin`);
  await expect(page).toHaveURL(new RegExp(dashboard));
});

test("대시보드 첫 화면에 매장 주소 공유가 보인다", async ({ page, pageErrors }) => {
  await page.goto(dashboard);
  await expect(page.getByText("링크 공유").filter({ visible: true }).first()).toBeVisible();
  expectNoPageErrors(pageErrors);
});

// 탭 이름 — DashboardClient.tsx 의 TABS
const tabs: { tab: string; label: string }[] = [
  { tab: "reservations", label: "예약 관리" },
  { tab: "inquiries", label: "문의 관리" },
  { tab: "products", label: "상품 관리" },
  { tab: "stats", label: "통계" },
  { tab: "settlement", label: "정산" },
  { tab: "expenses", label: "지출 관리" },
  { tab: "company", label: "매장 정보" },
  { tab: "ordersettings", label: "판매 설정" },
  { tab: "business", label: "영업 설정" },
  { tab: "reservation", label: "판매 신청" },
  { tab: "menusettings", label: "메뉴 설정" },
  { tab: "settings", label: "디자인" },
  { tab: "plan", label: "요금제" },
  { tab: "myinfo", label: "내 정보" },
];

for (const { tab, label } of tabs) {
  test(`${label} 탭(?tab=${tab})이 오류 없이 열린다`, async ({ page, pageErrors }) => {
    const res = await page.goto(`${dashboard}?tab=${tab}`);
    expect(res!.status()).toBeLessThan(400);
    await expect(page).toHaveURL(new RegExp(`tab=${tab}`));
    await expect(page.getByText(label, { exact: true }).filter({ visible: true }).first()).toBeVisible();
    await page.waitForLoadState("networkidle");
    expectNoPageErrors(pageErrors);
  });
}

test("상품 관리에 테스트 상품이 모두 보인다 (숨긴 상품 포함)", async ({ page }) => {
  await page.goto(`${dashboard}?tab=products`);
  for (const name of [...STORE.products, STORE.hiddenProduct]) {
    await expect(page.getByText(name).filter({ visible: true }).first()).toBeVisible();
  }
});

test("오늘 꽃 색상 안내 — 나중에 하면 이번 접속 동안 안 뜨고, 색을 저장하면 오늘은 다시 안 뜬다", async ({ page, browser }) => {
  const prompt = page.getByText("오늘 가능한 꽃 색상을 알려주세요");

  await test.step("처음 들어오면 안내 창이 뜬다", async () => {
    await page.goto(dashboard);
    await expect(prompt).toBeVisible();
    await expect(page.getByRole("button", { name: "색을 골라주세요" })).toBeDisabled();
  });

  await test.step("나중에 할게요 → 닫히고, 새로고침해도 이번 접속 동안은 안 뜬다", async () => {
    await page.getByRole("button", { name: "나중에 할게요" }).click();
    await expect(prompt).toBeHidden();
    await page.reload();
    await expect(page.getByText("링크 공유").filter({ visible: true }).first()).toBeVisible();
    await expect(prompt).toBeHidden();
  });

  await test.step("새로 접속하면 다시 뜨고, 색을 골라 저장하면 닫힌다", async () => {
    await page.evaluate(() => sessionStorage.clear());
    await page.reload();
    await expect(prompt).toBeVisible();
    await page.getByRole("button", { name: "빨간색" }).first().click(); // 안내 창 쪽 (아래 대시보드 카드에도 같은 버튼이 있다)
    await page.getByRole("button", { name: "저장하기" }).click();
    await expect(prompt).toBeHidden();
  });

  await test.step("저장한 뒤에는 새 접속(다른 창)에서도 오늘은 안 뜬다", async () => {
    const ctx = await browser.newContext({ storageState: OWNER.state });
    const fresh = await ctx.newPage();
    await fresh.goto(dashboard);
    await expect(fresh.getByText("링크 공유").filter({ visible: true }).first()).toBeVisible();
    await expect(fresh.getByText("오늘 가능한 꽃 색상을 알려주세요")).toBeHidden();
    await ctx.close();
  });
});

test("시작 가이드를 마친 매장은 시작 가이드 주소로 가도 대시보드로 돌아온다", async ({ page }) => {
  await page.goto(`/${STORE.slug}/admin/onboarding`);
  await expect(page).toHaveURL(new RegExp(dashboard));
});

test("다른 매장의 대시보드에는 들어갈 수 없다", async ({ page }) => {
  await page.goto("/e2e-other-shop/admin/dashboard");
  await expect(page).not.toHaveURL(/e2e-other-shop\/admin\/dashboard/);
});
