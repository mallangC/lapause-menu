// 설정 탭 — 고치고 저장하면 DB에 남고 새로고침해도 그대로, 되돌리기는 저장 전 값으로 (CRUD 전용 매장)
import type { Page } from "@playwright/test";
import { expect, test } from "../fixtures";
import { dbValue } from "../helpers";
import { CRUD, PASSWORD, PWCHANGE } from "../testData";

test.use({ storageState: CRUD.state });
test.describe.configure({ mode: "serial" }); // 같은 매장 설정을 여러 탭이 같이 쓴다

const settings = (col: string) => dbValue(`select ${col} from company_settings where company_id = '${CRUD.companyId}'`);
const company = (col: string) => dbValue(`select ${col} from companies where id = '${CRUD.companyId}'`);
const goTab = (page: Page, tab: string) => page.goto(`/${CRUD.slug}/admin/dashboard?tab=${tab}`);
const saveBtn = (page: Page) => page.getByRole("button", { name: "저장하기" }).filter({ visible: true });
const field = (page: Page, placeholder: string) => page.getByPlaceholder(placeholder).filter({ visible: true }).first();

test("매장 정보 — 이름·주차 안내를 고치면 저장된다 / 되돌리기는 저장 전 값으로", async ({ page }) => {
  await goTab(page, "company");
  const name = page.locator('div:has(> label:has-text("매장 이름")) input').filter({ visible: true });
  await expect(name).toHaveValue("CRUD꽃집");

  // 되돌리기 — 저장 전 값으로
  await name.fill("되돌릴 이름");
  await page.getByRole("button", { name: "되돌리기" }).filter({ visible: true }).click();
  await expect(name).toHaveValue("CRUD꽃집");

  // 성공
  await name.fill("CRUD꽃집 고침");
  await page.getByRole("button", { name: "잠시 주차 가능", exact: true }).filter({ visible: true }).click();
  await saveBtn(page).click();
  await expect.poll(() => company("name")).toBe("CRUD꽃집 고침");
  expect(settings("parking")).toBe("잠시 주차 가능");
  await page.reload();
  await expect(name).toHaveValue("CRUD꽃집 고침");
  // 손님 메뉴판에도 바뀐 이름
  await page.goto(`/${CRUD.slug}`);
  await expect(page.getByText("CRUD꽃집 고침").first()).toBeVisible();
});

test("영업 설정 — 색 고르기 최소 금액을 저장하고 비우면 제한 없음으로 돌아간다", async ({ page }) => {
  await goTab(page, "business");
  const min = field(page, "제한 없음");
  await min.fill("30000");
  await expect(min).toHaveValue("30,000");
  await saveBtn(page).click();
  await expect.poll(() => settings("color_min_price")).toBe("30000");
  await page.reload();
  await expect(min).toHaveValue("30,000");

  await min.fill("");
  await saveBtn(page).click();
  // 0(또는 비어 있음)이 제한 없음
  await expect.poll(() => settings("coalesce(color_min_price, 0)")).toBe("0");
  await page.reload();
  await expect(min).toHaveValue("");
});

test("판매 신청 — 전화번호·은행 정보를 고치면 저장된다", async ({ page }) => {
  await goTab(page, "ordersettings");
  // 저장된 값이 다 불러와진 뒤에 고친다 (먼저 적으면 불러온 값이 덮어쓴다)
  await expect(field(page, "010-1234-5678")).toHaveValue("02-9876-5432");
  await field(page, "010-1234-5678").fill("010-2222-3333");
  await field(page, "예: 국민은행").fill("테스트은행");
  await saveBtn(page).click();
  await expect.poll(() => company("phone")).toBe("01022223333");
  expect(settings("bank_name")).toBe("테스트은행");
  await page.reload();
  await expect(field(page, "예: 국민은행")).toHaveValue("테스트은행");
});

test("판매 설정 — 주문 안내 문구를 저장한다", async ({ page }) => {
  await goTab(page, "reservation");
  const notice = page.locator('textarea[placeholder^="예) 주문 후 입금"]').filter({ visible: true }).first();
  await notice.fill("E2E 주문 안내");
  await saveBtn(page).click();
  await expect.poll(() => settings("consult_notice")).toBe("E2E 주문 안내");
  await page.reload();
  await expect(notice).toHaveValue("E2E 주문 안내");
});

test("메뉴 설정 — 상품 유형을 추가하고, 같은 이름은 막히고, 숨기고, 지운다", async ({ page }) => {
  const cat = (col: string) => dbValue(`select ${col} from company_categories where company_id = '${CRUD.companyId}' and name = 'E2E유형'`);
  await goTab(page, "menusettings");
  const typeSection = page.locator("div").filter({ has: page.getByText(/^상품 유형/) }).filter({ visible: true }).last();

  await typeSection.getByRole("button", { name: "+", exact: true }).click();
  // 실패 — 이미 있는 이름
  await typeSection.getByPlaceholder("이름 입력").fill("꽃다발");
  await expect(typeSection.getByText("중복된 이름")).toBeVisible();
  await expect(typeSection.getByRole("button", { name: "추가", exact: true })).toBeDisabled();
  // 성공
  await typeSection.getByPlaceholder("이름 입력").fill("E2E유형");
  await typeSection.getByRole("button", { name: "추가", exact: true }).click();
  await expect.poll(() => cat("hidden")).toBe("f");

  // 숨김
  await typeSection.getByRole("button", { name: "E2E유형", exact: true }).click();
  await expect.poll(() => cat("hidden")).toBe("t");
  await expect(typeSection.getByRole("button", { name: "E2E유형 (숨김)" })).toBeVisible();

  // 삭제 (× 버튼)
  await typeSection.locator('[data-chip="E2E유형"] button[title="삭제"]').click();
  await expect.poll(() => cat("count(*)")).toBe("0");
});

