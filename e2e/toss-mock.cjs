// 가짜 토스페이먼츠 — 테스트 서버(3100)에만 붙는다 (e2e/dev-server.mjs 가 NODE_OPTIONS --require 로 넣는다)
//
// 서버가 api.tosspayments.com 으로 보내는 요청을 인터넷으로 내보내지 않고 여기서 바로 답한다.
// 앱 코드는 그대로 두고, 결제 키·빌링키 이름으로 결과를 정한다.
//
//   결제 승인 /v1/payments/confirm (paymentKey)
//     e2e_ok_…       승인 (status DONE, 요청 금액 그대로)
//     e2e_reject_…   카드 거절 (400 REJECT_CARD_PAYMENT)
//     e2e_less_…     승인됐지만 1,000원 적게 승인 (금액 불일치 → 서버가 취소해야 함)
//     e2e_waiting_…  승인됐지만 아직 입금 전 (status WAITING_FOR_DEPOSIT)
//     그 밖          400 NOT_FOUND_PAYMENT
//   결제 취소 /v1/payments/{key}/cancel — 키에 cancelfail 이 있으면 400, 아니면 취소됨
//   빌링키 발급 /v1/billing/authorizations/issue (authKey) — e2e_ok_… 면 bk_{authKey}, 아니면 400
//   정기결제 /v1/billing/{billingKey} — 빌링키에 decline 이 있으면 400 카드 거절, 아니면 DONE
//
// 가짜 Gemini — 예약 추가 AI 채우기(/api/ai/parse-reservation)가 보내는 generativelanguage.googleapis.com 요청
//   붙여 넣은 글에 E2E_BUSY_ONCE_{표시} 가 있으면 그 표시로 처음 한 번만 503 (다시 시도하면 성공)
//   E2E_BUSY_ALWAYS 면 늘 503, E2E_CUT 이면 길이 제한에 잘린 답(MAX_TOKENS), 그 밖은 정해진 값으로 성공
//
// 들어온 요청은 모두 e2e/.toss-calls.jsonl 에 한 줄씩 남긴다 — 테스트가 "취소 요청이 갔는지" 등을 확인한다.
// 시크릿 키가 비어 있으면 실제 토스처럼 401 로 답한다 (테스트 서버 키 설정이 빠진 걸 바로 알 수 있게).
const fs = require("node:fs");
const path = require("node:path");

const LOG = path.join(__dirname, ".toss-calls.jsonl");
const HOST = "https://api.tosspayments.com";
const GEMINI = "https://generativelanguage.googleapis.com";
/** E2E_BUSY_ONCE 표시로 이미 한 번 거절했는지 — 요청 기록 파일로 본다 (Next 가 여러 프로세스로 나눠 돌려도 맞게) */
const busyOnceSeen = (mark) => {
  try {
    return fs.readFileSync(LOG, "utf8").includes(mark);
  } catch {
    return false;
  }
};

const geminiAnswer = (status, body) =>
  new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });

function handleGemini(body) {
  const text = body?.contents?.[0]?.parts?.[0]?.text ?? "";
  const busy = { error: { code: 503, message: "The model is overloaded. Please try again later.", status: "UNAVAILABLE" } };
  if (text.includes("E2E_BUSY_ALWAYS")) return geminiAnswer(503, busy);
  const once = text.match(/E2E_BUSY_ONCE_\w+/);
  if (once && !busyOnceSeen(once[0])) return geminiAnswer(503, busy);
  if (text.includes("E2E_CUT")) {
    return geminiAnswer(200, {
      candidates: [{ content: { parts: [{ text: '{"ordererName": "잘린손' }] }, finishReason: "MAX_TOKENS" }],
      usageMetadata: { candidatesTokenCount: 4096 },
    });
  }
  const parsed = { ordererName: "에이아이손님", ordererPhone: "01055556666", requests: "가짜 Gemini 가 채운 요청 사항" };
  return geminiAnswer(200, { candidates: [{ content: { parts: [{ text: JSON.stringify(parsed) }] }, finishReason: "STOP" }] });
}

