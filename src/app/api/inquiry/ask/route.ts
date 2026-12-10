import { NextRequest, NextResponse } from "next/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { answerInquiry, type InquiryPart } from "@/lib/ai/inquiry";
import { buildStoreFacts } from "@/lib/inquiry/storeFacts";
import { cleanVisitorId } from "@/lib/visitor";
import { clientKeyOf, INQUIRY_AI_PER_STORE_DAILY, INQUIRY_MAX_LENGTH, INQUIRY_PER_CLIENT_DAILY, kstTodayStartIso } from "@/lib/inquiry/limits";

// 손님 문의 — 질문을 받아 AI가 답할 수 있는 것만 답한다 (매장 설정 + 사장님이 저장한 Q&A)
// 못 답한 게 있으면 needsOwner — 화면에서 연락처를 받아 사장님에게 넘긴다 (/api/inquiry/forward)
export async function POST(request: NextRequest) {
  const body = (await request.json().catch(() => null)) as { slug?: string; question?: string; visitorId?: string } | null;
  const slug = body?.slug?.trim();
  const question = body?.question?.trim().slice(0, INQUIRY_MAX_LENGTH);
  if (!slug || !question) return NextResponse.json({ error: "질문을 입력해 주세요." }, { status: 400 });

  const db = createAdminClient();
  const { data: company } = await db
    .from("companies")
    .select("id, name, phone, settings:company_settings(*)")
    .eq("slug", slug)
    .maybeSingle();
  if (!company) return NextResponse.json({ error: "매장을 찾을 수 없어요." }, { status: 404 });

  const clientKey = await clientKeyOf(request);
  const todayStart = kstTodayStartIso();

  // 한 손님 하루 5개
  const { count: mine } = await db
    .from("store_inquiries")
    .select("id", { count: "exact", head: true })
    .eq("company_id", company.id)
    .eq("client_key", clientKey)
    .gte("created_at", todayStart);
  if ((mine ?? 0) >= INQUIRY_PER_CLIENT_DAILY) {
    return NextResponse.json({ error: `오늘은 질문을 ${INQUIRY_PER_CLIENT_DAILY}개까지 할 수 있어요. 내일 다시 물어봐 주세요.`, limited: true }, { status: 429 });
  }

  // 매장 하루 AI 답변 상한 — 넘으면 AI 없이 사장님에게
  const { count: storeToday } = await db
    .from("store_inquiries")
    .select("id", { count: "exact", head: true })
    .eq("company_id", company.id)
    .gte("created_at", todayStart);
  const aiAllowed = (storeToday ?? 0) < INQUIRY_AI_PER_STORE_DAILY;

  let parts: InquiryPart[] = [{ question, answer: "", source: "none" }];
  let offTopic = false;
  // 질문 속 개인정보 조각 (30일 뒤 이 부분만 가린다)
  let piiSpans: string[] = [];
  if (aiAllowed) {
    try {
      const settings = (Array.isArray(company.settings) ? company.settings[0] : company.settings) ?? {};
      const [{ data: products }, { data: qa }] = await Promise.all([
        db.from("products").select("name, price, product_type, status, instant").eq("company_id", company.id),
        db.from("store_qa").select("question, answer").eq("company_id", company.id).order("updated_at", { ascending: false }).limit(80),
      ]);
      const facts = buildStoreFacts({ companyName: company.name ?? slug, phone: company.phone ?? null, settings, products: products ?? [] });
      const ai = await answerInquiry({ facts, qa: qa ?? [], question });
      offTopic = ai.off_topic;
      piiSpans = ai.pii;
      if (!offTopic && ai.parts.length > 0) parts = ai.parts;
      if (offTopic) parts = [];
    } catch (err) {
      // AI가 실패해도 손님은 사장님에게 물어볼 수 있게
      console.warn("[inquiry/ask] AI 실패 — 사장님에게 넘김:", err);
    }
  }

  const needsOwner = !offTopic && parts.some((p) => p.source === "none");
  const { data: saved, error } = await db
    .from("store_inquiries")
    .insert({
      company_id: company.id,
      question,
      ai_parts: parts,
      status: offTopic ? "off_topic" : needsOwner ? "needs_owner" : "ai_answered",
      client_key: clientKey,
      pii_spans: piiSpans,
      // 같은 방문자가 나중에 주문하면 'AI 문의 후 주문'으로 이어 본다
      visitor_id: cleanVisitorId(body?.visitorId),
    })
    .select("id")
    .single();
  if (error) {
    console.error("[inquiry/ask] 저장 실패:", error.message);
    return NextResponse.json({ error: "잠시 후 다시 시도해 주세요." }, { status: 500 });
  }

  return NextResponse.json({
    id: saved.id,
    offTopic,
    needsOwner,
    parts: parts.filter((p) => p.source !== "none").map((p) => ({ question: p.question, answer: p.answer })),
    remaining: Math.max(0, INQUIRY_PER_CLIENT_DAILY - (mine ?? 0) - 1),
  });
}
