// 매장 첫 화면 '궁금한 게 있어요' — 사장님이 넣어 둔 매장 설정만으로 Flo.Aide가 바로 답하는 질문
// 매장에 답할 데이터가 없는 질문은 보여주지 않는다 (예: 배송 기능을 안 쓰면 배송비 질문 없음)

import { dateKey, resolveDayHours, type BusinessHours, type DateOverrides } from "@/lib/businessHours";
import { afterHoursSlots, type AfterHours } from "@/lib/afterHours";
import { labeledRanges, spokenTime } from "@/lib/pickupTimes";

// false 로 바꾸면 숨겨진다 — false 인 동안 손님 채팅 상담 첫 화면에 '궁금한 게 있어요' 버튼이 보이지 않는다 (미리보기 포함)
//    보이게 하려면 true 로 바꾼다 (사장님 대시보드에는 켜고 끄는 버튼이 없다)
export const STORE_FAQ_ENABLED = true;

/** 답에 쓰는 매장 설정 (서버에서 한 번 모아 내려준다) */
export interface StoreFaqData {
  /** 오늘 꽃 색상 기능을 쓰는지 — 끈 매장은 색 질문 없음 */
  colorPickEnabled: boolean;
  /** 색 맞춤 최소 금액 (0이면 금액 제한 없음) */
  colorMinPrice: number;
  /** 색 맞춤 가능 일수 — 받는 날이 이 일수 이후면 모든 색 중에서 */
  colorLeadDays: number;
  /** 오늘 정해 둔 꽃 색상 (오늘 정하지 않았으면 빈 목록) */
  todayColors: string[];
  businessHours: BusinessHours;
  closedDates: string[];
  dateOverrides: DateOverrides;
  /** 상품 유형별 최소 제작 시간(시간) */
  minLeadTimes: Record<string, number>;
  /** 영업시간 외 픽업 범위 (꺼져 있으면 start 없음) */
  afterHours: AfterHours;
  deliveryEnabled: boolean;
  deliveryFees: Record<string, number | null>;
  address: string | null;
  locationUrl: string | null;
  parking: string | null;
  /** 매장 전화 (하이픈 넣은 모양) */
  phone: string | null;
  kakaoChannelUrl: string | null;
}

export type FaqKey = "volume" | "colorPrice" | "todayColors" | "pickupTimes" | "delivery" | "place" | "contact";

/** 배송비 구간 — 저장 키와 손님에게 보일 이름 (배송비 계산 구간과 같은 순서) */
const DELIVERY_RANGES: [string, string][] = [
  ["0-1", "1km 이내"],
  ["1-3", "1~3km"],
  ["3-5", "3~5km"],
  ["5-10", "5~10km"],
  ["10-15", "10~15km"],
  ["15-20", "15~20km"],
];

/** 사장님이 정한 배송비 구간 (정하지 않은 구간은 뺀다) */
export function deliveryFeeLines(fees: Record<string, number | null>): { label: string; fee: number }[] {
  return DELIVERY_RANGES.flatMap(([k, label]) => (typeof fees[k] === "number" ? [{ label, fee: fees[k] as number }] : []));
}

/** 배송 기능을 쓰고 배송비를 하나라도 정했는지 */
export const deliveryAvailable = (f: StoreFaqData) => f.deliveryEnabled && deliveryFeeLines(f.deliveryFees).length > 0;

/** 영업시간을 정해 뒀는지 (하나도 없으면 예약 가능한 시간 질문 없음) */
export const hasBusinessHours = (f: StoreFaqData) => Object.keys(f.businessHours ?? {}).length > 0;

const WEEK = ["일", "월", "화", "수", "목", "금", "토"];

/**
 * 예약 가능한 시간 — 짧게: 기본 픽업 시간(영업시간) + 영업시간 외 픽업 시간, 다른 날짜는 주문할 때 확인
 * 요일마다 영업시간이 다르면 오늘(쉬는 날이면 다음 영업일) 기준으로 말한다
 */
