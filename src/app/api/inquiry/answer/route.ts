import { NextRequest, NextResponse } from "next/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { ownerInquiry } from "@/lib/inquiry/ownerAuth";
import { sendInquiryAnswerCustomer } from "@/lib/solapi";
import { extractQa, findPii } from "@/lib/ai/inquiry";

// 사장님 → 넘어온 문의에 답하기: 저장하고 손님에게 알림톡(검수 전엔 문자) + 답변 보기 링크
// saveQa 면 핵심만 뽑아 Q&A로도 저장 (다음 손님부터 AI가 쓴다)
export async function POST(request: NextRequest) {
  const body = (await request.json().catch(() => null)) as { id?: string; answer?: string; saveQa?: boolean } | null;
  const answer = body?.answer?.trim().slice(0, 1000);
  if (!body?.id || !answer) return NextResponse.json({ error: "답변을 입력해 주세요." }, { status: 400 });

  const found = await ownerInquiry(body.id);
  if (!found) return NextResponse.json({ error: "문의를 찾을 수 없어요." }, { status: 404 });
  const { inq, company } = found;
  if (inq.status !== "forwarded" && inq.status !== "answered") return NextResponse.json({ error: "연락처를 남긴 문의에만 답변을 보낼 수 있어요." }, { status: 400 });

  const db = createAdminClient();
  const first = inq.status === "forwarded";
  const { error } = await db.from("store_inquiries").update({ owner_answer: answer, status: "answered", answered_at: new Date().toISOString() }).eq("id", inq.id);
  if (error) return NextResponse.json({ error: "저장하지 못했어요. 다시 시도해 주세요." }, { status: 500 });

  // 손님에게 — 처음 답할 때만 (고쳐 쓸 때는 링크에서 바뀐 답이 보인다)
  let notified = false;
  if (first && !company.is_demo && inq.customer_phone && inq.answer_token) {
    try {
      await sendInquiryAnswerCustomer({ to: inq.customer_phone, companyName: company.name ?? "", slug: company.slug, token: inq.answer_token });
      notified = true;
    } catch (err) {
      console.warn("[inquiry/answer] 손님 알림 실패:", err);
    }
  }

  // 사장님 답변 속 개인정보 조각 — 30일 뒤 문의 기록을 가릴 때 쓴다 (실패해도 번호·메일·손님 이름은 코드로 가린다)
  try {
    const found = await findPii(answer);
    if (found.length > 0) {
      const merged = [...new Set([...(inq.pii_spans ?? []), ...found])].slice(0, 40);
      await db.from("store_inquiries").update({ pii_spans: merged }).eq("id", inq.id);
    }
  } catch (err) {
    console.warn("[inquiry/answer] 개인정보 조각 찾기 실패:", err);
  }

  let qaSaved = false;
  if (body.saveQa && inq.question) {
    try {
      const qa = await extractQa({ question: inq.question, answer });
      await db.from("store_qa").insert({ company_id: company.id, question: qa.question, answer: qa.answer, source_inquiry_id: inq.id });
      qaSaved = true;
    } catch (err) {
      console.warn("[inquiry/answer] Q&A 저장 실패:", err);
    }
  }

  return NextResponse.json({ ok: true, notified, qaSaved });
}
