export interface ReservationItem {
  type: string;
  name: string;
  price: number;
  message_card: string;
  message_card_content: string | null;
  shopping_bag: string;
  preservative?: string;
  memo: string | null;
  /** 손님이 고른 상품 옵션 (예: "포장지: 고급 포장(+5,000원) / 추가: 꽃 추가(+10,000원)") — price 에 이미 더해져 있다 */
  product_options?: string | null;
  status?: string;
  product_id?: string | null;
  /** 같은 상품을 여러 개 주문했을 때 개수 (장바구니·수량 2개 이상 바로 예약) — 없으면 1 */
  quantity?: number;
}

export interface Reservation {
  id: string;
  created_at: string;
  status: "미확인" | "준비중" | "제작완료" | "픽업/배송완료" | "취소";
  orderer_name: string;
  orderer_phone: string;
  items: ReservationItem[];
  quantity: number;
  paid: boolean;
  final_price: number;
  purpose: string;
  recipient_gender: string;
  recipient_age: string;
  relationship: string;
  mood: string;
  budget: string;
  channel: string | null;
  /** 네이버 예약 메일로 들어온 예약의 네이버 예약번호 (이 예약은 연락처가 없을 수 있다) */
  naver_booking_id?: string | null;
  /** 네이버 메일로 자동으로 들어온 새 예약·취소 — 사장님이 열어 볼 때까지 true */
  naver_unchecked?: boolean;
  /** 링크결제 완료 — 사장님이 확인하기 전 (확인하면 10분 미뤄 둔 사장님 알림톡이 가지 않는다) */
  pay_unchecked?: boolean;
  /** 네이버 변경 메일로 바뀐 날짜·시간 (예: 12/6 14:00 → 12/7 15:00) — 확인 전이면 알림 종에 '변경됨' */
  naver_change_note?: string | null;
  delivery_type: string;
  delivery_fee: number | null;
  admin_memo: string | null;
  cancel_reason: string | null;
  /** 확정할 때 손님께 보낸 안내 사항 (확정 알림톡 #{안내사항}) */
  confirm_notice?: string | null;
  desired_date: string;
  desired_time: string;
  requests: string | null;
  /** 오늘 있는 색으로 준비하는 주문 — 손님이 고른 꽃 색상 ('사장님께 맡길게요' 포함) */
  prepared_color?: string | null;
  /** 영업시간 밖 수령 주문 (주문할 때 기준) */
  after_hours_pickup?: boolean | null;
  /** 무인 픽업 (바로 구매 상품만, 영업시간 밖 무인 픽업 시간) */
  unattended_pickup?: boolean | null;
  /** 결제 방법 — 'transfer'(무통장 입금)만 저장, 비어 있으면 카드 결제 */
  payment_method?: string | null;
  /** 무통장 입금 현금영수증 — '소득공제' | '지출증빙' | '신청 안 함' */
  cash_receipt_type?: string | null;
  /** 현금영수증 번호 (휴대폰 / 사업자등록번호, 숫자만) */
  cash_receipt_number?: string | null;
  /** 현금영수증 발행 완료로 표시한 시각 (사장님이 홈택스에서 발행한 뒤 예약 상세에서 표시, 비어 있으면 아직) */
  cash_receipt_issued_at?: string | null;
  recipient_name: string | null;
  recipient_phone: string | null;
  address: string | null;
  address_detail: string | null;
  customer_profile_id: string | null;
  reference_images: string[] | null;
  /** 주문 경로: cart / product_detail / consult / manual / pay_link */
  order_path?: string | null;
  /** 유입 출처: instagram / naver / kakao / qr / direct ... (예전 주문은 null) */
  traffic_source?: string | null;
  /** 주문 전 7일 안에 한 문의 — ai: AI 답을 보고 주문 / owner: 사장님에게 문의한 뒤 주문 */
  inquiry_via?: "ai" | "owner" | null;
  payment_token: string | null;
  payment_link_expires_at: string | null;
  payment_id: string | null;
  settlement_id: string | null;
}

export type SortKey = "desired_date";

/** 손님이 Flo.Aide 로 주문한 예약이 아직 미확인이면 삭제하지 못한다 — 확정하거나 취소(환불)로 정리해야 한다 */
export const canDeleteReservation = (r: { channel: string | null; status: string }) => !(r.channel === "Flo.Aide" && r.status === "미확인");
export const DELETE_BLOCKED_MESSAGE = "손님이 주문한 예약은 미확인 상태에서 삭제할 수 없어요. 먼저 확정하거나 취소해 주세요.";
