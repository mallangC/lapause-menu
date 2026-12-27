// 결제 테스트 도구 — 가짜 토스(e2e/toss-mock.cjs)와 짝을 이룬다
import { readFileSync } from "node:fs";
import path from "node:path";
import type { Page } from "@playwright/test";

const LOG = path.join(__dirname, ".toss-calls.jsonl");

export interface TossCall {
  at: number;
  method: string;
  path: string;
  body: Record<string, unknown>;
  status: number;
}

/** 테스트 서버가 가짜 토스에 보낸 요청 중 글자(결제 키 등)가 들어간 것 */
export function tossCalls(match: string): TossCall[] {
  let raw = "";
  try {
    raw = readFileSync(LOG, "utf8");
  } catch {
    return [];
  }
  return raw
    .split("\n")
    .filter((l) => l.includes(match))
    .map((l) => JSON.parse(l) as TossCall);
}

/** 겹치지 않는 결제 키 — 접두어로 가짜 토스의 결과를 정한다 (e2e_ok_ / e2e_reject_ / e2e_less_ / e2e_waiting_) */
export const payKey = (prefix: "ok" | "reject" | "less" | "waiting", tag = "") =>
  `e2e_${prefix}_${tag}${Date.now()}${Math.floor(Math.random() * 1e6)}`;

/** 내일 날짜 (한국 시간, YYYY-MM-DD) — 영업일·지난 시간 검사에 걸리지 않는 수령일 */
export function tomorrowKST(): string {
  const d = new Date(Date.now() + 9 * 3600_000 + 24 * 3600_000);
  return d.toISOString().slice(0, 10);
}

/**
 * 브라우저의 토스 결제창을 가짜로 — 결제창 대신 바로 성공/실패 주소로 돌아간다.
 * outcome 'ok' 면 paymentKey 를 붙여 successUrl 로, 'cancel' 이면 손님이 결제창을 닫은 것처럼 failUrl 로.
 */
export async function fakeTossWindow(page: Page, outcome: { paymentKey: string } | "cancel") {
  await page.route("https://js.tosspayments.com/**", (route) =>
    route.fulfill({
      contentType: "application/javascript",
      body: `
        window.TossPayments = function () {
          return {
            widgets: function () {
              var amount = { value: 0 };
              return {
                setAmount: async function (a) { amount = a; },
                renderPaymentWindow: async function () {
                  return { on: function (ev, cb) { if (ev === "paymentRequest") setTimeout(cb, 0); } };
                },
                requestPayment: async function (req) {
                  var outcome = ${JSON.stringify(outcome)};
                  var u = new URL(outcome === "cancel" ? req.failUrl : req.successUrl);
                  if (outcome === "cancel") {
                    u.searchParams.set("code", "PAY_PROCESS_CANCELED");
                    u.searchParams.set("message", "사용자에 의해 결제가 취소되었습니다.");
                  } else {
                    u.searchParams.set("paymentKey", outcome.paymentKey);
                    u.searchParams.set("orderId", req.orderId);
                    u.searchParams.set("amount", String(amount.value));
                  }
                  location.href = u.toString();
                },
              };
            },
          };
        };`,
    }),
  );
}
