// 문의 관리 탭 — 손님 문의에 답변 보내기·고치기, 답변 안 함·되돌리기, 저장된 Q&A 고치기·지우기 (CRUD 전용 매장)
import type { Page } from "@playwright/test";
import { expect, test } from "../fixtures";
import { dbValue } from "../helpers";
import { CRUD } from "../testData";

test.use({ storageState: CRUD.state });

const inquiriesTab = `/${CRUD.slug}/admin/dashboard?tab=inquiries`;
const inquiry = (id: string, cols: string) => dbValue(`select ${cols} from store_inquiries where id = '${id}'`);
/** 문의 한 건 (목록의 li) */
const item = (page: Page, question: string) => page.locator("li").filter({ hasText: question }).filter({ visible: true }).first();

async function openTab(page: Page, label: RegExp) {
  await page.goto(inquiriesTab);
  await page.getByRole("button", { name: label }).filter({ visible: true }).first().click();
}

test("답변 보내기 — 비어 있으면 보낼 수 없고, 적어 보내면 답변 완료가 되고 고칠 수 있다", async ({ page }) => {
  const id = "aaaaaaaa-0000-0000-0000-000000000001";
  const q = "CRUD 문의 — 주차 되나요?";
  await openTab(page, /^답변 대기/);
  await item(page, q).getByRole("button").first().click();
  await item(page, q).getByRole("button", { name: "답변 작성하기" }).click();

  const send = item(page, q).getByRole("button", { name: "답변 보내기" });
  await expect(send).toBeDisabled();

  await item(page, q).getByPlaceholder("손님에게 보낼 답변").fill("매장 앞에 2대 주차할 수 있어요.");
  await item(page, q).getByRole("checkbox").uncheck(); // Q&A 정리는 AI가 해서 테스트 서버에서는 끈다
  await send.click();
  await expect.poll(() => inquiry(id, "status || '|' || owner_answer")).toBe("answered|매장 앞에 2대 주차할 수 있어요.");
  // 답변 대기 목록에서 빠진다
  await page.reload();
  await expect(item(page, q)).toHaveCount(0);

  // 고치기 — 전체에서
  await openTab(page, /^전체/);
  await item(page, q).getByRole("button").first().click();
  await item(page, q).getByRole("button", { name: "답변 고치기" }).click();
  await item(page, q).getByPlaceholder("손님에게 보낼 답변").fill("매장 앞에 3대 주차할 수 있어요.");
  await item(page, q).getByRole("checkbox").uncheck();
  await item(page, q).getByRole("button", { name: "고친 답변 저장" }).click();
  await expect.poll(() => inquiry(id, "owner_answer")).toBe("매장 앞에 3대 주차할 수 있어요.");
});

test("답변 안 함 — 확인 창에서 취소하면 그대로, 확인하면 빠지고 다시 답변 대기로 되돌릴 수 있다", async ({ page }) => {
  const id = "aaaaaaaa-0000-0000-0000-000000000002";
  const q = "CRUD 문의 — 답하지 않을 문의";
  await openTab(page, /^답변 대기/);
  await item(page, q).getByRole("button").first().click();

  page.once("dialog", (d) => d.dismiss());
  await item(page, q).getByRole("button", { name: "답변 안 함" }).click();
  expect(inquiry(id, "status")).toBe("forwarded");

  page.once("dialog", (d) => d.accept());
  await item(page, q).getByRole("button", { name: "답변 안 함" }).click();
  await expect.poll(() => inquiry(id, "status")).toBe("dismissed");

  await openTab(page, /^답변 안 함/);
  await item(page, q).getByRole("button").first().click();
  await item(page, q).getByRole("button", { name: "다시 답변 대기로" }).click();
  await expect.poll(() => inquiry(id, "status")).toBe("forwarded");
});

test("저장된 Q&A — 고치면 저장되고, 지우면 사라진다", async ({ page }) => {
  const qa = (cols: string) => dbValue(`select ${cols} from store_qa where id = 'bbbbbbbb-0000-0000-0000-000000000001'`);
  await openTab(page, /^저장된 Q&A/);
  const row = page.locator("li, div").filter({ hasText: "CRUD Q&A 질문" }).filter({ has: page.getByRole("button", { name: "수정" }) }).last();
  await row.getByRole("button", { name: "수정" }).click();

  const answer = page.locator("textarea").filter({ visible: true }).last();
  await expect(answer).toHaveValue("CRUD Q&A 답변");
  await answer.fill("CRUD Q&A 답변 고침");
  await page.getByRole("button", { name: "저장", exact: true }).filter({ visible: true }).click();
  await expect.poll(() => qa("answer")).toBe("CRUD Q&A 답변 고침");

  const fixed = page.locator("li, div").filter({ hasText: "CRUD Q&A 답변 고침" }).filter({ has: page.getByRole("button", { name: "삭제" }) }).last();
  page.once("dialog", (d) => d.dismiss());
  await fixed.getByRole("button", { name: "삭제" }).click();
  expect(qa("count(*)")).toBe("1");
  page.once("dialog", (d) => d.accept());
  await fixed.getByRole("button", { name: "삭제" }).click();
  await expect.poll(() => qa("count(*)")).toBe("0");
});
