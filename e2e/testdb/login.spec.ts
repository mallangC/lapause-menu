// 로그인 — 계정 상태마다 로그인 뒤 가는 곳
// (정상 사장님·운영자 로그인 성공은 auth.setup.ts 에서 확인하므로 여기서 다시 하지 않는다)
import { test, expect } from "../fixtures";
import { submitLogin, latestOtpCode, dbValue } from "../helpers";
import { OWNER, CASES, STORE } from "../testData";

test.describe("로그인 실패", () => {
  test("비밀번호가 틀리면 오류 안내가 나오고 로그인 화면에 남는다", async ({ page }) => {
    await submitLogin(page, OWNER.email, "WrongPassword!");
    await expect(page.getByText("이메일 또는 비밀번호가 올바르지 않습니다.")).toBeVisible();
    await expect(page).toHaveURL(/\/login/);
  });

  test("가입하지 않은 이메일도 같은 오류 안내 (가입 여부를 알려 주지 않는다)", async ({ page }) => {
    await submitLogin(page, "nobody@e2e.test");
    await expect(page.getByText("이메일 또는 비밀번호가 올바르지 않습니다.")).toBeVisible();
    await expect(page).toHaveURL(/\/login/);
  });

  test("정지된 계정은 정지 사유가 나오고 로그인되지 않는다", async ({ page }) => {
    await submitLogin(page, CASES.suspended.email);
    await expect(page.getByText(`${CASES.suspended.reason}으로 계정이 정지되었습니다`)).toBeVisible();
    // 로그인이 풀려 있어야 한다 — 대시보드로 가면 매장 로그인으로 돌아온다
    await page.goto(`/${CASES.suspended.slug}/admin/dashboard`);
    await expect(page).toHaveURL(new RegExp(`/${CASES.suspended.slug}/admin$`));
  });
});

test("이름·전화번호가 비어 있는 계정은 매장 정보 입력으로 간다", async ({ page }) => {
  await submitLogin(page, CASES.noname.email);
  await expect(page).toHaveURL(/\/setup$/);
  await expect(page.getByPlaceholder("010-0000-0000")).toBeVisible();
});

test("무료 체험 중인 매장은 대시보드에 남은 날이 보이고, 로그아웃하면 대시보드가 막힌다", async ({ page }) => {
  await submitLogin(page, CASES.trial.email);
  await expect(page).toHaveURL(new RegExp(`/${CASES.trial.slug}/admin/dashboard`));
  await expect(page.getByText(/무료 체험 D-(9|10)/).filter({ visible: true }).first()).toBeVisible();

  // 로그아웃 (내 정보 탭)
  await page.goto(`/${CASES.trial.slug}/admin/dashboard?tab=myinfo`);
  await page.getByRole("button", { name: "나중에 할게요" }).click(); // 오늘 꽃 색상 안내 창 (owner-dashboard.spec 에서 따로 확인)
  await page.getByRole("button", { name: "로그아웃" }).filter({ visible: true }).first().click();
  await expect(page).toHaveURL(/localhost:\d+\/$/);
  await page.goto(`/${CASES.trial.slug}/admin/dashboard`);
  await expect(page).toHaveURL(new RegExp(`/${CASES.trial.slug}/admin$`));
});

test.describe("무료 체험이 끝난 매장", () => {
  test("대시보드는 열리지만 보기 전용 안내가 나온다", async ({ page }) => {
    await submitLogin(page, CASES.expired.email);
    await expect(page).toHaveURL(new RegExp(`/${CASES.expired.slug}/admin/dashboard`));
    await expect(page.getByText("구독이 끝나 지금은 보기만 할 수 있어요.")).toBeVisible();
  });

  for (const sub of ["", "/menu"]) {
    test(`손님 화면(/${CASES.expired.slug}${sub})은 운영 중단 안내만 나온다`, async ({ page }) => {
      await page.goto(`/${CASES.expired.slug}${sub}`);
      await expect(page.getByRole("heading", { name: "현재 메뉴 운영이 중단되었습니다" })).toBeVisible();
    });
  }
});

