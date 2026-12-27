// 처음 가입하는 사장님 — 가입 → 메일 인증 → 매장 정보 입력 → 시작 가이드 → 다시 로그인
import { test, expect } from "../fixtures";
import { submitLogin, confirmLinkFor } from "../helpers";
import { PASSWORD, STORE } from "../testData";

test.describe("회원가입 입력 오류", () => {
  test.beforeEach(async ({ page }) => {
    await page.goto("/signup");
    await page.getByPlaceholder("admin@example.com").fill("typo@e2e.test");
  });

  test("비밀번호 확인이 다르면 안내가 나온다", async ({ page }) => {
    await page.getByPlaceholder("6자 이상").fill(PASSWORD);
    await page.getByPlaceholder("••••••••").fill(PASSWORD + "x");
    await page.locator('button[type="submit"]').click();
    await expect(page.getByText("비밀번호가 일치하지 않습니다.")).toBeVisible();
    await expect(page).toHaveURL(/\/signup$/);
  });

  test("비밀번호가 6자보다 짧으면 안내가 나온다", async ({ page }) => {
    await page.getByPlaceholder("6자 이상").fill("abc");
    await page.getByPlaceholder("••••••••").fill("abc");
    await page.locator('button[type="submit"]').click();
    await expect(page.getByText("비밀번호는 6자 이상이어야 합니다.")).toBeVisible();
    await expect(page).toHaveURL(/\/signup$/);
  });
});

test("새 사장님 가입부터 매장 만들기까지", async ({ page }) => {
  test.setTimeout(120_000);
  const stamp = Date.now().toString(36);
  const email = `new-${stamp}@e2e.test`;
  const slug = `e2e-new-${stamp}`;

  await test.step("가입하면 메일 확인 안내로 간다", async () => {
    await page.goto("/signup");
    await page.getByPlaceholder("admin@example.com").fill(email);
    await page.getByPlaceholder("6자 이상").fill(PASSWORD);
    await page.getByPlaceholder("••••••••").fill(PASSWORD);
    await page.locator('button[type="submit"]').click();
    await expect(page).toHaveURL(/\/signup\/verify/);
    await expect(page.getByRole("heading", { name: "메일함을 확인해주세요" })).toBeVisible();
  });

  await test.step("메일 인증 전에는 로그인할 수 없다", async () => {
    await submitLogin(page, email);
    await expect(page.getByText("이메일 인증이 완료되지 않았습니다.", { exact: false })).toBeVisible();
    await expect(page).toHaveURL(/\/login/);
  });

  await test.step("메일의 인증 링크를 누르면 매장 정보 입력으로 간다", async () => {
    await page.goto(await confirmLinkFor(email));
    await expect(page).toHaveURL(/\/setup$/);
  });

  await test.step("이미 쓰는 매장 주소는 시작하기를 누를 수 없다", async () => {
    await page.getByPlaceholder("플로에이드").fill("새꽃집");
    await page.getByPlaceholder("myflower").fill(STORE.slug);
    await expect(page.getByText("이미 사용 중인 URL입니다.")).toBeVisible();
    await expect(page.getByRole("button", { name: "시작하기" })).toBeDisabled();
  });

  await test.step("사이트에서 쓰는 주소(admin)도 쓸 수 없다", async () => {
    await page.getByPlaceholder("myflower").fill("admin");
    await expect(page.getByText("사이트에서 쓰는 주소라 사용할 수 없습니다.")).toBeVisible();
    await expect(page.getByRole("button", { name: "시작하기" })).toBeDisabled();
  });

  await test.step("휴대폰 번호 형식이 틀리면 저장되지 않는다", async () => {
    await page.getByPlaceholder("myflower").fill(slug);
    await expect(page.getByText("사용 가능한 URL입니다.")).toBeVisible();
    await page.getByPlaceholder("홍길동").fill("새사장");
    await page.getByPlaceholder("010-0000-0000").fill("0101234");
    await page.getByRole("button", { name: "시작하기" }).click();
    await expect(page.getByText("010으로 시작하는 11자리 숫자를 입력해주세요.")).toBeVisible();
    await expect(page).toHaveURL(/\/setup$/);
  });

  await test.step("올바르게 입력하면 매장이 만들어지고 시작 가이드로 간다", async () => {
    await page.getByPlaceholder("010-0000-0000").fill("01098765432");
    await page.getByRole("button", { name: "시작하기" }).click();
    await expect(page).toHaveURL(new RegExp(`/${slug}/admin/onboarding`), { timeout: 30_000 });
  });

  await test.step("로그인이 풀린 뒤 다시 로그인하면 매장 정보 입력이 아니라 대시보드로 간다", async () => {
    await page.context().clearCookies();
    await submitLogin(page, email);
    await expect(page).toHaveURL(new RegExp(`/${slug}/admin/dashboard`));
  });

  await test.step("손님 화면에 새 매장이 열린다 (무료 체험 시작)", async () => {
    const res = await page.goto(`/${slug}`);
    expect(res!.status()).toBe(200);
    await expect(page.getByRole("heading", { name: "현재 메뉴 운영이 중단되었습니다" })).toHaveCount(0);
  });
});
