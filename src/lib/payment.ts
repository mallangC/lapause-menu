// 결제 방법 — 카드·간편결제(토스 결제창) / 무통장 입금(주문 후 매장 계좌로 입금, 사장님이 입금 확인 후 확정)
// 무통장 입금는 현금영수증 신청을 함께 받는다 (발행은 사장님이 홈택스 등에서 직접).
// 링크 결제(사장님이 만든 결제 링크)는 카드만 — 여기 선택은 손님이 직접 하는 일반 주문에만 쓴다.

export type PaymentMethod = "card" | "transfer";

export const PAYMENT_METHOD_LABEL: Record<PaymentMethod, string> = {
  card: "카드·간편결제",
  transfer: "무통장 입금",
};

// 순서 = 화면 버튼 순서 — 기본은 맨 앞의 '신청 안 함' (필요한 손님만 골라 번호를 넣는다)
export const CASH_RECEIPT_TYPES = ["신청 안 함", "소득공제", "지출증빙"] as const;
export type CashReceiptType = (typeof CASH_RECEIPT_TYPES)[number];

export interface CashReceipt {
  type: CashReceiptType;
  /** 소득공제: 휴대폰 번호(10~11자리) / 지출증빙: 사업자등록번호(10자리) — 숫자만 */
  number: string;
}

export const CASH_RECEIPT_HINT: Record<CashReceiptType, string> = {
  소득공제: "개인 · 휴대폰 번호",
  지출증빙: "사업자 · 사업자등록번호",
  "신청 안 함": "",
};

/** 사업자등록번호 입력 중 보기 좋게 — 123-45-67890 */
export const formatBizNumber = (v: string) => {
  const d = v.replace(/\D/g, "").slice(0, 10);
  return d.length > 5 ? `${d.slice(0, 3)}-${d.slice(3, 5)}-${d.slice(5)}` : d.length > 3 ? `${d.slice(0, 3)}-${d.slice(3)}` : d;
};

/** 현금영수증 입력이 올바른지 — 틀리면 안내 문구 */
export function cashReceiptError(r: CashReceipt): string | null {
  const digits = r.number.replace(/\D/g, "");
  if (r.type === "소득공제" && (digits.length < 10 || digits.length > 11)) return "휴대폰 번호 10~11자리를 입력해주세요.";
  if (r.type === "지출증빙" && digits.length !== 10) return "사업자등록번호 10자리를 입력해주세요.";
  return null;
}

/** 서버 확인 — 주문에 저장할 결제 방법·현금영수증 (잘못된 값이면 null) */
export function parsePaymentChoice(body: { paymentMethod?: unknown; cashReceipt?: unknown }):
  | { method: PaymentMethod; receiptType: CashReceiptType | null; receiptNumber: string | null }
  | null {
  const method = body.paymentMethod === "transfer" ? "transfer" : body.paymentMethod == null || body.paymentMethod === "card" ? "card" : null;
  if (!method) return null;
  if (method === "card") return { method, receiptType: null, receiptNumber: null };
  const r = body.cashReceipt as Partial<CashReceipt> | undefined;
  const type = (CASH_RECEIPT_TYPES as readonly string[]).includes(r?.type ?? "") ? (r!.type as CashReceiptType) : "신청 안 함";
  const number = typeof r?.number === "string" ? r.number.replace(/\D/g, "") : "";
  if (type !== "신청 안 함" && cashReceiptError({ type, number })) return null;
  return { method, receiptType: type, receiptNumber: type === "신청 안 함" ? null : number };
}

// ── 현금영수증 발행 챙기기 (사장님 화면) ──
// 발행은 사장님이 홈택스(손택스)에서 직접 하고, 다 했으면 예약 상세에서 '발행 완료'로 표시한다.
// 발행할 것 = 무통장 입금 · 입금 확인(결제완료) · 현금영수증 신청(소득공제/지출증빙) · 아직 발행 완료 표시 안 함 · 취소 아님
export const HOMETAX_URL = "https://www.hometax.go.kr";

export function needsCashReceipt(r: {
  payment_method?: string | null;
  paid?: boolean | null;
  status?: string | null;
  cash_receipt_type?: string | null;
  cash_receipt_issued_at?: string | null;
}): boolean {
  return (
    r.payment_method === "transfer" &&
    !!r.paid &&
    r.status !== "취소" &&
    (r.cash_receipt_type === "소득공제" || r.cash_receipt_type === "지출증빙") &&
    !r.cash_receipt_issued_at
  );
}

/** 대시보드·예약 목록에서 '현금영수증 발행할 것'을 고르는 필터 이름 (예약 상태 필터 자리를 같이 쓴다) */
export const CASH_RECEIPT_FILTER = "현금영수증";