test("2단계 인증 — 틀린 번호는 막히고, 맞는 번호면 들어가며, 기억한 기기는 다음 로그인 때 묻지 않는다", async ({ page }) => {
  const { email, slug } = CASES.twofa;
  await submitLogin(page, email);
  await expect(page).toHaveURL(new RegExp(`/${slug}/admin/verify-2fa`));

  const code = await latestOtpCode(email);
  const input = page.getByPlaceholder("인증번호 6자리");

  await test.step("틀린 번호", async () => {
    await input.fill(code === "000000" ? "111111" : "000000");
    await page.getByRole("button", { name: "인증하기" }).click();
    await expect(page.getByText("인증번호가 올바르지 않거나 만료되었습니다.")).toBeVisible();
    await expect(page).toHaveURL(new RegExp(`/${slug}/admin/verify-2fa`));
  });

  await test.step("맞는 번호 + 이 기기 기억하기", async () => {
    await input.fill(code);
    await page.getByText("이 기기 30일간 기억하기").click();
    await page.getByRole("button", { name: "인증하기" }).click();
    await expect(page).toHaveURL(new RegExp(`/${slug}/admin/dashboard`));
  });

  await test.step("로그인이 풀린 뒤 다시 로그인하면 인증 없이 대시보드", async () => {
    // 로그인 쿠키만 지우고 기기 기억 쿠키는 남긴다
    const keep = (await page.context().cookies()).filter((c) => !c.name.startsWith("sb-"));
    await page.context().clearCookies();
    await page.context().addCookies(keep);
    await submitLogin(page, email);
    await expect(page).toHaveURL(new RegExp(`/${slug}/admin/dashboard`));
  });
});

// 매장별 로그인 화면 (/[slug]/admin) — 첫 로그인 화면(/login)과 다른 폼이라 따로 확인
test.describe("매장 로그인 화면", () => {
  const storeLogin = `/${STORE.slug}/admin`;

  test("사장님이 로그인하면 대시보드로 간다", async ({ page }) => {
    await submitLogin(page, OWNER.email, undefined, storeLogin);
    await expect(page).toHaveURL(new RegExp(`/${STORE.slug}/admin/dashboard`));
  });

  test("비밀번호가 틀리면 오류 안내가 나오고 로그인 화면에 남는다", async ({ page }) => {
    await submitLogin(page, OWNER.email, "WrongPassword!", storeLogin);
    await expect(page.getByText("이메일 또는 비밀번호가 올바르지 않습니다.")).toBeVisible();
    await expect(page).toHaveURL(new RegExp(`${storeLogin}$`));
  });

  test("메일 인증 전 계정은 인증 안내가 나온다", async ({ page }) => {
    await submitLogin(page, CASES.unconfirmed.email, undefined, storeLogin);
    await expect(page.getByText("이메일 인증이 완료되지 않았습니다.", { exact: false })).toBeVisible();
    await expect(page).toHaveURL(new RegExp(`${storeLogin}$`));
  });

  test("정지된 계정은 로그인되지 않고 정지 사유가 나온다", async ({ page }) => {
    const login = `/${CASES.suspended.slug}/admin`;
    await submitLogin(page, CASES.suspended.email, undefined, login);
    await expect(page.getByText(`${CASES.suspended.reason}으로 계정이 정지되었습니다`)).toBeVisible();
    await expect(page).toHaveURL(new RegExp(`${login}$`));
    await page.goto(`${login}/dashboard`);
    await expect(page).toHaveURL(new RegExp(`${login}$`));
  });
});

test("로그인해 있던 사장님이 정지되면 정지 안내로 가고, 그 뒤로 대시보드에 들어갈 수 없다", async ({ page }) => {
  const { email, slug } = CASES.tobesuspended;
  await submitLogin(page, email);
  await expect(page).toHaveURL(new RegExp(`/${slug}/admin/dashboard`));

  // 운영자가 정지한 상황 (테스트 DB에서 바로 바꾼다)
  dbValue(`update profiles set is_suspended = true, suspend_reason = '테스트 정지'
           where user_id = (select id from auth.users where email = '${email}')`);

  await page.goto(`/${slug}/admin/dashboard`);
  await expect(page).toHaveURL(new RegExp(`/${slug}/admin\\?suspended=1`));
  await expect(page.getByText("테스트 정지으로 계정이 정지되었습니다")).toBeVisible();

  // 남은 로그인 쿠키가 지워지고, 다시 가도 로그인 화면 (예전엔 여기서 두 화면을 끝없이 오갔다)
  await expect
    .poll(async () => (await page.context().cookies()).filter((c) => c.name.startsWith("sb-") && c.name.includes("auth-token")).length)
    .toBe(0);
  await page.goto(`/${slug}/admin/dashboard`);
  await expect(page).toHaveURL(new RegExp(`/${slug}/admin$`));
});
