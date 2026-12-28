// 예약 추가 AI 자동 입력 — Gemini 는 가짜(e2e/toss-mock.cjs). 바쁠 때 다시 시도·잘린 답 처리·하루 횟수 되돌리기를 본다.
import { expect, test } from "../fixtures";
import { dbValue } from "../helpers";
import { CRUD } from "../testData";
import { tossCalls } from "../toss";

test.use({ storageState: CRUD.state });
// 하루 사용 횟수를 앞뒤로 비교하므로 한 번에 하나씩
test.describe.configure({ mode: "serial" });

const ORDER = "안녕하세요 다음 주에 쓸 꽃다발 하나 주문하고 싶어요 분홍색 위주로 예쁘게 부탁드려요";
/** 이 표시가 들어간 글로 Gemini 에 보낸 횟수 */
const geminiCalls = (mark: string) => tossCalls(mark).filter((c) => c.path.includes(":generateContent")).length;
/** 오늘 이 매장이 쓴 AI 횟수 */
const usedToday = () => Number(dbValue(`select coalesce(sum(count), 0) from ai_usage where company_id = '${CRUD.companyId}'`));

const fill = (request: import("@playwright/test").APIRequestContext, text: string) =>
  request.post("/api/ai/parse-reservation", { data: { companyId: CRUD.companyId, text, productTypes: ["꽃다발"] } });

test("Gemini 가 한 번 바쁘다고 하면 다시 시도해서 채운다", async ({ page }) => {
  const mark = `E2E_BUSY_ONCE_api${Date.now()}`;
  const res = await fill(page.request, `${ORDER} ${mark}`);
  expect(res.status()).toBe(200);
  expect((await res.json()).result.ordererName).toBe("에이아이손님");
  expect(geminiCalls(mark)).toBe(2);
});

test("계속 바쁘면 세 번까지만 보내고 오류를 돌려주며, 하루 횟수는 줄지 않는다", async ({ page }) => {
  const mark = `E2E_BUSY_ALWAYS ${Date.now()}`;
  const before = usedToday();
  const res = await fill(page.request, `${ORDER} ${mark}`);
  expect(res.status()).toBe(502);
  expect((await res.json()).error).toBe("내용을 읽지 못했어요. 잠시 후 다시 시도해 주세요.");
  expect(geminiCalls(mark)).toBe(3);
  expect(usedToday()).toBe(before);
});

test("답이 길이 제한에 잘리면 오류를 돌려주고 하루 횟수는 줄지 않는다", async ({ page }) => {
  const mark = `E2E_CUT ${Date.now()}`;
  const before = usedToday();
  const res = await fill(page.request, `${ORDER} ${mark}`);
  expect(res.status()).toBe(502);
  expect(geminiCalls(mark)).toBe(1);
  expect(usedToday()).toBe(before);
});

test("정상이면 한 번만 보내고 하루 횟수가 1 늘어난다", async ({ page }) => {
  const mark = `E2E_OK_${Date.now()}`;
  const before = usedToday();
  const res = await fill(page.request, `${ORDER} ${mark}`);
  expect(res.status()).toBe(200);
  expect(geminiCalls(mark)).toBe(1);
  expect(usedToday()).toBe(before + 1);
});

test("예약 추가 화면 — 붙여 넣은 주문을 Gemini 가 한 번 바빠도 칸에 채운다", async ({ page }) => {
  await page.goto(`/${CRUD.slug}/admin/dashboard?tab=reservations`);
  await page.getByRole("button", { name: "+ 예약 추가" }).filter({ visible: true }).first().click();
  const modal = page.locator("div.fixed").filter({ has: page.getByRole("button", { name: "예약 추가", exact: true }) }).filter({ visible: true }).last();

  await modal.getByText("받은 주문을 붙여넣으면 AI가 예약 칸을 채워요").click();
  await modal.getByPlaceholder(/붙여넣으세요/).fill(`${ORDER} E2E_BUSY_ONCE_ui${Date.now()}`);
  await modal.getByRole("button", { name: "자동으로 채우기" }).click();

  await expect(modal.getByPlaceholder("홍길동").first()).toHaveValue("에이아이손님", { timeout: 15_000 });
  await expect(modal.getByPlaceholder("010-1234-5678").first()).toHaveValue("010-5555-6666");
});
