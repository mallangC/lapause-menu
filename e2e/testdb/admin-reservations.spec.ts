// 예약 관리 탭 — 예약 추가·수정·확정·취소·삭제 (CRUD 전용 매장, PC 화면)
import type { Page } from "@playwright/test";
import { expect, test } from "../fixtures";
import { dbValue } from "../helpers";
import { CRUD } from "../testData";

test.use({ storageState: CRUD.state });

const reservationsTab = `/${CRUD.slug}/admin/dashboard?tab=reservations`;
const resv = (name: string, cols: string) => dbValue(`select ${cols} from reservations where company_id = '${CRUD.companyId}' and orderer_name = '${name}' order by created_at desc limit 1`);
/** 예약 목록의 한 줄 (PC 표) */
const row = (page: Page, name: string) => page.locator("tr").filter({ hasText: name }).filter({ visible: true }).first();
/** 펼친 예약 상세 */
const detail = (page: Page) => page.locator("tr.bg-gray-50\\/80").filter({ visible: true });

async function openDetail(page: Page, name: string) {
  await page.goto(reservationsTab);
  await row(page, name).click();
  await expect(detail(page)).toBeVisible();
}

/** 오늘 날짜(한국 시간)의 일(日) */
const todayDay = () => Number(new Date(Date.now() + 9 * 3600_000).toISOString().slice(8, 10));

test("예약 추가 — 필수 칸이 비면 저장되지 않고, 채우면 목록에 저장된다", async ({ page }) => {
  const name = `E2E추가${Date.now() % 100000}`;
  await page.goto(reservationsTab);
  await page.getByRole("button", { name: "+ 예약 추가" }).filter({ visible: true }).first().click();
  // 예약 추가 창 — 대시보드의 다른 탭도 화면에 깔려 있어 보이는 것만
  const modal = page.locator("div.fixed").filter({ has: page.getByRole("button", { name: "예약 추가", exact: true }) }).filter({ visible: true }).last();
  const submit = page.getByRole("button", { name: "예약 추가", exact: true });

  // 실패 — 아무것도 안 적고 (채널·상품 유형은 처음부터 골라져 있다)
  await submit.click();
  for (const label of [/^이름/, /^수령 희망 일시/]) {
    await expect(modal.locator("label", { hasText: label }).first()).toHaveClass(/text-red-500/);
  }
  expect(dbValue(`select count(*) from reservations where orderer_name = '${name}'`)).toBe("0");

  // 성공
  await page.getByRole("button", { name: "카카오", exact: true }).click();
  await modal.getByPlaceholder("홍길동").first().fill(name);
  await modal.getByPlaceholder("010-1234-5678").first().fill("01091112222");
  await modal.locator('div:has(> label:has-text("상품 유형")) button').first().click();
  await page.getByRole("button", { name: "꽃바구니", exact: true }).last().click();
  await modal.getByPlaceholder("예) 핑크 꽃다발").fill("E2E 바구니");
  await modal.locator('div:has(> label:has-text("금액")) input').first().fill("55000");
  await modal.getByPlaceholder("날짜와 시간을 선택해주세요").click();
  await page.locator(`.react-datepicker__day--${String(todayDay()).padStart(3, "0")}:not(.react-datepicker__day--outside-month)`).click();
  await page.locator(".react-datepicker__time-list-item", { hasText: /^19:00$/ }).click();
  await submit.click();

  await expect(submit).toBeHidden();
  await expect(row(page, name)).toBeVisible();
  // 사장님이 직접 넣은 예약은 확인할 필요가 없어 바로 준비중
  expect(resv(name, "channel || '|' || status || '|' || desired_time || '|' || final_price || '|' || (items->0->>'type') || '|' || (items->0->>'price')")).toBe(
    "카카오|준비중|19:00|55000|꽃바구니|55000",
  );
});

