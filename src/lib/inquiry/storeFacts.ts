import { dateKey, resolveDayHours, type BusinessHours, type DateOverrides } from "@/lib/businessHours";
import { leadHoursFor } from "@/lib/productTypes";
import { labeledRanges, pickupSlots, spokenTime } from "@/lib/pickupTimes";
import { COLOR_NOT_PICKABLE, colorRuleText, deliveryFeeLines } from "@/lib/storeFaq";
import { formatPhone } from "@/lib/format";
import { DEFAULT_COLOR_LEAD_DAYS, isTodayColorsEnabled, todayColorsFor } from "@/lib/todayColors";
import { afterHoursSlots, readAfterHours } from "@/lib/afterHours";

// 문의 AI 답변용 — '현재 매장 설정'을 AI가 그대로 옮겨 말할 수 있는 문장으로
// 날짜·요일 계산은 AI에게 맡기지 않고 여기서 미리 풀어서 준다 (앞으로 3개월 달력 · 평소와 다른 날 — AI 날짜 계산 실수 방지)

const WEEK = ["일", "월", "화", "수", "목", "금", "토"];

/** 날짜 안내 범위 (일) — 약 3개월 */
const FACT_DAYS = 92;

/** 한국 날짜 기준 오늘부터 n일 — 서버 시간대(UTC)와 상관없이 같은 날짜가 나오게 정오(UTC)로 만든다 */
function kstDays(n: number): Date[] {
  const k = new Date(Date.now() + 9 * 60 * 60 * 1000);
  return Array.from({ length: n }, (_, i) => new Date(Date.UTC(k.getUTCFullYear(), k.getUTCMonth(), k.getUTCDate() + i, 12)));
}

/** 12월 12일 토요일 */
const spokenDate = (d: Date) => `${d.getUTCMonth() + 1}월 ${d.getUTCDate()}일 ${WEEK[d.getUTCDay()]}요일`;

/**
 * 한국 시간 '벽시계'로 읽히는 Date — getHours()·getDate()가 서버 시간대(UTC·KST)와 상관없이 한국 시각을 준다
 * (주문 화면의 수령 시간 계산 함수들이 손님 브라우저 기준 getHours()를 쓰므로 같은 함수를 그대로 쓰기 위해)
 */
function kstWallNow(): Date {
  const now = new Date();
  return new Date(now.getTime() + (9 * 60 + now.getTimezoneOffset()) * 60_000);
}

export interface StoreFactsInput {
  companyName: string;
  phone: string | null;
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  settings: Record<string, any>;
  products: { name: string; price: number; product_type: string; status: string; instant?: boolean | null }[];
}

