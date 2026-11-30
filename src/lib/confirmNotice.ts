// 예약 확정 때 손님께 전하는 '안내 사항' (예: 요청하신 파란색은 어려워 하늘색 계열로 준비할게요)
// 확정 알림톡의 📌 예약 확인 정보 바로 아래 #{안내사항} 칸으로 간다 — 비우면 그 줄이 통째로 빠진다
//
// ⚠️ 새 템플릿(#{안내사항} 포함) 검수가 끝나면 true 로 바꾼다
//    false 인 동안: 확정 창에 입력칸이 보이지 않고, 기존 확정 알림톡 템플릿으로 보낸다 (지금과 똑같음)
//    true 로 바꾸면: 입력칸이 보이고, 새 템플릿(src/lib/solapi.ts RESERVATION_RECEIVED_WITH_NOTICE)으로 보낸다
//    바꾸기 전에 supabase/migrations/20261130b_confirm_notice.sql 실행
export const CONFIRM_NOTICE_ENABLED = false;

/** 안내 사항 최대 글자 수 */
export const CONFIRM_NOTICE_MAX = 100;

/** 저장·발송 전에 다듬기 — 앞뒤 공백 제거, 100자까지 (비면 null) */
export function cleanConfirmNotice(v: unknown): string | null {
  if (typeof v !== "string") return null;
  const t = v.trim().slice(0, CONFIRM_NOTICE_MAX);
  return t || null;
}