export function pickupTimesAnswer(f: StoreFaqData, now: Date = new Date()): string {
  // 오늘부터 7일 안에서 처음 문을 여는 날
  let day: { open: string; close: string } | null = null;
  let offset = 0;
  for (; offset < 7; offset++) {
    const d = new Date(now.getFullYear(), now.getMonth(), now.getDate() + offset);
    const h = resolveDayHours(d, f.businessHours, f.dateOverrides);
    if (h && !h.closed && h.open && h.close && !f.closedDates.includes(dateKey(d))) { day = h; break; }
  }
  const tail = "다른 날짜는 주문할 때 날짜를 고르면 확인하실 수 있어요.";
  if (!day) return `가까운 날은 예약이 어려워요.\n${tail}`;
  // 요일마다 시간이 같으면 '오늘은' 없이
  const open = Object.values(f.businessHours).filter((h) => h && !h.closed);
  const same = open.every((h) => h.open === open[0]?.open && h.close === open[0]?.close);
  const target = new Date(now.getFullYear(), now.getMonth(), now.getDate() + offset);
  const when = offset === 0 ? (same ? "" : "오늘은 ") : offset === 1 ? "오늘은 쉬는 날이고, 내일은 " : `오늘은 쉬는 날이고, ${target.getMonth() + 1}월 ${target.getDate()}일 ${WEEK[target.getDay()]}요일은 `;
  const lines = [`${when}${spokenTime(day.open)}부터 ${spokenTime(day.close)}까지 픽업 예약이 가능해요.`];
  const extra = f.afterHours.start ? afterHoursSlots(day, f.afterHours, null) : [];
  if (extra.length > 0) {
    const ranges = labeledRanges([], extra, "").map((r) => r.replace(/\(\)$/, "").replace(/^(.+) ~ (.+)$/, "$1부터 $2까지"));
    lines.push(`영업시간 외 픽업은 ${ranges.join(", ")} 가능해요.`);
  }
  lines.push(tail);
  return lines.join("\n");
}

/**
 * 꽃 색 지정 문장 — 주문 화면 colorPickMode와 같은 규칙 (문의 AI 매장 정보와 첫 화면 버튼이 같이 쓴다)
 * · near: 받는 날이 N일보다 가까울 때 (오늘 꽃 색 안에서만 · 안 알려줬으면 색 선택 없음)
 * · far: N일 이상 남았을 때 (원하는 색감으로)
 * · general: 날짜를 말하지 않았을 때 (둘 다 한 번에)
 */
export function colorRuleText(o: { leadDays: number; minPrice: number; todayColors: string[] }): { near: string | null; far: string; general: string } {
  const price = o.minPrice > 0 ? `${o.minPrice.toLocaleString("ko-KR")}원 이상 ` : "";
  const far = `${price}주문하시면 원하시는 색감으로 준비해 드려요.`;
  if (o.leadDays <= 0) return { near: null, far, general: far };
  const near = o.todayColors.length > 0
    ? `오늘 매장에 있는 꽃 색은 ${o.todayColors.join(", ")}이에요. ${price}주문하시면 이 색 중에서 고르실 수 있어요.`
    : COLOR_NOT_PICKABLE;
  const general = `받으실 날 ${o.leadDays}일 전까지 ${price}주문하시면 원하시는 색감으로 준비해 드려요. ${o.todayColors.length > 0 ? "그보다 가까운 날은 그날 매장에 있는 꽃 색 안에서 고르실 수 있어요." : "그보다 가까운 날은 매장에 준비된 꽃으로 예쁘게 만들어 드려요."}`;
  return { near, far, general };
}
export const COLOR_NOT_PICKABLE = "색은 고르실 수 없고, 매장에 준비된 꽃으로 예쁘게 만들어 드려요.";

/** 꽃 색 지정 버튼 답 — 문의 AI가 날짜 없이 물었을 때 하는 답과 같다 */
export function colorPriceAnswer(f: StoreFaqData): string {
  return colorRuleText({ leadDays: f.colorLeadDays, minPrice: f.colorMinPrice, todayColors: f.todayColors }).general + "\n색은 주문 마지막 화면에서 고르시면 돼요.";
}

/** 배송비 안내 */
export function deliveryAnswer(f: StoreFaqData): string {
  const lines = deliveryFeeLines(f.deliveryFees).map((l) => `· ${l.label} ${l.fee.toLocaleString("ko-KR")}원`);
  return `네, 배송 가능해요!\n거리별 배송비예요.\n\n${lines.join("\n")}\n\n배송은 내일 이후 날짜로 예약할 수 있어요.\n정확한 배송비는 주문할 때 주소를 넣으면 계산돼요.`;
}

/** 매장 위치 · 주차 질문 (가진 정보에 맞춰 묻는 말도 달라진다) */
export function placeQuestion(f: StoreFaqData): string | null {
  const where = !!(f.address || f.locationUrl);
  if (where && f.parking) return "매장 어디예요? 주차 돼요?";
  if (where) return "매장 어디예요?";
  if (f.parking) return "주차 돼요?";
  return null;
}

export function placeAnswer(f: StoreFaqData): string {
  const lines: string[] = [];
  if (f.address) lines.push(`${f.address}에 있어요.`);
  else if (f.locationUrl) lines.push("매장 위치는 아래에서 확인해 주세요.");
  if (f.parking) lines.push(`주차 : ${f.parking}`);
  return lines.join("\n");
}

/** 전화 걸기 주소 (숫자만) */
export const telHref = (phone: string) => `tel:${phone.replace(/[^\d+]/g, "")}`;
