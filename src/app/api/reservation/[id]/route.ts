import { blockIfInactive, companyIsActive } from "@/lib/requireActiveCompany";
import { getAuthUser } from "@/lib/supabase/authUser";
import { SUBSCRIPTION_INACTIVE_CODE, SUBSCRIPTION_INACTIVE_MESSAGE } from "@/lib/subscriptionAccess";
import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { logReservationChange } from "@/lib/reservationLog";

// 클라이언트에서 직접 건드리면 안 되는 정산/결제 관련 필드 — 여기 포함된 키는 요청 본문에 와도 무시한다.
// payment_id/settlement_id/paid_at/order_type/deleted_at/status는 각각 결제 승인 콜백, 정산 배치, 상태변경 API에서만 세팅됨.
const PROTECTED_FIELDS = new Set([
  "payment_id", "settlement_id", "paid_at", "order_type", "deleted_at", "status", "company_id", "id",
]);

export async function PATCH(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id } = await params;
  const supabase = await createClient();

  // 저장이 느리지 않게 — 서로 기다릴 필요 없는 확인은 동시에 (확인 항목은 그대로, 순서만)
  // ① 로그인 확인 · 요청 본문 · 예약(어느 매장인지)을 함께
  const [user, body, { data: reservation }] = await Promise.all([
    getAuthUser(supabase),
    request.json(),
    supabase.from("reservations").select("company_id, paid, final_price").eq("id", id).single(),
  ]);
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  if (!reservation) return NextResponse.json({ error: "Not found" }, { status: 404 });

  // ② 운영자인지 · 내 매장인지 · 구독 중인지를 함께
  const [{ data: profile }, { data: company }, active] = await Promise.all([
    supabase.from("profiles").select("role").eq("user_id", user.id).single(),
    supabase.from("companies").select("id").eq("id", reservation.company_id).eq("owner_id", user.id).maybeSingle(),
    companyIsActive(reservation.company_id),
  ]);
  if (profile?.role !== "operator") {
    if (!company) return NextResponse.json({ error: "Forbidden" }, { status: 403 });
    // 구독이 끝난 매장(보기 전용)은 사장님이 고칠 수 없다
    if (!active) return NextResponse.json({ error: SUBSCRIPTION_INACTIVE_MESSAGE, code: SUBSCRIPTION_INACTIVE_CODE }, { status: 403 });
  }

  const update: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(body)) {
    if (PROTECTED_FIELDS.has(key)) continue;
    update[key] = value;
  }

  if (Object.keys(update).length === 0) {
    return NextResponse.json({ error: "수정할 내용이 없습니다." }, { status: 400 });
  }

  const { error } = await supabase.from("reservations").update(update).eq("id", id);
  if (error) return NextResponse.json({ error: error.message }, { status: 500 });

  // 결제/금액 관련 필드 변경만 로그로 남긴다 (메모, 상품 내역 등 일반 수정은 제외)
  // reservation_logs는 RLS로 잠겨 있어 사용자 권한으로는 insert가 막히므로 서비스 롤 헬퍼로 기록한다
  const changes: { field: string; oldValue: string; newValue: string }[] = [];
  if ("paid" in update && update.paid !== reservation.paid) {
    changes.push({ field: "paid", oldValue: String(reservation.paid), newValue: String(update.paid) });
  }
  if ("final_price" in update && update.final_price !== reservation.final_price) {
    changes.push({ field: "final_price", oldValue: String(reservation.final_price), newValue: String(update.final_price) });
  }
  if (changes.length > 0) {
    await logReservationChange(
      changes.map((c) => ({
        reservationId: id,
        companyId: reservation.company_id,
        actorUserId: user.id,
        action: "field_update" as const,
        ...c,
      }))
    );
  }

  return NextResponse.json({ ok: true });
}

export async function DELETE(
  _request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id } = await params;
  const supabase = await createClient();

  // 인증 확인
  const user = await getAuthUser(supabase);
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  // payment_id + company_id 조회
  const { data: reservation } = await supabase
    .from("reservations")
    .select("payment_id, final_price, status, company_id, channel")
    .eq("id", id)
    .single();

  if (!reservation) return NextResponse.json({ error: "Not found" }, { status: 404 });

  // 소유권 확인 (operator 또는 해당 회사 오너만 허용)
  const { data: profile } = await supabase.from("profiles").select("role").eq("user_id", user.id).single();
  if (profile?.role !== "operator") {
    const { data: company } = await supabase
      .from("companies").select("id").eq("id", reservation.company_id).eq("owner_id", user.id).single();
    if (!company) return NextResponse.json({ error: "Forbidden" }, { status: 403 });
    const blocked = await blockIfInactive(reservation.company_id); if (blocked) return blocked; // 구독이 끝난 매장은 보기만
  }

  // 손님이 Flo.Aide 로 주문한 예약은 미확인 상태로 지우지 못한다 — 확정하거나 취소(카드는 환불)로 정리 (손님 주문이 말없이 사라지지 않게)
  if (profile?.role !== "operator" && reservation.channel === "Flo.Aide" && reservation.status === "미확인") {
    return NextResponse.json({ error: "손님이 주문한 예약은 미확인 상태에서 삭제할 수 없어요. 먼저 확정하거나 취소해 주세요." }, { status: 400 });
  }

  // 카드 결제된 예약은 삭제로 끝내지 않는다 — 먼저 '취소'로 바꾸면 상태 변경 API가 토스 환불까지 처리한다.
  // (예전에는 여기서 더 이상 쓰지 않는 포트원 API로 환불을 요청해 실제로는 환불되지 않았음)
  if (reservation.payment_id && reservation.status !== "취소") {
    return NextResponse.json(
      { error: "카드 결제된 예약은 바로 삭제할 수 없습니다. 먼저 상태를 '취소'로 변경하면 자동으로 환불되며, 그 후 삭제할 수 있습니다." },
      { status: 400 }
    );
  }

  // 소프트 딜리트: 판매 수량 집계·정산 로그 무결성을 위해 실제 삭제 대신 deleted_at만 기록
  const { error } = await supabase.from("reservations").update({ deleted_at: new Date().toISOString() }).eq("id", id);
  if (error) return NextResponse.json({ error: error.message }, { status: 500 });

  await logReservationChange({
    reservationId: id,
    companyId: reservation.company_id,
    actorUserId: user.id,
    action: "delete",
    field: "deleted_at",
    oldValue: null,
    newValue: new Date().toISOString(),
    reason: reservation.payment_id ? `결제 상태: ${reservation.status}, 금액: ${reservation.final_price}` : null,
  });

  return NextResponse.json({ ok: true });
}