test("예약 수정 — 이름을 바꾸면 저장되고 목록에도 바뀐다", async ({ page }) => {
  await openDetail(page, "CRUD수정손님");
  await detail(page).getByRole("button", { name: "수정" }).click();
  await page.getByPlaceholder("홍길동").first().fill("CRUD수정됨");
  await page.getByRole("button", { name: "수정 완료" }).click();
  await expect(page.getByRole("button", { name: "수정 완료" })).toBeHidden();

  await expect.poll(() => dbValue(`select orderer_name from reservations where id = '99999999-0000-0000-0000-000000000001'`)).toBe("CRUD수정됨");
  await page.reload();
  await expect(row(page, "CRUD수정됨")).toBeVisible();
});

test("예약 상태 — 확정하면 준비중, 취소는 사유 없이는 안 되고 사유를 적으면 취소된다", async ({ page }) => {
  const id = "99999999-0000-0000-0000-000000000002";
  await openDetail(page, "CRUD상태손님");

  // 확정
  await detail(page).getByRole("button", { name: "예약 확정" }).click();
  await page.getByRole("button", { name: "네", exact: true }).click();
  await expect.poll(() => dbValue(`select status from reservations where id = '${id}'`)).toBe("준비중");

  // 취소 — 확정 뒤에는 '상태 변경'에서 고른다. 사유가 비면 '취소 확정'을 누를 수 없다
  await detail(page).getByRole("button", { name: "준비중", exact: true }).click();
  await detail(page).getByRole("button", { name: "취소", exact: true }).click();
  // '아니요' — 그대로
  await page.getByRole("button", { name: "아니요" }).click();
  expect(dbValue(`select status from reservations where id = '${id}'`)).toBe("준비중");
  await detail(page).getByRole("button", { name: "준비중", exact: true }).click();
  await detail(page).getByRole("button", { name: "취소", exact: true }).click();
  await page.getByRole("button", { name: "네", exact: true }).click();
  const confirmCancel = page.getByRole("button", { name: "취소 확정" });
  await expect(confirmCancel).toBeDisabled();
  await page.getByPlaceholder("예) 재료 수급 불가, 고객 요청으로 취소 등").fill("E2E 손님 요청");
  await confirmCancel.click();
  await expect.poll(() => dbValue(`select status || '|' || cancel_reason from reservations where id = '${id}'`)).toBe("취소|E2E 손님 요청");
});

test("예약 삭제 — 확인 창에서 취소하면 남고, 확인하면 목록에서 사라진다", async ({ page }) => {
  const id = "99999999-0000-0000-0000-000000000003";
  await openDetail(page, "CRUD삭제손님");

  page.once("dialog", (d) => d.dismiss());
  await detail(page).getByRole("button", { name: "삭제" }).click();
  await expect(row(page, "CRUD삭제손님")).toBeVisible();
  expect(dbValue(`select deleted_at is null from reservations where id = '${id}'`)).toBe("t");

  page.once("dialog", (d) => d.accept());
  await detail(page).getByRole("button", { name: "삭제" }).click();
  await expect(row(page, "CRUD삭제손님")).toHaveCount(0);
  // 정산·판매 기록을 위해 실제로 지우지 않고 삭제 표시만
  await expect.poll(() => dbValue(`select deleted_at is not null from reservations where id = '${id}'`)).toBe("t");
  await page.reload();
  await expect(row(page, "CRUD삭제손님")).toHaveCount(0);
});

test("손님이 주문한 미확인 예약은 삭제 버튼이 없고 API로도 지울 수 없다", async ({ page }) => {
  const id = "99999999-0000-0000-0000-000000000004";
  await openDetail(page, "CRUD손님주문");
  await expect(detail(page).getByRole("button", { name: "수정" })).toBeVisible();
  await expect(detail(page).getByRole("button", { name: "삭제" })).toHaveCount(0);

  const res = await page.request.delete(`/api/reservation/${id}`);
  expect(res.status()).toBeGreaterThanOrEqual(400);
  expect(dbValue(`select deleted_at is null from reservations where id = '${id}'`)).toBe("t");
});
