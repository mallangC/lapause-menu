// 예약 추가 '자동 입력' — 짧은 한 줄 메모를 AI 없이 바로 읽는다 (무료·즉시)
// 예) "박새롬(카카오)    010-2766-1308    오전 8:20"
//     "박새롬 / 01027661308 / 12월 5일 오후 3시"
//     "010-2766-1308 박새롬 12/5 15:30"
//     "박새롬(카카오)    010-2766-1308    오전 8:20    화병꽂이    5만원"
//     "박새롬    010-2766-1308    화병꽂이    빨간 장미 위주로"  → '빨간 장미 위주로'는 요청 사항
//     "박새롬 010-2766-1308 12/5 3시 계좌이체 완료 현금영수증 010-1111-2222"  → 무통장 입금·결제 완료·현금영수증(소득공제)
// 이름·연락처·날짜·시간·주문 경로·픽업/배송·상품 유형·금액을 순서 상관없이 읽고, 칸에 딱 맞지 않는 나머지는 요청 사항으로.
// 이름이 어느 건지 확실하지 않거나 주문서 양식("성함: …")이면 null → AI로 넘긴다.

export interface QuickReservation {
  ordererName: string | null;
  /** 숫자만 */
  ordererPhone: string | null;
  /** 날짜가 적혀 있을 때만 */
  date: { y: number; m: number; d: number } | null;
  /** 24시간 */
  time: { h: number; mi: number } | null;
  /** 예약 추가 폼의 주문 경로 이름 (네이버·카카오·인스타·당근·워크인) */
  channel: string | null;
  /** 글에 '픽업'·'배송'이 있을 때만 */
  deliveryType: "픽업" | "배송" | null;
  /** 매장 상품 유형 중 글에 적힌 것 */
  productType: string | null;
  /** 원 단위 */
  price: number | null;
  /** 칸에 딱 맞지 않는 나머지 글 */
  requests: string | null;
  /** '결제 완료'·'입금 완료'·'이체했어요' 처럼 결제가 끝났다고 적혀 있으면 true */
  paid?: boolean;
  /** 계좌이체·입금·송금 → transfer, 카드 결제 → card */
  paymentMethod?: "card" | "transfer" | null;
  /** 현금영수증 신청 — 번호가 없으면 null (소득공제면 예약자 연락처로 채운다) */
  cashReceipt?: { type: "소득공제" | "지출증빙"; number: string | null } | null;
}

/** 이 길이를 넘으면 짧은 메모가 아니다 */
const MAX_LEN = 120;
/** 요청 사항으로 넘길 나머지 글이 이보다 길면 AI가 정리하는 편이 낫다 */
const MAX_REQUESTS = 60;
/** 덩어리 구분 표시 — 원래 글의 구분(탭·줄바꿈·넓은 띄어쓰기·/·,)과 읽어 낸 자리 */
const SEP = "\u0001";

/** 괄호 안이나 글에 적힌 주문 경로 → 폼의 채널 이름 */
const CHANNEL_WORDS: [RegExp, string][] = [
  [/^(카카오톡?|카톡|카카오채널|kakao)$/i, "카카오"],
  [/^(네이버|네이버\s*톡톡|톡톡|네이버\s*예약|naver)$/i, "네이버"],
  [/^(인스타그램|인스타|instagram|insta|인스타\s*DM|DM)$/i, "인스타"],
  [/^(당근마켓|당근|daangn)$/i, "당근"],
  [/^(워크인|방문|매장)$/i, "워크인"],
];

function toChannel(word: string): string | null {
  const w = word.trim();
  for (const [re, ch] of CHANNEL_WORDS) if (re.test(w)) return ch;
  return null;
}

/** 월·일만 있으면 오늘 이후로 가장 가까운 날짜 */
function nearestYear(m: number, d: number, now: Date): number {
  const y = now.getFullYear();
  const today = new Date(y, now.getMonth(), now.getDate());
  return new Date(y, m - 1, d) < today ? y + 1 : y;
}

function validDate(y: number, m: number, d: number) {
  const dt = new Date(y, m - 1, d);
  return dt.getFullYear() === y && dt.getMonth() === m - 1 && dt.getDate() === d;
}

/** "5만원" "5.5만원" "50,000원" "50000원" "5만" → 원 */
function toWon(num: string, man: string | undefined): number {
  const n = Number(num.replace(/,/g, ""));
  return Math.round(man ? n * 10000 : n);
}

/**
 * @param productTypes 이 매장의 상품 유형 (꽃다발·화병꽂이·직접 추가한 유형 등) — 글에 그대로 적혀 있으면 상품 유형으로 넣는다
 */
