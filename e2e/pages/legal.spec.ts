// 약관·정책·안내 페이지
import { test, expect, openOk, expectNoPageErrors } from "../fixtures";

const pages: { path: string; heading: string }[] = [
  { path: "/terms", heading: "서비스 이용약관" },
  { path: "/privacy", heading: "개인정보처리방침" },
  { path: "/refund", heading: "주문 환불 정책" },
  { path: "/refund/subscription", heading: "구독 환불 정책" },
  { path: "/guide", heading: "서비스 이용 안내" },
];

for (const { path, heading } of pages) {
  test(`${path} — "${heading}" 제목이 보인다`, async ({ page, pageErrors }) => {
    await openOk(page, path);
    await expect(page.getByRole("heading", { level: 1 })).toContainText(heading);
    expectNoPageErrors(pageErrors);
  });
}

test("/notice — 사용법 목차와 서비스 소개가 보인다", async ({ page, pageErrors }) => {
  await openOk(page, "/notice");
  await expect(page.getByText("처음 시작하는 방법").filter({ visible: true }).first()).toBeVisible();
  await expect(page.getByText("서비스 소개").filter({ visible: true }).first()).toBeVisible();
  expectNoPageErrors(pageErrors);
});
