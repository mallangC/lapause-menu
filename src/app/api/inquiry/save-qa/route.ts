import { NextRequest, NextResponse } from "next/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { ownerInquiry } from "@/lib/inquiry/ownerAuth";
import { extractQa } from "@/lib/ai/inquiry";

// 사장님 → 'AI 답변 수정하기' — 고친 답을 핵심만 뽑아 Q&A로 저장 (다음 손님부터 AI가 이 답을 쓴다)
// 이미 그 답을 받은 손님에게는 다시 보내지 않는다
export async function POST(request: NextRequest) {
  const body = (await request.json().catch(() => null)) as { id?: string; answer?: string } | null;
  const answer = body?.answer?.trim().slice(0, 1000);
  if (!body?.id || !answer) return NextResponse.json({ error: "답변을 입력해 주세요." }, { status: 400 });

  const found = await ownerInquiry(body.id);
  if (!found) return NextResponse.json({ error: "문의를 찾을 수 없어요." }, { status: 404 });
  const { inq, company } = found;
  if (!inq.question) return NextResponse.json({ error: "기간이 지나 질문 내용이 지워진 문의예요." }, { status: 400 });

  try {
    const qa = await extractQa({ question: inq.question, answer });
    const { data, error } = await createAdminClient()
      .from("store_qa")
      .insert({ company_id: company.id, question: qa.question, answer: qa.answer, source_inquiry_id: inq.id })
      .select("id, question, answer, updated_at")
      .single();
    if (error) throw error;
    return NextResponse.json({ ok: true, qa: data });
  } catch (err) {
    console.warn("[inquiry/save-qa] 실패:", err);
    return NextResponse.json({ error: "저장하지 못했어요. 다시 시도해 주세요." }, { status: 500 });
  }
}