export function quickParseReservation(input: string, productTypes: string[] = [], now = new Date()): QuickReservation | null {
  const text = input.trim();
  if (!text || text.length > MAX_LEN) return null;
  // 여러 줄이면 6줄까지만 짧은 메모로 본다 (한 줄에 한 항목씩 적는 경우)
  if (text.split(/\n/).filter((l) => l.trim()).length > 6) return null;

  // 주문서 양식("성함: …", "연락처 : …")은 AI가 읽는다
  if (/(성함|연락처|주문자|이름|전화번호|수령\s*일|픽업\s*일)\s*[:：]/.test(text)) return null;

  // 원래 글의 구분을 덩어리 표시로 — 날짜 '12/5'·금액 '50,000'의 / , 는 그대로 둔다
  let rest = ` ${text
    .replace(/\t|\n| {2,}|\||(?<!\d)\/|\/(?!\d)|,(?!\d{3}(?!\d))/g, ` ${SEP} `)
    .replace(/[^\S\u0001]+/g, " ")} `;
  const r: QuickReservation = { ordererName: null, ordererPhone: null, date: null, time: null, channel: null, deliveryType: null, productType: null, price: null, requests: null };
  const cut = (m: RegExpMatchArray) => { rest = rest.replace(m[0], ` ${SEP} `); };

  // 현금영수증 — 연락처보다 먼저 읽는다 (현금영수증 번호가 휴대폰 번호일 수 있어서)
  // "현금영수증 010-1111-2222" "현영 소득공제 01011112222" "현금영수증 지출증빙 123-45-67890" "현금영수증 사업자 1234567890" "현금영수증 요청"
  const receipt = rest.match(
    /(?:^|\s)(?:현금\s*영수증|현영)(?:\s*(?:신청|요청|발행|부탁(?:해요|드려요|합니다)?))?(?:\s*[(\[]?\s*(소득\s*공제|지출\s*증빙|개인|사업자)\s*[)\]]?)?(?:\s*(?:번호)?\s*[:：]?\s*((?<!\d)01[016789][\s.-]?\d{3,4}[\s.-]?\d{4}(?!\d)|(?<!\d)\d{3}-?\d{2}-?\d{5}(?!\d)))?(?=\s)/
  );
  if (receipt) {
    const kind = (receipt[1] ?? "").replace(/\s/g, "");
    const num = receipt[2]?.replace(/\D/g, "") ?? null;
    // 사업자·지출증빙이거나 번호가 10자리 사업자번호 모양이면 지출증빙, 아니면 소득공제
    const biz = kind === "지출증빙" || kind === "사업자" || (!!num && num.length === 10 && !num.startsWith("01"));
    r.cashReceipt = { type: biz ? "지출증빙" : "소득공제", number: num };
    // 현금영수증은 계좌이체(무통장 입금)에서만
    r.paymentMethod = "transfer";
    cut(receipt);
  }

  // 결제 방법·결제 완료 — "계좌이체 완료" "입금했어요" "송금 완료" "무통장" "카드 결제 완료" "결제완료"
  const transfer = rest.match(/(?:^|\s)(계좌\s*이체|이체|무통장(?:\s*입금)?|입금|송금)(\s*(?:완료|했어요|했습니다|했음|함|됨|확인))?(?=\s)/);
  if (transfer) {
    r.paymentMethod = "transfer";
    if (transfer[2]) r.paid = true;
    cut(transfer);
  }
  const card = rest.match(/(?:^|\s)카드\s*결제(\s*(?:완료|했어요|했습니다|함|됨))?(?=\s)/);
  if (card) {
    if (!r.paymentMethod) r.paymentMethod = "card";
    if (card[1]) r.paid = true;
    cut(card);
  }
  const paidWord = rest.match(/(?:^|\s)결제\s*(?:완료|했어요|했습니다|함|됨)(?=\s)/);
  if (paidWord) { r.paid = true; cut(paidWord); }

  // 연락처 — 010-1234-5678 / 01012345678 / 010 1234 5678 / 010.1234.5678
  const phone = rest.match(/(?<!\d)(01[016789])[\s.-]?(\d{3,4})[\s.-]?(\d{4})(?!\d)/);
  if (phone) { r.ordererPhone = phone[1] + phone[2] + phone[3]; cut(phone); }

  // 금액 — 5만원 / 5.5만원 / 50,000원 / 50000원 / 5만 (날짜 '12.5'와 헷갈리지 않게 '원'이나 '만'이 붙은 것만)
  const won = rest.match(/(?<![\d.,])(\d{1,3}(?:,\d{3})+|\d+(?:\.\d+)?)\s*(만)?\s*원?(?=\s)/);
  if (won && (won[2] || /원\s*$/.test(won[0]))) {
    const v = toWon(won[1], won[2]);
    if (v >= 1000) { r.price = v; cut(won); }
  }

  // 상품 유형 — 이 매장 유형 이름이 낱말로 적혀 있으면 (긴 이름부터 — '꽃다발'과 '미니꽃다발'이 같이 있을 때)
  for (const t of [...productTypes].filter(Boolean).sort((a, b) => b.length - a.length)) {
    const esc = t.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    const m = rest.match(new RegExp(`(?:^|\\s)${esc}(?=\\s)`));
    if (m) { r.productType = t; cut(m); break; }
  }

  // 주문 경로 — 괄호 안 "(카카오)" 또는 낱말 "카톡"
  const paren = rest.match(/[(\[]\s*([^)\]]+?)\s*[)\]]/);
  if (paren && toChannel(paren[1])) { r.channel = toChannel(paren[1]); cut(paren); }
  if (!r.channel) {
    const word = rest.match(/(?:^|\s)(카카오톡?|카톡|네이버\s*톡톡|톡톡|네이버|인스타그램|인스타|당근마켓|당근|워크인)(?=\s)/);
    if (word) { r.channel = toChannel(word[1]); cut(word); }
  }

  // 날짜 — 2026-12-05 / 2026.12.5 / 12월 5일 / 12/5 / 12.5 (요일 괄호는 함께 지운다)
  const dow = "(?:\\s*\\(?[일월화수목금토](?:요일)?\\)?)?";
  const full = rest.match(new RegExp(`(?<!\\d)(20\\d{2})[.\\-/년]\\s*(\\d{1,2})[.\\-/월]\\s*(\\d{1,2})일?\\.?${dow}(?=\\s)`));
  if (full) {
    const [y, m, d] = [Number(full[1]), Number(full[2]), Number(full[3])];
    if (validDate(y, m, d)) { r.date = { y, m, d }; cut(full); }
  }
  if (!r.date) {
    const md = rest.match(new RegExp(`(?<![\\d:])(\\d{1,2})(?:월\\s*(\\d{1,2})일|[/.](\\d{1,2})(?![\\d:]))${dow}(?=\\s)`));
    if (md) {
      const m = Number(md[1]), d = Number(md[2] ?? md[3]);
      const y = nearestYear(m, d, now);
      if (validDate(y, m, d)) { r.date = { y, m, d }; cut(md); }
    }
  }
  if (!r.date) {
    const rel = rest.match(/(?:^|\s)(오늘|내일|모레)(?=\s)/);
    if (rel) {
      const add = rel[1] === "오늘" ? 0 : rel[1] === "내일" ? 1 : 2;
      const dt = new Date(now.getFullYear(), now.getMonth(), now.getDate() + add);
      r.date = { y: dt.getFullYear(), m: dt.getMonth() + 1, d: dt.getDate() };
      cut(rel);
    }
  }

  // 시간 — 오전 8:20 / 오후 3시 30분 / 3시 반 / 15:30 / 8:20
  const tm = rest.match(/(?:(오전|오후|아침|낮|저녁|밤|AM|PM)\s*)?(?<![\d:])(\d{1,2})(?::(\d{2})|\s*시(?:\s*(반|(\d{1,2})\s*분))?)(?![\d:])/i);
  if (tm) {
    const ampm = (tm[1] ?? "").toUpperCase();
    let h = Number(tm[2]);
    const mi = tm[3] != null ? Number(tm[3]) : tm[4] === "반" ? 30 : tm[5] != null ? Number(tm[5]) : 0;
    if (["오후", "저녁", "밤", "PM"].includes(ampm) && h < 12) h += 12;
    else if (["오전", "아침", "AM"].includes(ampm) && h === 12) h = 0;
    else if (ampm === "낮" && h < 6) h += 12;
    // 오전·오후 없이 1~7시 → 꽃집 영업시간 기준으로 오후
    else if (!ampm && h >= 1 && h <= 7) h += 12;
    if (h <= 23 && mi <= 59) { r.time = { h, mi }; cut(tm); }
  }

  // 수령 방법
  const dv = rest.match(/(?:^|\s)(픽업|배송|퀵)(?=\s)/);
  if (dv) { r.deliveryType = dv[1] === "픽업" ? "픽업" : "배송"; cut(dv); }

  // 남은 덩어리 — 첫 덩어리가 이름, 나머지는 요청 사항
  const pieces = rest
    .split(SEP)
    .map((p) => p.replace(/^[\s/|,·•\-~:]+|[\s/|,·•\-~:]+$/g, "").replace(/\s+/g, " "))
    .filter(Boolean);
  if (pieces.length > 0) {
    // 이름처럼 보이는지 — 숫자 없이 짧고 낱말 두 개까지. 아니면 어느 게 이름인지 몰라 AI로
    const first = pieces[0];
    if (/\d/.test(first) || first.length > 10 || first.split(" ").length > 2) return null;
    // "박새롬님", "박새롬 고객님" → 박새롬
    const name = first.replace(/\s*(고객님|손님|님)$/, "").trim();
    if (!name) return null;
    r.ordererName = name;
    const extra = pieces.slice(1).join(", ");
    if (extra.length > MAX_REQUESTS) return null;
    if (extra) r.requests = extra;
  }

  // 이름 하나만 있는 글은 메모로 보기 어렵다 — 연락처나 시간 중 하나는 있어야 한다
  if (!r.ordererPhone && !r.time && !r.date) return null;
  return r;
}