test("메뉴 설정 — 상품이 있는 유형은 지울 수 없다", async ({ page }) => {
  await goTab(page, "menusettings");
  await page.locator('[data-chip="꽃다발"] button[title="삭제"]').filter({ visible: true }).click();
  await expect(page.getByText("‘꽃다발’ 유형을 삭제할 수 없어요")).toBeVisible();
  expect(settings("coalesce(array_to_string(removed_product_types, ','), '')")).not.toContain("꽃다발");
});

test("디자인 — 배경색을 바꿔 저장하고, 새로고침해도 그대로", async ({ page }) => {
  await goTab(page, "settings");
  const bg = page.locator('input[type="color"]').filter({ visible: true }).first();
  await bg.fill("#fafaf0");
  await saveBtn(page).click();
  await expect.poll(() => settings("theme_bg")).toBe("#fafaf0");
  await page.reload();
  await expect(page.locator('input[type="color"]').first()).toHaveValue("#fafaf0");
});

test("내 정보 — 알림톡 받기 스위치를 끄고 켜면 바로 저장된다", async ({ page }) => {
  await goTab(page, "myinfo");
  const sw = page.getByRole("switch", { name: "예약 접수 알림톡" });
  await expect(sw).toHaveAttribute("aria-checked", "true");
  await sw.click();
  await expect(sw).toHaveAttribute("aria-checked", "false");
  await expect.poll(() => settings("owner_alimtalk_new_order")).toBe("f");
  await sw.click();
  await expect.poll(() => settings("owner_alimtalk_new_order")).toBe("t");
});

test("매장 정보 — 매장 이름을 비우면 저장되지 않는다", async ({ page }) => {
  await goTab(page, "company");
  const name = page.locator('div:has(> label:has-text("매장 이름")) input').filter({ visible: true });
  const before = company("name");
  await name.fill("   ");
  await saveBtn(page).click();
  await expect(page.getByText("매장 이름을 입력해 주세요.")).toBeVisible();
  expect(company("name")).toBe(before);
});

test("매장 정보 — 주차 안내를 직접 입력해도 저장된다", async ({ page }) => {
  await goTab(page, "company");
  await page.getByRole("button", { name: "직접 입력", exact: true }).filter({ visible: true }).click();
  await field(page, "예) 건물 뒤 공영주차장 이용 (30분 무료)").fill("건물 뒤 공영주차장");
  await saveBtn(page).click();
  await expect.poll(() => settings("parking")).toBe("건물 뒤 공영주차장");
  // 새로고침해도 직접 입력 칸에 그대로
  await page.reload();
  await expect(field(page, "예) 건물 뒤 공영주차장 이용 (30분 무료)")).toHaveValue("건물 뒤 공영주차장");
});

test.describe("내 정보 — 비밀번호 변경", () => {
  test.use({ storageState: { cookies: [], origins: [] } });

  test("규칙에 안 맞으면 안내하고, 맞으면 바뀌어 새 비밀번호로 로그인된다", async ({ page }) => {
    await page.goto("/login");
    await page.getByPlaceholder("이메일").fill(PWCHANGE.email);
    await page.getByPlaceholder("비밀번호").fill(PASSWORD);
    await page.locator('button[type="submit"]').click();
    await expect(page).toHaveURL(new RegExp(`/${PWCHANGE.slug}/admin/dashboard`), { timeout: 30_000 });
    await page.goto(`/${PWCHANGE.slug}/admin/dashboard?tab=myinfo`);
    await page.getByRole("button", { name: "변경하기", exact: true }).filter({ visible: true }).first().click();

    const pw = field(page, "새 비밀번호");
    const pw2 = field(page, "새 비밀번호 확인");
    const submit = page.locator('button[type="submit"]').filter({ hasText: "비밀번호 변경" }).filter({ visible: true });
    // 실패 — 두 칸이 다르면
    await pw.fill("E2eChanged5678!");
    await pw2.fill("E2eChanged5678?");
    await expect(page.getByText("비밀번호가 일치하지 않습니다.").first()).toBeVisible();
    for (const [bad, msg] of [
      ["short1!", "비밀번호는 8자 이상이어야 합니다."],
      ["nouppercase1!", "대문자를 포함해야 합니다."],
      ["NoNumber!!", "숫자를 포함해야 합니다."],
      ["NoSpecial12", "특수문자를 포함해야 합니다."],
    ]) {
      await pw.fill(bad);
      await pw2.fill(bad);
      await submit.click();
      await expect(page.getByText(msg)).toBeVisible();
    }

    const next = "E2eChanged5678!";
    await pw.fill(next);
    await pw2.fill(next);
    await submit.click();
    // 바뀌면 로그아웃되고 매장 로그인 화면으로 간다 (성공 문구는 잠깐 보이고 넘어간다)
    await expect(page).toHaveURL(new RegExp(`/${PWCHANGE.slug}/admin$`), { timeout: 15_000 });

    // 새 비밀번호로 로그인
    await page.context().clearCookies();
    await page.goto("/login");
    await page.getByPlaceholder("이메일").fill(PWCHANGE.email);
    await page.getByPlaceholder("비밀번호").fill(next);
    await page.locator('button[type="submit"]').click();
    await expect(page).toHaveURL(new RegExp(`/${PWCHANGE.slug}/admin/dashboard`), { timeout: 30_000 });
  });
});