export function buildStoreFacts({ companyName, phone, settings: s, products }: StoreFactsInput): string {
  const lines: string[] = [];
  const nowKst = new Date(Date.now() + 9 * 60 * 60 * 1000);
  lines.push(`매장 이름: ${companyName}`);
  lines.push(`지금(한국 시간): ${spokenDate(nowKst)} ${spokenTime(nowKst.toISOString().slice(11, 16))}`);

  // 영업 — 요일별 기본 + 앞으로 3개월 중 평소와 다른 날
  const hours = (s.business_hours ?? {}) as BusinessHours;
  const overrides = (s.date_overrides ?? {}) as DateOverrides;
  const closed = new Set<string>((s.closed_dates ?? []) as string[]);
  if (Object.keys(hours).length > 0) {
    // 요일별 기본 — '토요일 몇 시까지?'처럼 날짜 없이 물으면 이걸로
    // 영업시간 외 픽업을 켠 매장은 요일마다 그 시간도 함께 — 영업시간을 물으면 같이 안내한다
    const after = readAfterHours(s);
    lines.push(`\n[요일별 기본 영업시간${after.start ? " · 영업시간 외 픽업 시간(미리 예약하면 영업시간 전후에도 매장에서 찾아갈 수 있는 시간)" : ""}]`);
    // 같은 시간인 요일은 한 줄로 묶는다 (AI에게 보내는 글을 줄여 비용 절약) — 7일 다 같으면 '매일'
    const weekText = new Map<string, number[]>();
    for (const w of [1, 2, 3, 4, 5, 6, 0]) {
      const day = hours[String(w) as keyof BusinessHours] as { closed?: boolean; open?: string; close?: string } | undefined;
      let text = "휴무";
      if (day && !day.closed && day.open && day.close) {
        const extra = after.start ? afterHoursSlots({ open: day.open, close: day.close }, after, null) : [];
        // '오전 7시부터 오전 9시까지' — AI가 이 표기를 그대로 옮겨 말한다
        const ranges = labeledRanges([], extra, "").map((r) => r.replace(/\(\)$/, "").replace(/^(.+) ~ (.+)$/, "$1부터 $2까지"));
        text = `${spokenTime(day.open)} ~ ${spokenTime(day.close)}${ranges.length > 0 ? ` (영업시간 외 픽업: ${ranges.join(", ")})` : ""}`;
      }
      weekText.set(text, [...(weekText.get(text) ?? []), w]);
    }
    for (const [text, ws] of weekText) {
      lines.push(`${ws.length === 7 ? "매일(월~일요일)" : `${ws.map((w) => WEEK[w]).join("·")}요일`}: ${text}`);
    }
    // 앞으로 3개월 — 날짜마다 다 적지 않고, 요일 기본과 다른 날(임시 휴무·시간 변경)만
    const days = kstDays(FACT_DAYS);
    const special: string[] = [];
    for (const d of days) {
      const key = dateKey(d);
      const base = hours[String(d.getUTCDay()) as keyof BusinessHours] as { closed?: boolean; open?: string; close?: string } | undefined;
      const baseText = !base || base.closed || !base.open || !base.close ? "휴무" : `${spokenTime(base.open)} ~ ${spokenTime(base.close)}`;
      const day = resolveDayHours(d, hours, overrides);
      const text = !day || day.closed || closed.has(key) ? "휴무" : `${spokenTime(day.open)} ~ ${spokenTime(day.close)}`;
      if (text !== baseText) special.push(`${spokenDate(d)}: ${text}${text === "휴무" ? " (임시 휴무)" : " (이날만 영업시간 변경)"}`);
    }
    lines.push(`\n[앞으로 3개월 중 평소와 다른 날 — 여기 없는 날은 [요일별 기본 영업시간]대로 영업해요. ${spokenDate(days[days.length - 1])}보다 뒤 날짜는 아직 몰라요]`);
    lines.push(special.length > 0 ? special.join("\n") : "없음");
    // 날짜 → 요일 (AI가 요일을 세지 않게 — 달·요일마다 날짜를 적어 찾기만 하면 되게)
    lines.push("\n[달력 — 날짜의 요일은 반드시 여기서 찾으세요]");
    const byMonth = new Map<string, Map<number, number[]>>();
    for (const d of days) {
      const m = `${d.getUTCMonth() + 1}월`;
      if (!byMonth.has(m)) byMonth.set(m, new Map());
      const w = byMonth.get(m)!;
      w.set(d.getUTCDay(), [...(w.get(d.getUTCDay()) ?? []), d.getUTCDate()]);
    }
    // 한 달에 한 줄 — '12월: 월 14·21·28 / 화 15·22·29 / …'
    for (const [m, w] of byMonth) {
      const parts = [1, 2, 3, 4, 5, 6, 0].filter((wd) => w.has(wd)).map((wd) => `${WEEK[wd]} ${w.get(wd)!.join("·")}`);
      lines.push(`${m}: ${parts.join(" / ")}`);
    }
  } else {
    lines.push("영업시간: 매장 설정에 없음");
  }

  // 제작 시간 (주문 후 최소 몇 시간 뒤부터 받을 수 있는지)
  const types = [...new Set(products.map((p) => p.product_type).filter(Boolean))];
  const leadMap = (s.min_lead_times ?? {}) as Record<string, number>;
  if (types.length > 0) {
    lines.push("\n[상품 유형별 최소 제작 시간 — 주문하고 이 시간 뒤부터 받을 수 있음]");
    for (const t of types) lines.push(`${t}: ${leadHoursFor(leadMap, t)}시간`);
  }

  // 지금 주문하면 언제 받을 수 있는지 — 주문 화면과 같은 계산 (AI가 시간을 계산하지 않게)
  if (Object.keys(hours).length > 0) {
    const now = kstWallNow();
    const custom = [...new Set(products.filter((p) => p.status === "active" && !p.instant).map((p) => p.product_type).filter(Boolean))];
    const hasInstant = products.some((p) => p.status === "active" && p.instant);
    const afterOn = !!readAfterHours(s).start;
    lines.push("\n[지금 주문하면 매장에서 받을 수 있는 시간 — 앞으로 7일, 주문 화면과 같은 계산. 시간을 물으면 반드시 이것으로 답하세요]");
    if (afterOn) {
      lines.push("(영업시간 외 픽업: 영업시간 전후에도 미리 만들어 둔 꽃을 매장에서 찾아갈 수 있어요" + (s.after_hours_note ? ` · 사장님 안내: ${String(s.after_hours_note).slice(0, 200)}` : "") + ")");
      // 오픈 전 픽업은 전날 마감 전에 만들어 둬야 한다 — 목록에서 빠진 이유를 AI가 말할 수 있게
      lines.push("(영업시간 전(오픈 전) 픽업은 전날 영업 마감 전에 꽃을 다 만들어 둬야 해서, 전날 마감이 가까워 주문하면 다음 날 오픈 전 시간은 목록에서 빠져요)");
    }
    // 같은 시간인 상품 유형은 한 줄로, 3일째부터 내용이 같은 날은 '~'로 묶는다 (AI에게 보내는 글을 줄여 비용 절약)
    const dayLabel = (date: Date) => `${date.getMonth() + 1}월 ${date.getDate()}일 ${WEEK[date.getDay()]}요일`;
    let prev: { rows: string; from: Date; to: Date } | null = null;
    const flush = () => {
      if (!prev) return;
      lines.push(`${prev.from === prev.to ? dayLabel(prev.from) : `${dayLabel(prev.from)} ~ ${dayLabel(prev.to)} (매일 같음)`}:`, prev.rows);
      prev = null;
    };
    for (let i = 0; i < 7; i++) {
      const date = new Date(now.getFullYear(), now.getMonth(), now.getDate() + i);
      const byText = new Map<string, string[]>();
      for (const t of custom) {
        const { inHours, extra } = pickupSlots({ now, date, type: t, s });
        const parts = labeledRanges(inHours, extra, "영업시간 외 픽업");
        const text = parts.length > 0 ? parts.join(", ") : "받을 수 있는 시간 없음";
        byText.set(text, [...(byText.get(text) ?? []), t]);
      }
      const rowList = [...byText].map(([text, ts]) => `  ${ts.join("·")}: ${text}`);
      if (hasInstant) {
        const { inHours, extra } = pickupSlots({ now, date, type: null, s });
        const parts = labeledRanges(inHours, extra, "무인 픽업");
        rowList.push(`  바로 구매 상품(이미 만들어 둔 상품): ${parts.length > 0 ? parts.join(", ") : "받을 수 있는 시간 없음"}`);
      }
      const rows = rowList.join("\n");
      if (i < 3) {
        // 오늘·내일·모레는 따로 (손님이 가장 많이 묻는 날)
        lines.push(`${i === 0 ? "오늘" : i === 1 ? "내일" : "모레"} ${dayLabel(date)}:`, rows);
        continue;
      }
      if (prev && prev.rows === rows) prev.to = date;
      else { flush(); prev = { rows, from: date, to: date }; }
    }
    flush();
    lines.push("※ 위 시간은 매장 픽업 기준이에요. 배송은 오늘 날짜로는 안 되고, 내일 이후 날짜로 받으실 수 있어요.");
  }

  // 픽업·배송
  lines.push("\n[수령 방법]");
  lines.push("매장 픽업: 가능");
  const fees = deliveryFeeLines((s.delivery_fees ?? {}) as Record<string, number | null>);
  if (s.delivery_enabled && fees.length > 0) {
    lines.push(`배송: 가능 (오늘 날짜로는 안 되고 내일 이후 날짜로 받으실 수 있어요) — 배송비 ${fees.map((f) => `${f.label} ${f.fee.toLocaleString("ko-KR")}원`).join(", ")}`);
  } else {
    lines.push("배송: 안 함");
  }

  // 결제 — 카드·간편결제는 모든 매장 / 무통장 입금은 매장 계좌를 등록한 매장만 (주문 화면 transferAvailable과 같은 기준)
  lines.push("\n[결제 방법]");
  lines.push("카드·간편결제: 가능 (주문할 때 바로 결제)");
  lines.push(
    s.bank_name && s.bank_account && s.bank_holder
      ? "무통장 입금(계좌이체): 가능 — 주문할 때 결제 방법에서 무통장 입금을 고르시면 돼요. 현금영수증도 신청하실 수 있어요."
      : "무통장 입금(계좌이체): 안 함 — 카드·간편결제로 주문하실 수 있어요.",
  );

  // 위치·연락처
  lines.push("\n[매장 정보]");
  lines.push(`주소: ${s.address || "매장 설정에 없음"}`);
  lines.push(`주차: ${s.parking || "매장 설정에 없음"}`);
  lines.push(`전화: ${phone ? formatPhone(phone) : "매장 설정에 없음"}`);

  // 옵션
  lines.push("\n[추가 옵션]");
  lines.push(`메시지 카드: ${s.message_card_enabled ? `가능 (${Number(s.message_card_price ?? 0).toLocaleString("ko-KR")}원)` : "안 함"}`);
  lines.push(`쇼핑백: ${s.shopping_bag_enabled ? `가능 (${Number(s.shopping_bag_price ?? 0).toLocaleString("ko-KR")}원)` : "안 함"}`);
  // 꽃 색 지정 — 주문 화면 colorPickMode와 같은 규칙
  // · 받는 날이 N일보다 가까우면: 사장님이 알려준 '오늘 꽃 색상' 안에서만 (안 알려줬으면 색 선택 없음)
  // · N일 이상 남았으면: 원하는 색감으로 준비 · 최소 금액은 날짜와 상관없이 항상
  lines.push("\n[꽃 색 지정 — 색을 고를 수 있는지 물으면 이것으로, 받는 날에 맞는 줄을 쓰세요]");
  // 문장은 첫 화면 '꽃 색 지정' 버튼과 같은 함수(colorRuleText)로 — 버튼과 AI 답이 같게
  if (!isTodayColorsEnabled(s)) {
    lines.push(`모든 날짜: ${COLOR_NOT_PICKABLE} (이 매장은 오늘 들어온 꽃 색을 알려 두지 않아요 — 어떤 색이 매장에 있는지 없는지 말하지 마세요)`);
  } else {
    const leadDays = typeof s.color_lead_days === "number" ? s.color_lead_days : DEFAULT_COLOR_LEAD_DAYS;
    const rule = colorRuleText({ leadDays, minPrice: typeof s.color_min_price === "number" ? s.color_min_price : 0, todayColors: todayColorsFor(s) });
    if (rule.near) {
      lines.push(`[A] 받는 날을 오늘·내일처럼 ${leadDays}일보다 가깝게 말한 경우: ${rule.near}`);
      lines.push(`[B] 받는 날을 ${leadDays}일 이상 뒤로 말한 경우: ${rule.far}`);
      lines.push(`[C] 받는 날을 말하지 않은 경우: ${rule.general}`);
    } else {
      lines.push(`모든 날짜: ${rule.far}`);
    }
    lines.push("색은 주문 마지막 화면에서 고르세요.");
  }

  // 꽃 구성 — 주문할 때 손님에게 보여주는 생화 안내와 같은 내용 (꽃 종류를 골라 주문할 수 있는지 물으면 이걸로)
  lines.push("\n[꽃 구성 안내 — 손님이 꽃 이름(장미·작약 등)이나 '원하는 꽃', '꽃 종류', '사진과 똑같이'를 직접 말했을 때만 이걸로. 색·날짜·상품 유형만 물었으면 쓰지 않음]");
  lines.push("생화는 계절과 입고 상황에 따라 들어오는 꽃이 달라서 꽃 종류는 고르시기 어려워요. 매장에 준비된 꽃으로 예쁘게 만들어 드려요.");
  lines.push("(사진과 똑같이 되는지 물으면: 사진과 똑같은 구성은 어렵고, 사진을 참고해 비슷한 분위기로 만들어 드려요.)");
  if (typeof s.consult_notice === "string" && s.consult_notice.trim()) {
    lines.push(`사장님 안내(맞춤 주문): ${s.consult_notice.trim().slice(0, 300)}`);
  }

  // 상품 (판매 중인 것만, 많으면 앞 60개)
  // 가격 낮은 순 — '제일 싼 것', '가격대' 질문에 바로 답하게
  const active = products.filter((p) => p.status === "active").sort((a, b) => a.price - b.price).slice(0, 60);
  if (active.length > 0) {
    lines.push("\n[판매 중인 상품 — 이름 · 가격]");
    for (const p of active) lines.push(`${p.product_type} · ${p.name} · ${p.price.toLocaleString("ko-KR")}원`);
  }

  return lines.join("\n");
}
