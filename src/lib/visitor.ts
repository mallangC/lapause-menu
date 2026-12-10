// 방문자 식별값 — 손님 브라우저마다 무작위 값 하나 (이름·번호와 상관없음)
// 문의와 주문에 같이 기록해 'AI 문의 후 주문' · '사장님 문의 후 주문'을 이어 본다
// localStorage — 창을 닫아도 남아서 오늘 묻고 며칠 뒤 주문해도 이어진다 (기록을 지우거나 다른 기기면 끊긴다)

const KEY = "flo_visitor_id";
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** 브라우저에서 — 없으면 만든다 (저장이 막힌 브라우저면 null) */
export function getVisitorId(): string | null {
  try {
    const saved = localStorage.getItem(KEY);
    if (saved && UUID.test(saved)) return saved;
    const id = crypto.randomUUID();
    localStorage.setItem(KEY, id);
    return id;
  } catch {
    return null;
  }
}

/** 서버에서 — 받은 값이 형식에 맞을 때만 */
export const cleanVisitorId = (v: unknown): string | null => (typeof v === "string" && UUID.test(v) ? v.toLowerCase() : null);
