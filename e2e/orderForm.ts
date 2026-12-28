// 손님 주문서(결제 화면) 채우기 — 장바구니 주문·바로 예약·맞춤 주문이 같은 주문서(OrderCheckout)를 쓴다
import { expect, type Page } from "@playwright/test";
import { tomorrowKST } from "./toss";

/** 주문자·픽업·내일 12시·동의 두 개를 채운다 (결제 버튼은 누르지 않는다) */
export async function fillOrderForm(page: Page, orderer: { name: string; phone: string }) {
  await page.getByPlaceholder("홍길동").first().fill(orderer.name);
  await page.getByPlaceholder("010-1234-5678").first().fill(orderer.phone);
  await page.getByRole("button", { name: "픽업", exact: true }).click();

  // 달력에서 내일 — 다음 달로 넘어가면 달을 넘긴다
  const day = Number(tomorrowKST().slice(8, 10));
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

  await agree(page);
}

/** 동의 두 개 (화면 크기에 따라 보이는 결제 상자 하나) */
export async function agree(page: Page) {
  const box = page.locator("label").filter({ visible: true });
  await box.filter({ hasText: "개인정보" }).first().click();
  await box.filter({ hasText: "환불" }).first().click();
}

/** 보이는 결제(예약) 버튼 — '50,000원 결제하기' / 무통장 입금이면 '50,000원 예약하기' */
export const payButton = (page: Page, amount: number, transfer = false) =>
  page.getByRole("button", { name: `${amount.toLocaleString()}원 ${transfer ? "예약하기" : "결제하기"}` }).filter({ visible: true });

/** 생화 안내 창 — 3초 뒤에 확인 버튼이 눌린다 */
export async function confirmFlowerNotice(page: Page) {
  await page.getByRole("button", { name: "확인했습니다" }).filter({ visible: true }).click({ timeout: 8_000 });
}
