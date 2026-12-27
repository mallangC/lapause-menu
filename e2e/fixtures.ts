import { test as base, expect, type Page } from "@playwright/test";

/**
 * 공통 테스트 도구
 *
 * 안전장치: 지금 로컬 개발 서버는 운영 DB를 쓴다. 그래서 테스트 중 브라우저가 보내는
 * '데이터를 바꾸는 요청'(GET이 아닌 우리 API·Supabase 요청)과 방문 기록(/api/visit)은 모두 막는다.
 * 테스트 DB를 붙인 서버(E2E_ALLOW_WRITES=1)에서만 이 안전장치를 끈다.
 */
const allowWrites = process.env.E2E_ALLOW_WRITES === "1";
const baseOrigin = new URL(process.env.E2E_BASE_URL ?? "http://localhost:3000").origin;

export const test = base.extend<{ pageErrors: string[] }>({
  pageErrors: async ({ page }, use) => {
    const errors: string[] = [];
    page.on("pageerror", (err) => errors.push(err.message));
    await use(errors);
  },
  page: async ({ page }, use) => {
    if (!allowWrites) {
      await page.route("**/*", (route) => {
        const req = route.request();
        const url = req.url();
        const isOurApi = url.startsWith(baseOrigin) && new URL(url).pathname.startsWith("/api/");
        const isSupabase = /supabase\.co/.test(url);
        if (/\/api\/visit/.test(url)) return route.abort();
        const readOnly = ["GET", "HEAD", "OPTIONS"].includes(req.method());
        // 서버 액션(next-action 헤더가 붙은 POST)도 데이터를 바꿀 수 있어 함께 막는다
        const isServerAction = !!req.headers()["next-action"];
        if (!readOnly && (isOurApi || isSupabase || isServerAction)) {
          return route.abort();
        }
        return route.continue();
      });
    }
    await use(page);
  },
});

export { expect };

/** 페이지를 열고 서버 오류(500 등)·Next 오류 화면이 아닌지 확인한다 */
export async function openOk(page: Page, path: string) {
  const res = await page.goto(path);
  expect(res, `${path} 응답 없음`).not.toBeNull();
  if (res!.status() >= 400) {
    // 서버 오류면 원인을 보이게 — 오류 화면 글자 일부를 실패 메시지에 붙인다
    const raw = await res!.text().catch(() => "");
    const body = (raw.match(/(?:Error|error|digest)[^<]{0,400}/g) ?? [raw.slice(0, 300)]).slice(0, 4).join(" | ");
    expect(res!.status(), `${path} 상태 코드 — ${body}`).toBeLessThan(400);
  }
  // 개발 서버의 Next 오류 창(빌드·실행 오류)이 떠 있으면 안 된다 — nextjs-portal 자체는 개발 표시라 항상 있다
  await expect(page.locator("nextjs-portal [data-nextjs-dialog]")).toHaveCount(0);
  await expect(page.getByText("Application error")).toHaveCount(0);
  return res!;
}

/** 브라우저에서 처리 안 된 오류가 없어야 한다 (막아 둔 요청 때문에 생기는 네트워크 오류는 뺀다) */
export function expectNoPageErrors(errors: string[]) {
  const real = errors.filter((m) => !/Failed to fetch|NetworkError|net::ERR_FAILED|Load failed/i.test(m));
  expect(real, "브라우저 오류").toEqual([]);
}
