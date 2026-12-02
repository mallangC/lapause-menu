// 예약 확정 때 손님께 전하는 '안내 사항' (예: 요청하신 파란색은 어려워 하늘색 계열로 준비할게요)
// 확정 알림톡의 📌 예약 확인 정보 바로 아래 #{안내사항} 칸으로 간다 — 비우면 그 줄이 통째로 빠진다
//
// 새 템플릿(#{안내사항} 포함, KA01TP2611300637082474I0L26NEiqw) 검수 완료 — 2026-12-02 적용
//    true: 확정 창에 입력칸이 보이고, 새 템플릿(src/lib/solapi.ts RESERVATION_RECEIVED_WITH_NOTICE)으로 보낸다
//    false 로 되돌리면: 입력칸이 숨고, 기존 확정 알림톡 템플릿으로 보낸다
export const CONFIRM_NOTICE_ENABLED = true;

/** 안내 사항 최대 글자 수 */
export const CONFIRM_NOTICE_MAX = 100;

/** 저장·발송 전에 다듬기 — 앞뒤 공백 제거, 100자까지 (비면 null) */
export function cleanConfirmNotice(v: unknown): string | null {
  if (typeof v !== "string") return null;
  const t = v.trim().slice(0, CONFIRM_NOTICE_MAX);
  return t || null;
}
