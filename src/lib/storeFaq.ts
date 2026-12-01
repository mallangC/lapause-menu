// 매장 첫 화면 '궁금한 게 있어요' — 사장님이 넣어 둔 매장 설정만으로 Flo.Aide가 바로 답하는 질문
// 매장에 답할 데이터가 없는 질문은 보여주지 않는다 (예: 배송 기능을 안 쓰면 배송비 질문 없음)

import { dateKey, resolveDayHours, type BusinessHours, type DateOverrides } from "@/lib/businessHours";
import { leadHoursFor } from "@/lib/productTypes";

// ⚠️ 숨겨 둔 기능 — false 인 동안 손님 채팅 상담 첫 화면에 '궁금한 게 있어요' 버튼이 보이지 않는다 (미리보기 포함)
//    보이게 하려면 true 로 바꾼다 (사장님 대시보드에는 켜고 끄는 버튼이 없다)
export const STORE_FAQ_ENABLED = false;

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
  deliveryEnabled: boolean;
  deliveryFees: Record<string, number | null>;
  address: string | null;
  locationUrl: string | null;
  parking: string | null;
  /** 매장 전화 (하이픈 넣은 모양) */
  phone: string | null;
  kakaoChannelUrl: string | null;
}

export type FaqKey = "volume" | "colorPrice" | "todayColors" | "todayPickup" | "delivery" | "place" | "contact";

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

/** 영업시간을 정해 뒀는지 (하나도 없으면 오늘 픽업 질문 없음) */
export const hasBusinessHours = (f: StoreFaqData) => Object.keys(f.businessHours ?? {}).length > 0;

const toMin = (hhmm: string) => {
  const [h, m] = hhmm.split(":").map(Number);
  return h * 60 + (m || 0);
};
const fmtMin = (t: number) => `${String(Math.floor(t / 60)).padStart(2, "0")}:${String(t % 60).padStart(2, "0")}`;

/**
 * 오늘 픽업 가능 여부 — 지금 시각(손님 휴대폰) 기준, 결제 화면의 시간 고르기와 같은 규칙
 * (영업시간 · 휴무일 · 유형별 최소 제작 시간, 30분 단위로 올림)
 */
export function todayPickupAnswer(f: StoreFaqData, types: string[], now: Date = new Date()): string {
  const day = resolveDayHours(now, f.businessHours, f.dateOverrides);
  if (!day || day.closed || f.closedDates.includes(dateKey(now))) {
    return "오늘은 쉬는 날이라 예약이 어려워요 😢\n다른 날로 예약해 주세요.";
  }
  const open = toMin(day.open);
  const close = toMin(day.close);
  const nowMin = now.getHours() * 60 + now.getMinutes();
  if (nowMin >= close) return `오늘 영업은 ${day.close}에 끝났어요.\n내일 이후로 예약해 주세요.`;

  const leads = (types.length > 0 ? types : [""]).map((t) => ({ type: t, hours: leadHoursFor(f.minLeadTimes, t) }));
  const minLead = Math.min(...leads.map((l) => l.hours));
  const ready = Math.max(open, Math.ceil((nowMin + minLead * 60) / 30) * 30);
  if (ready > close) {
    return `오늘은 제작 시간이 부족해 예약이 어려워요.\n(제작에 최소 ${minLead}시간이 걸려요)\n내일 이후로 예약해 주세요.`;
  }
  let msg = `네, 오늘 예약 가능해요!\n지금 주문하시면 ${fmtMin(ready)}부터 찾아가실 수 있어요.\n(오늘 영업 ${day.open}~${day.close})`;
  // 유형마다 제작 시간이 다르면 함께 알려준다
  if (types.length > 1 && new Set(leads.map((l) => l.hours)).size > 1) {
    msg += `\n\n상품별 제작 시간\n${leads.map((l) => `· ${l.type} ${l.hours}시간`).join("\n")}`;
  }
  return msg;
}

/** 꽃 색 지정 — 얼마부터 가능한지 */
export function colorPriceAnswer(f: StoreFaqData): string {
  return f.colorMinPrice > 0
    ? `네, ${f.colorMinPrice.toLocaleString("ko-KR")}원부터\n원하는 꽃 색을 지정할 수 있어요.`
    : "네, 금액과 상관없이\n원하는 꽃 색을 지정할 수 있어요.";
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
