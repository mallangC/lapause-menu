import { blockIfInactive } from "@/lib/requireActiveCompany";
import { getAuthUser } from "@/lib/supabase/authUser";
import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { MOODS } from "@/lib/constants";
import { buildReservationPrompt, reservationResponseSchema, type ParsedReservation } from "@/lib/ai/reservationPrompt";

export const dynamic = "force-dynamic";

// 예약 추가 AI 채우기 — 사장님이 붙여 넣은 손님 메시지를 우리 예약 폼 칸(JSON)으로 바꿔 돌려준다. 저장은 하지 않는다.
// 남용 막기: ① 로그인한 사장님 본인 매장만 ② 매장별 하루 100회 (한국 날짜 기준, DB에서 센다) ③ 한 번에 3,000자까지

/** 매장별 하루 사용 횟수 */
const DAILY_LIMIT = 100;
/** 붙여 넣는 글 최대 길이 */
const MAX_TEXT = 3000;
/** Gemini 모델 — 바꿀 때는 환경변수 GEMINI_MODEL */
const MODEL = process.env.GEMINI_MODEL || "gemini-3.8-flash";
/** 답 길이 제한 (토큰) */
const MAX_OUTPUT_TOKENS = 4096;
/** 다시 시도할 Gemini 응답 — 분당 요청 초과·서버 오류·바쁨 */
const RETRY_STATUS = new Set([429, 500, 503]);
/** 다시 시도 전 기다리는 시간 — 두 번까지 */
const RETRY_DELAYS_MS = [1000, 2500];

