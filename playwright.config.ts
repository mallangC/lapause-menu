import { defineConfig, devices } from "@playwright/test";

// 테스트 대상 주소 — 기본은 로컬 개발 서버(3000). 테스트 DB를 붙인 서버가 따로 있으면 E2E_BASE_URL로 바꾼다.
const baseURL = process.env.E2E_BASE_URL ?? "http://localhost:3000";
// 테스트 DB 서버(3100)일 때만 e2e/testdb (로그인·데이터가 필요한 테스트)를 돌린다
const withTestDb = baseURL.includes(":3100");

export default defineConfig({
  testDir: "./e2e",
  timeout: 60_000,
  expect: { timeout: 15_000 },
  fullyParallel: true,
  // 개발 서버는 첫 접속 때 페이지를 컴파일하느라 느리다 — 동시에 너무 많이 열지 않는다
  workers: process.env.CI ? 2 : 3,
  // next dev 는 여러 페이지를 동시에 컴파일할 때 가끔 500(__webpack_modules__[moduleId] is not a function)을 낸다 — 앱 버그가 아니라 개발 서버 문제.
  // 한 번 다시 시도하고, 다시 해서 통과한 테스트는 결과에 flaky 로 따로 표시된다 (두 번 다 실패하면 진짜 실패)
  retries: 1,
  reporter: [["list"], ["html", { open: "never" }]],
  use: {
    baseURL,
    locale: "ko-KR",
    timezoneId: "Asia/Seoul",
    trace: "retain-on-failure",
    screenshot: "only-on-failure",
  },
  projects: [
    // 로그인 상태 저장 (테스트 DB 전용)
    ...(withTestDb ? [{ name: "setup", testMatch: /testdb\/.*\.setup\.ts/ }] : []),
    {
      name: "desktop",
      use: { ...devices["Desktop Chrome"] },
      testIgnore: withTestDb ? undefined : /testdb\//,
      dependencies: withTestDb ? ["setup"] : [],
    },
    // 손님 화면은 대부분 휴대폰으로 본다
    {
      name: "mobile",
      use: { ...devices["Pixel 7"] },
      grep: /@mobile/,
      testIgnore: withTestDb ? undefined : /testdb\//,
      dependencies: withTestDb ? ["setup"] : [],
    },
  ],
  // 3000: 켜 둔 개발 서버를 그대로 쓴다 (같은 폴더에서 두 번째 next dev 를 띄우면 .next가 꼬인다)
  // 3100: 테스트 DB를 보는 테스트 서버(npm run dev:e2e) — 빌드 폴더가 .next-e2e 라 3000과 부딪히지 않는다
  webServer: {
    command: baseURL.includes(":3100") ? "npm run dev:e2e" : "npm run dev",
    url: baseURL,
    reuseExistingServer: true,
    timeout: 180_000,
  },
});
