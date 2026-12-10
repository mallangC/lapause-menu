import type { NextRequest } from "next/server";

// 매장 문의 제한 — 숫자만 바꾸면 된다
/** 한 손님(브라우저 정보 + IP) 하루 질문 수 */
export const INQUIRY_PER_CLIENT_DAILY = 5;
/** 한 매장 하루 AI 답변 수 — 넘으면 AI 답을 멈추고 사장님에게 넘긴다 (AI 비용 상한) */
export const INQUIRY_AI_PER_STORE_DAILY = 100;
/** 질문 글자 수 */
export const INQUIRY_MAX_LENGTH = 300;
/** 사장님 답변 후 개인정보(이름·번호·메일·질문 원문)를 지우기까지 */
export const INQUIRY_PII_RETENTION_DAYS = 30;

/** 오늘(한국 날짜) 0시 — ISO */
export const kstTodayStartIso = () => {
  const k = new Date(Date.now() + 9 * 60 * 60 * 1000);
  return new Date(Date.UTC(k.getUTCFullYear(), k.getUTCMonth(), k.getUTCDate()) - 9 * 60 * 60 * 1000).toISOString();
};

/** 손님 구분 키 — IP + 브라우저 정보 해시 (그대로 저장하지 않는다) */
export async function clientKeyOf(req: NextRequest): Promise<string> {
  const ip = req.headers.get("cf-connecting-ip") || req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || "unknown";
  const ua = req.headers.get("user-agent") || "";
  const salt = process.env.INTERNAL_API_SECRET || "flo-aide";
  const buf = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(`${salt}|${ip}|${ua}`));
  return Array.from(new Uint8Array(buf)).map((b) => b.toString(16).padStart(2, "0")).join("").slice(0, 40);
}
