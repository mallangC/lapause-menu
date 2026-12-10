import { NextRequest, NextResponse } from "next/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { ownerInquiry } from "@/lib/inquiry/ownerAuth";

// 사장님 → 넘어온 문의를 '답변 안 함'으로 (전화로 해결했거나 장난 문의 등) — 답변 대기에서 빠진다
// undo 면 다시 답변 대기로. 손님에게는 아무것도 보내지 않는다
// answered_at 은 '처리 끝낸 때'로 같이 쓴다 → 30일 뒤 개인정보 지우기(크론)가 답변 완료와 똑같이 돈다
export async function POST(request: NextRequest) {
  const body = (await request.json().catch(() => null)) as { id?: string; undo?: boolean } | null;
  if (!body?.id) return NextResponse.json({ error: "문의를 찾을 수 없어요." }, { status: 400 });

  const found = await ownerInquiry(body.id);
  if (!found) return NextResponse.json({ error: "문의를 찾을 수 없어요." }, { status: 404 });
  const { inq } = found;
  const from = body.undo ? "dismissed" : "forwarded";
  if (inq.status !== from) return NextResponse.json({ error: "답변 대기 중인 문의만 바꿀 수 있어요." }, { status: 400 });

  const { error } = await createAdminClient()
    .from("store_inquiries")
    .update(body.undo ? { status: "forwarded", answered_at: null } : { status: "dismissed", answered_at: new Date().toISOString() })
    .eq("id", inq.id)
    .eq("status", from);
  if (error) return NextResponse.json({ error: "저장하지 못했어요. 다시 시도해 주세요." }, { status: 500 });
  return NextResponse.json({ ok: true });
}