export async function POST(request: NextRequest) {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) return NextResponse.json({ error: "자동으로 채우기를 아직 쓸 수 없어요." }, { status: 503 });

  // ① 로그인한 사장님만
  const supabase = await createClient();
  const user = await getAuthUser(supabase);
  if (!user) return NextResponse.json({ error: "로그인이 필요해요." }, { status: 401 });

  const body = (await request.json().catch(() => null)) as { companyId?: string; text?: string; productTypes?: unknown } | null;
  const companyId = body?.companyId;
  const text = (body?.text ?? "").trim();
  if (!companyId || !text) return NextResponse.json({ error: "붙여 넣은 내용이 없어요." }, { status: 400 });
  if (text.length > MAX_TEXT) return NextResponse.json({ error: `한 번에 ${MAX_TEXT.toLocaleString()}자까지 넣을 수 있어요.` }, { status: 400 });

  // 본인 매장인지
  const { data: company } = await supabase.from("companies").select("id").eq("id", companyId).eq("owner_id", user.id).single();
  if (company) { const blocked = await blockIfInactive(companyId); if (blocked) return blocked; } // 구독이 끝난 매장은 보기만
  if (!company) return NextResponse.json({ error: "권한이 없어요." }, { status: 403 });

  // 매장 상품 유형 — 폼에서 보낸 목록 (짧은 글자만, 최대 30개)
  const productTypes = Array.isArray(body?.productTypes)
    ? (body!.productTypes as unknown[]).filter((t): t is string => typeof t === "string" && t.length > 0 && t.length <= 20).slice(0, 30)
    : [];
  if (productTypes.length === 0) productTypes.push("꽃다발", "꽃바구니", "센터피스", "화병꽂이");

  // ② 매장별 하루 횟수 — 다 썼으면 null
  const admin = createAdminClient();
  const { data: used, error: quotaError } = await admin.rpc("ai_usage_take", { p_company_id: companyId, p_limit: DAILY_LIMIT });
  if (quotaError) {
    console.error("[ai/parse-reservation] 사용 횟수 확인 실패:", quotaError.message);
    return NextResponse.json({ error: "잠시 후 다시 시도해 주세요." }, { status: 500 });
  }
  if (used == null) return NextResponse.json({ error: `오늘 사용 횟수(${DAILY_LIMIT}회)를 다 썼어요. 내일 다시 쓸 수 있어요.` }, { status: 429 });

  const refund = () => admin.rpc("ai_usage_refund", { p_company_id: companyId }).then(() => {}, () => {});

  try {
    const payload = JSON.stringify({
      systemInstruction: { parts: [{ text: buildReservationPrompt({ productTypes, moods: MOODS }) }] },
      contents: [{ role: "user", parts: [{ text }] }],
      generationConfig: {
        temperature: 0,
        // 상품이 여러 개이고 카드 문구가 긴 주문도 답이 끝까지 오도록 (쓴 만큼만 요금이 나가 늘려도 짧은 주문 요금은 같다)
        maxOutputTokens: MAX_OUTPUT_TOKENS,
        // 생각 단계 끔 — 정리만 하면 되는 일이라 정확도는 같고 응답이 두 배 빠르다 (약 6초 → 3초)
        thinkingConfig: { thinkingBudget: 0 },
        responseMimeType: "application/json",
        responseSchema: reservationResponseSchema({ productTypes, moods: MOODS }),
      },
    });

    // Gemini가 바쁘거나(503) 분당 요청이 몰리면(429) 잠깐 뒤 다시 — 거절된 요청은 요금이 나가지 않는다
    let res: Response | null = null;
    for (let attempt = 1; attempt <= RETRY_DELAYS_MS.length + 1; attempt++) {
      res = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${MODEL}:generateContent`, {
        method: "POST",
        headers: { "Content-Type": "application/json", "x-goog-api-key": apiKey },
        body: payload,
        signal: AbortSignal.timeout(30000),
      });
      if (res.ok || !RETRY_STATUS.has(res.status) || attempt > RETRY_DELAYS_MS.length) break;
      console.warn(`[ai/parse-reservation] Gemini ${res.status} — ${attempt}번째 실패, 다시 시도:`, (await res.text()).slice(0, 300));
      await new Promise((r) => setTimeout(r, RETRY_DELAYS_MS[attempt - 1]));
    }
    if (!res || !res.ok) {
      console.error(`[ai/parse-reservation] Gemini 오류 (다시 시도까지 실패):`, res?.status, res ? (await res.text()).slice(0, 500) : "");
      await refund();
      return NextResponse.json({ error: "내용을 읽지 못했어요. 잠시 후 다시 시도해 주세요." }, { status: 502 });
    }
    const data = (await res.json()) as {
      candidates?: { content?: { parts?: { text?: string }[] }; finishReason?: string }[];
      usageMetadata?: { promptTokenCount?: number; candidatesTokenCount?: number };
    };
    const candidate = data.candidates?.[0];
    const raw = candidate?.content?.parts?.map((p) => p.text ?? "").join("") ?? "";
    // 답이 끝까지 오지 않았으면(MAX_TOKENS: 길이 제한에 잘림, SAFETY 등) 어떤 이유인지 남긴다
    if (candidate?.finishReason && candidate.finishReason !== "STOP") {
      console.error(
        `[ai/parse-reservation] 답이 끝나지 않음: finishReason=${candidate.finishReason}, 입력 ${text.length}자, 출력 토큰 ${data.usageMetadata?.candidatesTokenCount ?? "?"}`,
      );
      await refund();
      return NextResponse.json({ error: "내용을 읽지 못했어요. 잠시 후 다시 시도해 주세요." }, { status: 502 });
    }
    let parsed: ParsedReservation;
    try {
      parsed = JSON.parse(raw) as ParsedReservation;
    } catch {
      console.error(`[ai/parse-reservation] 답을 읽지 못함 (JSON 아님): 입력 ${text.length}자, 답 앞부분:`, raw.slice(0, 200));
      await refund();
      return NextResponse.json({ error: "내용을 읽지 못했어요. 잠시 후 다시 시도해 주세요." }, { status: 502 });
    }
    return NextResponse.json({ result: parsed, used, limit: DAILY_LIMIT });
  } catch (e) {
    console.error("[ai/parse-reservation] 실패:", e);
    await refund();
    return NextResponse.json({ error: "내용을 읽지 못했어요. 잠시 후 다시 시도해 주세요." }, { status: 502 });
  }
}
