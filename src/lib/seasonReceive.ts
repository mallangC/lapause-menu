// 시즌 받는 날 — 사장님이 메뉴 설정에서 시즌마다 손님이 '받는 날'로 고를 수 있는 날짜 범위를 정한다.
// company_settings.season_receive_ranges: { 시즌 이름: { from?: "YYYY-MM-DD", to?: "YYYY-MM-DD" } } (한국 날짜, 양 끝 포함)
// 시작만 정하면 그날부터, 끝만 정하면 그날까지. 주문 마감(season_deadlines — 언제까지 주문하는지)과 별개로 함께 쓸 수 있다.
// 받는 날 끝이 지나면 고를 날이 없으니 그 시즌은 '예약 마감'으로 본다.
// 장바구니에 여러 상품을 담으면 모든 상품이 받을 수 있는 날(겹치는 날)만 고를 수 있다.

export type ReceiveRange = { from?: string; to?: string };
export type SeasonReceiveRanges = Record<string, ReceiveRange>;

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

/** DB 값 읽기 — 형식이 맞는 것만, 시작·끝 둘 다 없으면 뺀다 */
export function readSeasonReceiveRanges(v: unknown): SeasonReceiveRanges {
  if (!v || typeof v !== "object" || Array.isArray(v)) return {};
  const out: SeasonReceiveRanges = {};
  for (const [name, value] of Object.entries(v as Record<string, unknown>)) {
    if (!value || typeof value !== "object") continue;
    const { from, to } = value as Record<string, unknown>;
    const r: ReceiveRange = {};
    if (typeof from === "string" && DATE_RE.test(from)) r.from = from;
    if (typeof to === "string" && DATE_RE.test(to)) r.to = to;
    if (r.from || r.to) out[name] = r;
  }
  return out;
}

/** 오늘 (한국 날짜) "YYYY-MM-DD" */
export function kstToday(now = Date.now()): string {
  return new Date(now + 9 * 60 * 60 * 1000).toISOString().slice(0, 10);
}

/** 받는 날 끝이 지났는지 (끝 날 다음 날부터) */
export function isRangeOver(r: ReceiveRange | null | undefined, now = Date.now()): boolean {
  return !!r?.to && r.to < kstToday(now);
}

/** 받는 날 끝이 지난 시즌 이름들 */
export function rangeOverSeasonNames(ranges: SeasonReceiveRanges, now = Date.now()): string[] {
  return Object.entries(ranges).filter(([, r]) => isRangeOver(r, now)).map(([name]) => name);
}

/** 이 날("YYYY-MM-DD")이 범위 안인지 — 범위가 없으면 늘 안 */
export function inRange(date: string, r: ReceiveRange | null | undefined): boolean {
  if (!r) return true;
  if (r.from && date < r.from) return false;
  if (r.to && date > r.to) return false;
  return true;
}

/**
 * 상품의 받는 날 — 붙은 시즌이 모두 받는 날을 정했을 때만 (상품 하나에 시즌은 하나라 보통 그 시즌 범위 그대로).
 * 예전 상품처럼 시즌이 여러 개면 가장 넓게 묶는다. 범위 없는 시즌이 하나라도 있으면 제한 없음(undefined).
 */
export function productReceiveRange(seasons: string[] | null | undefined, ranges: SeasonReceiveRanges): ReceiveRange | undefined {
  if (!seasons || seasons.length === 0) return undefined;
  let from: string | undefined;
  let to: string | undefined;
  let openFrom = false;
  let openTo = false;
  for (const s of seasons) {
    const r = ranges[s];
    if (!r) return undefined;
    if (!r.from) openFrom = true;
    else if (!from || r.from < from) from = r.from;
    if (!r.to) openTo = true;
    else if (!to || r.to > to) to = r.to;
  }
  const out: ReceiveRange = {};
  if (!openFrom && from) out.from = from;
  if (!openTo && to) out.to = to;
  return out.from || out.to ? out : undefined;
}

/**
 * 여러 상품을 함께 받을 수 있는 날 — 가장 늦은 시작 ~ 가장 이른 끝.
 * 범위가 하나도 없으면 undefined(제한 없음), 겹치는 날이 없으면 null.
 */
export function combineRanges(list: (ReceiveRange | null | undefined)[]): ReceiveRange | null | undefined {
  let from: string | undefined;
  let to: string | undefined;
  let any = false;
  for (const r of list) {
    if (!r) continue;
    any = true;
    if (r.from && (!from || r.from > from)) from = r.from;
    if (r.to && (!to || r.to < to)) to = r.to;
  }
  if (!any) return undefined;
  if (from && to && from > to) return null;
  return { ...(from ? { from } : {}), ...(to ? { to } : {}) };
}

const md = (d: string, withMonth = true) => {
  const [, m, day] = d.split("-").map(Number);
  return withMonth ? `${m}월 ${day}일` : `${day}일`;
};

/** 화면 표시 — "12월 20일~12월 25일" / "12월 20일부터" / "12월 25일까지" */
export function formatRange(r: ReceiveRange): string {
  if (r.from && r.to) return r.from === r.to ? md(r.from) : `${md(r.from)}~${md(r.to)}`;
  if (r.from) return `${md(r.from)}부터`;
  return `${md(r.to!)}까지`;
}

/** 문장 속 표시 — "12월 20일~12월 25일 중에" / "12월 20일부터" / "12월 25일까지" (하루면 "12월 20일에") */
export function rangePhrase(r: ReceiveRange): string {
  if (r.from && r.to) return r.from === r.to ? `${md(r.from)}에` : `${md(r.from)}~${md(r.to)} 중에`;
  return formatRange(r);
}

/** 손님 화면 시즌 띠 — 받는 날만 / 주문 마감만 / 둘 다 */
export function seasonBannerText(season: string, deadlineLabel: string | null, range: ReceiveRange | null | undefined): string {
  if (range && deadlineLabel) return `${season} 예약은 ${deadlineLabel}까지 · ${rangePhrase(range)} 받을 수 있어요`;
  if (range) return `${season} 상품은 ${rangePhrase(range)} 받을 수 있어요`;
  return `${season} 예약은 ${deadlineLabel}까지예요`;
}

/** 손님 주문 — 고른 받는 날이 상품마다 정해진 받는 날 안인지. 아니면 안내 문구 */
export function receiveDateProblem(
  lines: { productId: string }[],
  products: Map<string, { name: string; seasons?: string[] | null }>,
  ranges: SeasonReceiveRanges,
  desiredDate: string | undefined,
): string | null {
  if (!desiredDate || !DATE_RE.test(desiredDate)) return null;
  for (const { productId } of lines) {
    const p = products.get(productId);
    if (!p) continue;
    const r = productReceiveRange(p.seasons, ranges);
    if (r && !inRange(desiredDate, r)) return `'${p.name}'은(는) ${rangePhrase(r)} 받을 수 있어요. 받는 날을 다시 골라 주세요.`;
  }
  return null;
}

/** 손님 화면 — { 상품 id: 받는 날 } (받는 날이 정해진 상품만). 주문 마지막 단계·장바구니에 넘긴다 */
export function receiveRangeMap(products: { id: string; receive_range?: ReceiveRange }[]): Record<string, ReceiveRange> {
  const out: Record<string, ReceiveRange> = {};
  for (const p of products) if (p.receive_range) out[p.id] = p.receive_range;
  return out;
}
