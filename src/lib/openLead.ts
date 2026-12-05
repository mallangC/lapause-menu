// 영업시간 밖 주문 — 오픈 후 준비 시간
// 퇴근 후(마감 후·오픈 전·쉬는 날)에 들어온 주문은 다음 영업일 오픈 시각부터 바로 받으면 사장님이 오픈 전에 나와야 한다.
// 그래서 그 다음 영업일 하루만 '오픈 + N시간'부터 받는다 (유형별, 예: 꽃다발 1시간 → 10시 오픈이면 11시부터).
//   · 영업 중에 들어온 주문은 지금처럼 당일 예약 시간(지금 + 준비 시간)만 본다
//   · 그다음 날부터는 전날 준비하면 되니 오픈 시각부터 받는다
//   · 바로 구매 상품(무인 픽업)은 준비가 없어 빠진다 — 주문 제작 상품 유형만 넘긴다
// 저장은 당일 예약 시간과 같은 company_settings.min_lead_times 에 '오픈후:유형' 키로 (비우면 기본, 기본도 없으면 0 = 밀지 않음)

import { DEFAULT_TYPE_KEY } from "@/lib/productTypes";
import { dateKey, resolveDayHours, type BusinessHours, type DateOverrides } from "@/lib/businessHours";

const PREFIX = "오픈후:";

/** min_lead_times 안에서 이 유형의 '오픈 후 준비 시간' 키 */
export const openLeadKey = (type: string) => `${PREFIX}${type}`;

/** 이 유형의 오픈 후 준비 시간(시간) — 유형 값 → 기본 → 0 */
export function openLeadHoursFor(map: Record<string, number> | null | undefined, type: string | null | undefined): number {
  const m = map ?? {};
  const own = type ? m[openLeadKey(type)] : undefined;
  if (typeof own === "number") return own;
  const def = m[openLeadKey(DEFAULT_TYPE_KEY)];
  return typeof def === "number" ? def : 0;
}

const toMin = (hhmm: string) => {
  const [h, m] = hhmm.split(":").map(Number);
  return h * 60 + m;
};

/**
 * 영업시간 밖에 들어온 주문이면, 고른 날짜가 다음 영업일일 때 받을 수 있는 가장 이른 시각(분, 오픈 + N시간)
 * 영업 중이거나 다른 날짜거나 N이 0이면 null (지금 규칙 그대로)
 */
export function openLeadStart(
  now: Date,
  selectedDate: Date,
  hours: number,
  businessHours: BusinessHours,
  dateOverrides: DateOverrides = {},
  closedDates: string[] = []
): number | null {
  if (!(hours > 0)) return null;
  const openDay = (d: Date) => {
    const h = resolveDayHours(d, businessHours, dateOverrides);
    return h && !h.closed && !closedDates.includes(dateKey(d)) ? h : null;
  };
  const nowMin = now.getHours() * 60 + now.getMinutes();
  const today = openDay(now);
  // 영업 중 — 해당 없음
  if (today && nowMin >= toMin(today.open) && nowMin < toMin(today.close)) return null;
  // 다음 영업일 — 오늘 오픈 전이면 오늘, 아니면 내일부터 (쉬는 날은 건너뛴다)
  const next = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  if (!(today && nowMin < toMin(today.open))) next.setDate(next.getDate() + 1);
  for (let i = 0; i < 60 && !openDay(next); i++) next.setDate(next.getDate() + 1);
  const day = openDay(next);
  if (!day || dateKey(next) !== dateKey(selectedDate)) return null;
  return toMin(day.open) + hours * 60;
}