const realFetch = globalThis.fetch;
if (realFetch && !globalThis.__e2eTossMock) {
  globalThis.__e2eTossMock = true;

  const json = (status, body) =>
    new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });

  const handle = (method, pathname, body, auth) => {
    const secret = Buffer.from((auth ?? "").replace(/^Basic\s+/i, ""), "base64").toString().replace(/:$/, "");
    if (!secret) return json(401, { code: "UNAUTHORIZED_KEY", message: "인증되지 않은 시크릿 키 혹은 클라이언트 키 입니다." });

    if (method === "POST" && pathname === "/v1/payments/confirm") {
      const { paymentKey = "", orderId, amount } = body;
      const base = { paymentKey, orderId, method: "카드", approvedAt: new Date().toISOString() };
      if (paymentKey.startsWith("e2e_ok_")) return json(200, { ...base, status: "DONE", totalAmount: amount });
      if (paymentKey.startsWith("e2e_less_")) return json(200, { ...base, status: "DONE", totalAmount: amount - 1000 });
      if (paymentKey.startsWith("e2e_waiting_")) return json(200, { ...base, status: "WAITING_FOR_DEPOSIT", totalAmount: amount });
      if (paymentKey.startsWith("e2e_reject_")) return json(400, { code: "REJECT_CARD_PAYMENT", message: "한도초과 혹은 잔액부족으로 결제에 실패했습니다." });
      return json(400, { code: "NOT_FOUND_PAYMENT", message: "존재하지 않는 결제 정보 입니다." });
    }

    const cancel = pathname.match(/^\/v1\/payments\/([^/]+)\/cancel$/);
    if (method === "POST" && cancel) {
      const key = decodeURIComponent(cancel[1]);
      if (key.includes("cancelfail")) return json(400, { code: "NOT_CANCELABLE_PAYMENT", message: "취소 할 수 없는 결제 입니다." });
      return json(200, { paymentKey: key, status: "CANCELED", cancels: [{ cancelReason: body.cancelReason }] });
    }

    if (method === "POST" && pathname === "/v1/billing/authorizations/issue") {
      const { authKey = "", customerKey } = body;
      if (authKey.startsWith("e2e_ok_")) return json(200, { billingKey: `bk_${authKey}`, customerKey, method: "카드" });
      return json(400, { code: "INVALID_AUTH_KEY", message: "카드 인증에 실패했습니다." });
    }

    const charge = pathname.match(/^\/v1\/billing\/([^/]+)$/);
    if (method === "POST" && charge && charge[1] !== "authorizations") {
      const billingKey = decodeURIComponent(charge[1]);
      if (billingKey.includes("decline")) return json(400, { code: "REJECT_CARD_COMPANY", message: "카드사에서 결제를 거절했습니다." });
      return json(200, { paymentKey: `pay_${body.orderId}`, orderId: body.orderId, status: "DONE", totalAmount: body.amount });
    }

    if (method === "GET" && pathname.startsWith("/v1/payments/orders/")) {
      return json(404, { code: "NOT_FOUND_PAYMENT", message: "존재하지 않는 결제 정보 입니다." });
    }

    return json(404, { code: "E2E_MOCK_UNKNOWN", message: `가짜 토스에 없는 요청: ${method} ${pathname}` });
  };

  globalThis.fetch = async function e2eFetch(input, init) {
    const url = typeof input === "string" ? input : input instanceof URL ? input.href : input?.url;
    if (typeof url === "string" && url.startsWith(GEMINI)) {
      let body = {};
      try {
        body = init?.body ? JSON.parse(String(init.body)) : {};
      } catch {
        body = {};
      }
      const res = handleGemini(body);
      const pathname = new URL(url).pathname;
      const text = body?.contents?.[0]?.parts?.[0]?.text ?? "";
      try {
        fs.appendFileSync(LOG, JSON.stringify({ at: Date.now(), method: "POST", path: pathname, body: { text }, status: res.status }) + "\n");
      } catch {
        /* 기록 실패는 무시 */
      }
      return res;
    }
    if (typeof url !== "string" || !url.startsWith(HOST)) return realFetch.call(this, input, init);

    const method = (init?.method ?? (typeof input === "object" && input?.method) ?? "GET").toUpperCase();
    const headers = new Headers(init?.headers ?? (typeof input === "object" ? input?.headers : undefined));
    let body = {};
    try {
      body = init?.body ? JSON.parse(String(init.body)) : {};
    } catch {
      body = {};
    }
    const { pathname } = new URL(url);
    const res = handle(method, pathname, body, headers.get("authorization"));
    try {
      fs.appendFileSync(LOG, JSON.stringify({ at: Date.now(), method, path: pathname, body, status: res.status }) + "\n");
    } catch {
      /* 기록 실패는 무시 */
    }
    return res;
  };
}
