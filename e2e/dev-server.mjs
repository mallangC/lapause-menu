// 테스트 서버 — 로컬 Docker 테스트 DB를 보는 next dev (포트 3100, 빌드 폴더 .next-e2e)
//
// 안전장치
// 1) .env.local 에 있는 키는 전부 빈 값으로 덮어쓴다 — 운영 DB·결제·알림톡·메일·AI 키가 테스트 서버로 새지 않게.
//    (next는 이미 있는 환경 변수를 .env.local 로 덮어쓰지 않는다)
// 2) Supabase 주소·키는 `supabase status` 로 로컬 테스트 DB 값을 읽어 넣는다.
// 3) Supabase 주소가 로컬이 아니면 켜지 않는다.
// 테스트에 따로 필요한 값은 .env.e2e (깃 제외) 에 적으면 마지막에 덮어쓴다.
import { execFileSync, spawn } from "node:child_process";
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

const PORT = process.env.E2E_PORT ?? "3100";

function parseEnv(file) {
  if (!existsSync(file)) return {};
  const out = {};
  for (const line of readFileSync(file, "utf8").split("\n")) {
    const m = line.match(/^\s*([A-Za-z_][A-Za-z0-9_]*)\s*=\s*(.*)\s*$/);
    if (m) out[m[1]] = m[2].replace(/^["']|["']$/g, "");
  }
  return out;
}

let status;
try {
  const raw = execFileSync("npx", ["supabase", "status", "-o", "env", "--workdir", "e2e/db"], { encoding: "utf8" });
  status = {};
  for (const line of raw.split("\n")) {
    const m = line.match(/^([A-Z_]+)="?(.*?)"?$/);
    if (m) status[m[1]] = m[2];
  }
} catch {
  console.error("테스트 DB가 꺼져 있어요. 먼저 `npm run db:e2e:start` 를 실행하세요.");
  process.exit(1);
}

const env = { ...process.env };
for (const key of Object.keys(parseEnv(".env.local"))) env[key] = "";

Object.assign(env, {
  E2E: "1",
  NEXT_PUBLIC_SUPABASE_URL: status.API_URL,
  NEXT_PUBLIC_SUPABASE_ANON_KEY: status.PUBLISHABLE_KEY || status.ANON_KEY,
  SUPABASE_SERVICE_ROLE_KEY: status.SECRET_KEY || status.SERVICE_ROLE_KEY,
  NEXT_PUBLIC_SITE_URL: `http://localhost:${PORT}`,
  INTERNAL_API_SECRET: "e2e-internal-secret",
  RESIDENT_NUMBER_ENC_KEY: "e2e0000000000000000000000000000000000000000000000000000000000000",
  // 결제 — 토스 요청은 가짜 토스(e2e/toss-mock.cjs)가 받으므로 실제 키가 아닌 테스트용 값
  TOSS_WIDGET_SECRET_KEY: "test_sk_e2e_widget",
  TOSS_BILLING_SECRET_KEY: "test_sk_e2e_billing",
  NEXT_PUBLIC_TOSS_WIDGET_CLIENT_KEY: "test_ck_e2e_widget",
  NEXT_PUBLIC_TOSS_BILLING_CLIENT_KEY: "test_ck_e2e_billing",
  // 예약 추가 AI 채우기 — Gemini 요청도 가짜(e2e/toss-mock.cjs)가 받는다
  GEMINI_API_KEY: "e2e-gemini",
  // 서버가 api.tosspayments.com 으로 보내는 요청을 가짜 토스로 돌린다
  NODE_OPTIONS: `${process.env.NODE_OPTIONS ?? ""} --require ${fileURLToPath(new URL("./toss-mock.cjs", import.meta.url))}`.trim(),
  ...parseEnv(".env.e2e"),
});

const url = env.NEXT_PUBLIC_SUPABASE_URL ?? "";
if (!/^http:\/\/(127\.0\.0\.1|localhost)(:\d+)?$/.test(url)) {
  console.error(`Supabase 주소가 로컬 테스트 DB가 아니에요 (${url}). 테스트 서버를 켜지 않습니다.`);
  process.exit(1);
}

// 가짜 토스 요청 기록은 서버를 켤 때마다 비운다
writeFileSync(new URL("./.toss-calls.jsonl", import.meta.url), "");

console.log(`테스트 서버: http://localhost:${PORT} → 테스트 DB ${url}`);
const child = spawn("npx", ["next", "dev", "-p", PORT], { env, stdio: "inherit" });
child.on("exit", (code) => process.exit(code ?? 0));
for (const sig of ["SIGINT", "SIGTERM"]) process.on(sig, () => child.kill(sig));
