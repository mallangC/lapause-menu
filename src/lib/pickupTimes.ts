// 매장 픽업 가능 시간 — 주문 화면과 같은 규칙으로 계산해 말로 옮긴다
// 문의 AI에게 주는 매장 정보(storeFacts)와 첫 화면 '예약 가능한 시간' 버튼(storeFaq)이 같이 쓴다 (서버·브라우저 공용)
import { dateKey, resolveDayHours, type BusinessHours, type DateOverrides } from "@/lib/businessHours";
import { leadHoursFor } from "@/lib/productTypes";
import { afterHoursSlots, readAfterHours, readUnattended, unattendedSlots } from "@/lib/afterHours";
import { openLeadHoursFor, openLeadStart } from "@/lib/openLead";

/** "21:00" → "오후 9시", "09:30" → "오전 9시 30분" — AI가 표기를 그대로 옮겨 말하므로 말하는 식으로 준다 */
export function spokenTime(t: string): string {
  const [h, m] = t.split(":").map(Number);
  if (Number.isNaN(h)) return t;
  const ampm = h < 12 ? "오전" : "오후";
  const h12 = h % 12 === 0 ? 12 : h % 12;
  return `${h === 0 ? "밤" : h === 12 ? "낮" : ampm} ${h12}시${m ? ` ${m}분` : ""}`;
}

export const toMin = (hhmm: string) => {
  const [h, m] = hhmm.split(":").map(Number);
  return h * 60 + m;
};
export const fromMin = (t: number) => `${String(Math.floor(t / 60)).padStart(2, "0")}:${String(t % 60).padStart(2, "0")}`;


/**
 * 주문 화면과 같은 규칙으로 그날 받을 수 있는 시간 (매장 픽업, 30분 단위)
 * 영업시간 안(지금 + 준비 시간 · 영업 외 주문은 오픈 + N시간) + 영업시간 외 수령(준비는 마감 전까지) / 바로 구매 상품은 무인 픽업
 */
export function pickupSlots(opts: {
  now: Date; date: Date; type: string | null; // null = 바로 구매 상품
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  s: Record<string, any>;
}): { inHours: string[]; extra: string[] } {
  const { now, date, type, s } = opts;
  const hours = (s.business_hours ?? {}) as BusinessHours;
  const overrides = (s.date_overrides ?? {}) as DateOverrides;
  const closedDates = (s.closed_dates ?? []) as string[];
  const leadMap = (s.min_lead_times ?? {}) as Record<string, number>;
  const empty = { inHours: [], extra: [] };
  if (hours[String(date.getDay())]?.closed || closedDates.includes(dateKey(date))) return empty;
  const day = resolveDayHours(date, hours, overrides);
  if (!day || day.closed) return empty;
  const isToday = dateKey(date) === dateKey(now);
  const leadHours = type === null ? 0 : leadHoursFor(leadMap, type);
  const minTime = isToday ? new Date(now.getTime() + leadHours * 3600_000) : null;
  if (minTime && dateKey(minTime) !== dateKey(now)) return empty;
  const openStart = type === null ? null : openLeadStart(now, date, openLeadHoursFor(leadMap, type), hours, overrides, closedDates);
  const nowLead = minTime ? minTime.getHours() * 60 + minTime.getMinutes() : null;
  const leadStart = nowLead === null && openStart === null ? null : Math.ceil(Math.max(nowLead ?? 0, openStart ?? 0) / 30) * 30;
  const inHours: string[] = [];
  for (let t = Math.max(leadStart ?? 0, toMin(day.open)); t <= toMin(day.close); t += 30) inHours.push(fromMin(t));
  const extra = type === null
    ? unattendedSlots(day, readUnattended(s), leadStart)
    : afterHoursSlots(day, readAfterHours(s), leadStart, { selectedDate: date, leadHours, businessHours: hours, dateOverrides: overrides, now });
  return { inHours, extra };
}

/**
 * 시간 순으로 이어진 구간 — 영업시간 안/밖을 나눠 밖에는 표시를 붙인다
 * 예) "오전 7시 ~ 오전 9시(영업시간 외 픽업), 오전 9시 30분 ~ 오후 9시, 오후 9시 30분 ~ 오후 10시(영업시간 외 픽업)"
 */
export function labeledRanges(inHours: string[], extra: string[], tag: string): string[] {
  const list = [...inHours.map((t) => ({ t: toMin(t), x: false })), ...extra.map((t) => ({ t: toMin(t), x: true }))].sort((a, b) => a.t - b.t);
  const out: string[] = [];
  for (let i = 0; i < list.length; ) {
    let j = i;
    while (j + 1 < list.length && list[j + 1].x === list[i].x && list[j + 1].t - list[j].t === 30) j++;
    const range = i === j ? spokenTime(fromMin(list[i].t)) : `${spokenTime(fromMin(list[i].t))} ~ ${spokenTime(fromMin(list[j].t))}`;
    out.push(list[i].x ? `${range}(${tag})` : range);
    i = j + 1;
  }
  return out;
}
