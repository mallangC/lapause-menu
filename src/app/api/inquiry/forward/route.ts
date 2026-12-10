import { NextRequest, NextResponse } from "next/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { clientKeyOf } from "@/lib/inquiry/limits";
import { sendOwnerPush } from "@/lib/webPush";
import { sendInquiryOwner } from "@/lib/solapi";

// 손님 문의를 사장님에게 넘기기 — 이름·번호(메일 선택)·개인정보 동의를 받아 저장하고 사장님에게 알린다
// 질문한 같은 손님(브라우저)만 넘길 수 있다
export async function POST(request: NextRequest) {
  const body = (await request.json().catch(() => null)) as {
    id?: string; name?: string; phone?: string; email?: string; consent?: boolean;
  } | null;
  const name = body?.name?.trim().slice(0, 20) ?? "";
  const phone = (body?.phone ?? "").replace(/\D/g, "");
  const email = body?.email?.trim().slice(0, 100) || null;
  if (!body?.id || !name) return NextResponse.json({ error: "이름을 입력해 주세요." }, { status: 400 });
  if (!/^01\d{8,9}$/.test(phone)) return NextResponse.json({ error: "휴대폰 번호를 확인해 주세요." }, { status: 400 });
  if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return NextResponse.json({ error: "이메일 주소를 확인해 주세요." }, { status: 400 });
  if (!body.consent) return NextResponse.json({ error: "개인정보 수집·이용에 동의해 주세요." }, { status: 400 });

  const db = createAdminClient();
  const clientKey = await clientKeyOf(request);
  const { data: inq } = await db
    .from("store_inquiries")
    .select("id, company_id, question, status, client_key")
    .eq("id", body.id)
    .maybeSingle();
  if (!inq || inq.client_key !== clientKey) return NextResponse.json({ error: "문의를 찾을 수 없어요." }, { status: 404 });
  if (inq.status === "forwarded" || inq.status === "answered" || inq.status === "dismissed") return NextResponse.json({ ok: true });

  const token = crypto.randomUUID().replace(/-/g, "");
  const { error } = await db
    .from("store_inquiries")
    .update({
      status: "forwarded",
      customer_name: name,
      customer_phone: phone,
      customer_email: email,
      consent_at: new Date().toISOString(),
      forwarded_at: new Date().toISOString(),
      answer_token: token,
    })
    .eq("id", inq.id);
  if (error) {
    console.error("[inquiry/forward] 저장 실패:", error.message);
    return NextResponse.json({ error: "잠시 후 다시 시도해 주세요." }, { status: 500 });
  }

  // 사장님에게 — 휴대폰 알림 + 알림톡(템플릿 검수 전엔 문자) · 데모 매장 제외 · 실패해도 접수는 그대로
  const { data: co } = await db.from("companies").select("name, slug, is_demo").eq("id", inq.company_id).single();
  if (co && !co.is_demo) {
    const short = (inq.question ?? "").replace(/\s+/g, " ").slice(0, 40);
    await sendOwnerPush(db, inq.company_id, {
      title: "새 문의가 들어왔어요",
      body: `${name} · ${short}`,
      url: `/${co.slug}/admin/dashboard?tab=inquiries`,
    });
    try {
      const { data: ownerPhone } = await db.rpc("get_owner_phone_by_slug", { p_slug: co.slug });
      if (ownerPhone) await sendInquiryOwner({ to: ownerPhone, companyName: co.name ?? "", customerName: name, question: short, slug: co.slug });
    } catch (err) {
      console.warn("[inquiry/forward] 사장님 알림톡 실패:", err);
    }
  }

  return NextResponse.json({ ok: true });
}
