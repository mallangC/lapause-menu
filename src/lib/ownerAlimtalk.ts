import type { SupabaseClient } from "@supabase/supabase-js";
import { sendPaymentCompletedOwner, sendReservationConfirmedOwner } from "@/lib/solapi";

// 사장님 알림톡 받기 설정 (매장 설정 > 사장님 알림톡) — 서버 키로 읽는다
// new_order: 예약 접수(손님 주문·결제, 링크결제 완료) / unconfirmed: 놓친 미확인 예약
// 칸이 없거나 못 읽으면 받는 것으로 본다 (알림이 빠지는 쪽보다 가는 쪽이 안전)
export async function ownerWantsAlimtalk(
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  db: SupabaseClient<any, any, any>,
  companyId: string,
  kind: "new_order" | "unconfirmed",
): Promise<boolean> {
  const column = kind === "new_order" ? "owner_alimtalk_new_order" : "owner_alimtalk_unconfirmed";
  try {
    const { data, error } = await db.from("company_settings").select(column).eq("company_id", companyId).maybeSingle();
    if (error || !data) return true;
    return (data as Record<string, unknown>)[column] !== false;
  } catch {
    return true;
  }
}

// ── 사장님 알림톡 보내기 (휴대폰 알림이 전달됐으면 10분 미루기) ──

/** 휴대폰 알림이 간 사장님에게 알림톡을 미루는 시간 */
export const OWNER_ALIMTALK_DELAY_MS = 10 * 60 * 1000;

export type OwnerAlimtalkJob =
  | { kind: "reservation_received"; args: Parameters<typeof sendReservationConfirmedOwner>[0] }
  | { kind: "payment_completed"; args: Parameters<typeof sendPaymentCompletedOwner>[0] };

/** 알림톡 바로 보내기 (미뤄 둔 것을 보낼 때도) */
export async function sendOwnerAlimtalkJob(job: OwnerAlimtalkJob) {
  if (job.kind === "reservation_received") return sendReservationConfirmedOwner(job.args);
  return sendPaymentCompletedOwner(job.args);
}

const todayKst = () => new Date(Date.now() + 9 * 60 * 60 * 1000).toISOString().slice(0, 10);

/**
 * 사장님 알림톡 — 휴대폰 알림이 한 대라도 전달됐고 당일 예약이 아니면 10분 뒤로 미룬다
 * (그 사이 사장님이 예약을 확인하면 크론이 보내지 않는다 — /api/cron/delayed-owner-alimtalk)
 * 휴대폰 알림이 안 갔거나 당일 예약이면 바로 보낸다. 미루기 저장이 실패해도 바로 보낸다.
 */
export async function deliverOwnerAlimtalk(
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  db: SupabaseClient<any, any, any>,
  opts: {
    companyId: string;
    reservationId: string | null;
    /** 수령 희망일 YYYY-MM-DD — 오늘(한국 날짜)이면 미루지 않는다 */
    desiredDate: string | null | undefined;
    /** 지금 예약 상태 — 보낼 때 이 상태 그대로일 때만 보낸다 */
    status: string | null | undefined;
    /** 휴대폰 알림이 전달된 기기 수 */
    pushed: number;
    job: OwnerAlimtalkJob;
  },
) {
  const { companyId, reservationId, desiredDate, status, pushed, job } = opts;
  if (pushed > 0 && reservationId && desiredDate !== todayKst()) {
    const { error } = await db.from("delayed_owner_alimtalks").insert({
      reservation_id: reservationId,
      company_id: companyId,
      kind: job.kind,
      payload: job.args,
      status_at_enqueue: status ?? null,
      due_at: new Date(Date.now() + OWNER_ALIMTALK_DELAY_MS).toISOString(),
    });
    if (!error) return;
    console.warn("[ownerAlimtalk] 미루기 저장 실패 — 바로 보냄:", error.message);
  }
  await sendOwnerAlimtalkJob(job);
}
