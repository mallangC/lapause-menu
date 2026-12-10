import { NextRequest, NextResponse } from "next/server";
import { createClient as createAdminClient } from "@supabase/supabase-js";
import { sendOwnerAlimtalkJob, type OwnerAlimtalkJob } from "@/lib/ownerAlimtalk";

export const dynamic = "force-dynamic";

// 1분마다(크론) — 휴대폰 알림이 간 사장님에게 10분 미뤄 둔 알림톡 중 때가 된 것을 보낸다
// · 그 사이 예약 상태가 바뀌었거나(사장님이 확인) 예약이 지워졌으면 보내지 않는다
// · 링크결제 완료는 상태가 바뀌지 않으므로 — 알림 종에서 '확인'(pay_unchecked=false)했으면 보내지 않는다
// · 한 번 꺼낸 건 먼저 지우고 보낸다 (크론이 겹쳐도 두 번 가지 않게)
export async function POST(request: NextRequest) {
  const secret = request.headers.get("x-internal-secret");
  if (!secret || secret !== process.env.INTERNAL_API_SECRET) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  const db = createAdminClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.SUPABASE_SERVICE_ROLE_KEY!);

  const { data: due, error } = await db
    .from("delayed_owner_alimtalks")
    .select("id, reservation_id, kind, payload, status_at_enqueue")
    .lte("due_at", new Date().toISOString())
    .order("due_at", { ascending: true })
    .limit(50);
  if (error) return NextResponse.json({ error: error.message }, { status: 500 });

  let sent = 0;
  let skipped = 0;
  for (const row of due ?? []) {
    // 먼저 지우기 — 지워진 게 없으면 다른 크론이 이미 가져간 것
    const { data: claimed } = await db.from("delayed_owner_alimtalks").delete().eq("id", row.id).select("id");
    if (!claimed?.length) continue;

    const { data: r } = await db.from("reservations").select("*").eq("id", row.reservation_id).maybeSingle();
    if (!r || r.deleted_at || r.status !== row.status_at_enqueue) { skipped += 1; continue; }
    // 링크결제 완료 — 사장님이 알림 종·휴대폰 알림에서 이미 확인했으면 보내지 않는다
    if (row.kind === "payment_completed" && r.pay_unchecked === false) { skipped += 1; continue; }

    try {
      await sendOwnerAlimtalkJob({ kind: row.kind, args: row.payload } as OwnerAlimtalkJob);
      sent += 1;
    } catch (err) {
      console.warn("[delayed-owner-alimtalk] 발송 실패:", row.id, err);
    }
  }

  return NextResponse.json({ ok: true, due: due?.length ?? 0, sent, skipped });
}
