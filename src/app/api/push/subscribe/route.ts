import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { sendWebPush } from "@/lib/webPush";

// 사장님 '이 기기로 알림 받기' — 기기 등록(POST)·해제(DELETE), 공개 키(GET)

/** 기기가 알림을 구독할 때 쓰는 공개 키 */
export async function GET() {
  const publicKey = process.env.VAPID_PUBLIC_KEY;
  if (!publicKey) return NextResponse.json({ error: "알림 설정이 아직 준비되지 않았어요." }, { status: 503 });
  return NextResponse.json({ publicKey });
}

export async function POST(request: NextRequest) {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: "로그인이 필요해요." }, { status: 401 });

  const body = await request.json().catch(() => null) as {
    companyId?: string;
    slug?: string;
    subscription?: { endpoint?: string; keys?: { p256dh?: string; auth?: string } };
  } | null;
  const endpoint = body?.subscription?.endpoint;
  const p256dh = body?.subscription?.keys?.p256dh;
  const auth = body?.subscription?.keys?.auth;
  if (!body?.companyId || !endpoint || !p256dh || !auth || !/^https:\/\//.test(endpoint)) {
    return NextResponse.json({ error: "잘못된 요청이에요." }, { status: 400 });
  }

  // 내 매장인지 확인
  const { data: company } = await supabase.from("companies").select("id, slug").eq("id", body.companyId).eq("owner_id", user.id).maybeSingle();
  if (!company) return NextResponse.json({ error: "권한이 없어요." }, { status: 403 });

  const admin = createAdminClient();
  const { error } = await admin.from("push_subscriptions").upsert(
    { company_id: company.id, user_id: user.id, endpoint, p256dh, auth, user_agent: request.headers.get("user-agent")?.slice(0, 300) ?? null },
    { onConflict: "endpoint" },
  );
  if (error) {
    console.error("[push/subscribe] 저장 실패:", error.message);
    return NextResponse.json({ error: "저장하지 못했어요. 다시 시도해 주세요." }, { status: 500 });
  }

  // 바로 확인용 알림 한 번 — 사장님이 알림이 오는 걸 눈으로 확인하게
  try {
    await sendWebPush({ endpoint, p256dh, auth }, {
      title: "알림이 활성화됐어요",
      body: "새 예약이 접수되면 이 기기로 바로 알려 드려요.",
      url: `/${company.slug}/admin/dashboard?tab=myinfo`,
      tag: "push-enabled",
    });
  } catch (err) {
    console.warn("[push/subscribe] 확인 알림 실패:", err);
  }

  return NextResponse.json({ ok: true });
}

export async function DELETE(request: NextRequest) {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: "로그인이 필요해요." }, { status: 401 });

  const body = await request.json().catch(() => null) as { endpoint?: string } | null;
  if (!body?.endpoint) return NextResponse.json({ error: "잘못된 요청이에요." }, { status: 400 });

  await createAdminClient().from("push_subscriptions").delete().eq("endpoint", body.endpoint).eq("user_id", user.id);
  return NextResponse.json({ ok: true });
}
