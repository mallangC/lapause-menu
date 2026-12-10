import { NextRequest, NextResponse } from "next/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { INQUIRY_PII_RETENTION_DAYS } from "@/lib/inquiry/limits";
import { maskPii, maskTargets } from "@/lib/inquiry/mask";

export const dynamic = "force-dynamic";

// 매일 1회(크론, KST 01시) — 문의 개인정보 정리
// · 이름·번호·메일 칸은 지운다
// · 질문·AI 답·사장님 답은 개인정보 부분만 '***'로 가리고 남긴다 (서비스 개선용 — 누구인지 알 수 없는 내용만 남음)
//   가릴 곳: 문의 때 AI가 찾아 둔 조각(pii_spans) + 손님 이름 + 번호·메일 모양
// 언제:
// · 사장님이 답한 문의: 답변 후 30일
// · 연락처 없이 끝난 문의(AI 답변·관련 없는 질문): 질문 후 30일
// · 넘겼는데 사장님이 답하지 않은 문의: 넘긴 뒤 60일 (답할 시간을 더 준다)
type Row = {
  id: string;
  question: string | null;
  ai_parts: { question: string; answer: string; source: string }[] | null;
  owner_answer: string | null;
  customer_name: string | null;
  pii_spans: string[] | null;
};

export async function POST(request: NextRequest) {
  const secret = request.headers.get("x-internal-secret");
  if (!secret || secret !== process.env.INTERNAL_API_SECRET) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  const db = createAdminClient();
  const day = 24 * 60 * 60 * 1000;
  const cut30 = new Date(Date.now() - INQUIRY_PII_RETENTION_DAYS * day).toISOString();
  const cut60 = new Date(Date.now() - INQUIRY_PII_RETENTION_DAYS * 2 * day).toISOString();
  const cols = "id, question, ai_parts, owner_answer, customer_name, pii_spans";

  // 하루 최대 500건씩 (남으면 다음 날 이어서)
  const lists = await Promise.all([
    db.from("store_inquiries").select(cols).is("pii_deleted_at", null).in("status", ["answered", "dismissed"]).lt("answered_at", cut30).limit(500),
    db.from("store_inquiries").select(cols).is("pii_deleted_at", null).in("status", ["ai_answered", "needs_owner", "off_topic"]).lt("created_at", cut30).limit(500),
    db.from("store_inquiries").select(cols).is("pii_deleted_at", null).eq("status", "forwarded").lt("forwarded_at", cut60).limit(500),
  ]);
  const err = lists.find((r) => r.error)?.error;
  if (err) return NextResponse.json({ error: err.message }, { status: 500 });
  const rows = lists.flatMap((r) => (r.data ?? []) as Row[]).slice(0, 500);

  const now = new Date().toISOString();
  let masked = 0;
  let failed = 0;
  for (const r of rows) {
    const targets = maskTargets(r.pii_spans ?? [], r.customer_name);
    const { error } = await db
      .from("store_inquiries")
      .update({
        question: maskPii(r.question, targets),
        ai_parts: (r.ai_parts ?? []).map((p) => ({ ...p, question: maskPii(p.question, targets) ?? "", answer: maskPii(p.answer, targets) ?? "" })),
        owner_answer: maskPii(r.owner_answer, targets),
        customer_name: null,
        customer_phone: null,
        customer_email: null,
        pii_spans: [],
        pii_deleted_at: now,
      })
      .eq("id", r.id);
    if (error) failed++;
    else masked++;
  }
  return NextResponse.json({ ok: failed === 0, masked, failed });
}
