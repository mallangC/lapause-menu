import type { SupabaseClient } from "@supabase/supabase-js";

// 사장님 알림 종의 'Flo.Aide 소식' 남기기 — 운영자가 기간 연장 · 할인 코드 적용 · Free 플랜 전환을 했을 때
// 서버 키(service_role) 클라이언트로만 부른다. 실패해도 운영자 처리 자체는 이미 끝났으니 로그만 남긴다.
export type OwnerNoticeKind = "extend" | "promo" | "free";

export async function addOwnerNotice(
  db: SupabaseClient,
  notice: { companyId: string; kind: OwnerNoticeKind; title: string; body?: string | null }
) {
  const { error } = await db.from("owner_notices").insert({
    company_id: notice.companyId,
    kind: notice.kind,
    title: notice.title,
    body: notice.body?.trim() || null,
  });
  if (error) console.error("[ownerNotice] 사장님 소식 남기기 실패:", error.message);
}

/** 사장님에게 보여 줄 날짜 — 2026년 12월 28일 (한국 시간) */
export function noticeDate(d: Date | string) {
  const kst = new Date(new Date(d).getTime() + 9 * 60 * 60 * 1000);
  return `${kst.getUTCFullYear()}년 ${kst.getUTCMonth() + 1}월 ${kst.getUTCDate()}일`;
}
