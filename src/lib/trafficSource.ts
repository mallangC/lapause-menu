// 유입 출처(?utm_source= / ?from=)와 주문 경로 — 클라이언트·서버 공통

export type OrderPath = "cart" | "product_detail" | "recommend" | "owner_style" | "photo_request" | "intro_photo" | "manual" | "pay_link";

// 사장님이 이름만 보고 어떤 주문인지 알 수 있게 — 저장은 영문 키, 화면에 보이는 이름만 여기서 바꾼다
export const ORDER_PATH_LABEL: Record<OrderPath, string> = {
  cart: "장바구니",
  product_detail: "메뉴 바로 주문",
  recommend: "대화 추천",
  owner_style: "사장님께 맡기기",
  photo_request: "손님 사진 주문",
  intro_photo: "인사 사진 주문",
  manual: "사장님 추가",
  pay_link: "링크결제",
};

/** 주문 경로 한 줄 설명 — 통계 탭·예약 상세의 (i) 말풍선 */
export const ORDER_PATH_DESC: Record<OrderPath, string> = {
  cart: "메뉴에서 장바구니에 담아 결제",
  product_detail: "메뉴에서 상품을 눌러 장바구니 없이 바로 예약",
  recommend: "첫 화면 대화에서 추천받은 상품을 골라 주문",
  owner_style: "첫 화면 대화에서 상품 없이 예산만 정해 사장님께 맡긴 주문",
  photo_request: "손님이 찾아본 사진을 보내 비슷하게 요청한 주문",
  intro_photo: "첫 화면 인사와 함께 나오는 매장 상품 사진을 눌러 바로 주문",
  manual: "사장님이 직접 넣은 예약 (AI 자동 입력 포함)",
  pay_link: "사장님이 보낸 결제 링크로 손님이 결제",
};

/** 손님이 사이트에서 직접 한 주문 경로 (방문 대비 전환율 계산 대상) */
export const CUSTOMER_ORDER_PATHS: OrderPath[] = ["cart", "product_detail", "recommend", "owner_style", "photo_request", "intro_photo"];

// 자주 쓰는 표기를 하나로 묶는다 (insta, ig → instagram 등)
const ALIASES: Record<string, string> = {
  insta: "instagram",
  ig: "instagram",
  kakaotalk: "kakao",
  kakaochannel: "kakao",
  naverplace: "naver",
  yt: "youtube",
};

export const TRAFFIC_SOURCE_LABEL: Record<string, string> = {
  instagram: "인스타그램",
  naver: "네이버",
  blog: "블로그",
  kakao: "카카오톡",
  youtube: "유튜브",
  qr: "QR 코드",
  naver_search: "네이버 검색",
  google_search: "구글 검색",
  daum_search: "다음 검색",
  direct: "직접 유입",
};

/** 검색으로 찾아온 출처 — 사장님이 올린 링크가 아니라 손님이 직접 검색해서 들어온 방문 */
export const SEARCH_SOURCES = ["naver_search", "google_search", "daum_search"] as const;
export const isSearchSource = (source: string | null | undefined) => !!source && (SEARCH_SOURCES as readonly string[]).includes(source);

/**
 * 주소에 채널 표시(?utm_source=)가 없을 때 — 어느 사이트에서 넘어왔는지(referrer)로 출처를 정한다
 * · 검색 사이트 → 네이버·구글·다음 검색 (검색어는 검색 사이트가 넘겨주지 않아 알 수 없다)
 * · 네이버 지도·플레이스·블로그, 인스타그램, 유튜브 → 사장님이 올린 링크로 보고 기존 채널로
 * · 그 밖의 사이트·같은 사이트 안 이동·카카오톡 안에서 연 링크(출처가 넘어오지 않음) → null (직접 유입)
 */
export function sourceFromReferrer(referrer: string, ownHost?: string): string | null {
  let host: string;
  try {
    host = new URL(referrer).hostname.toLowerCase();
  } catch {
    return null;
  }
  if (!host || host === ownHost) return null;
  const is = (domain: string) => host === domain || host.endsWith(`.${domain}`);
  if (host === "search.naver.com" || host === "m.search.naver.com") return "naver_search";
  if (is("map.naver.com") || is("place.naver.com") || host === "naver.me") return "naver";
  if (is("blog.naver.com")) return "blog";
  if (/(^|\.)google\.[a-z.]+$/.test(host)) return "google_search";
  if (host === "search.daum.net" || host === "m.search.daum.net") return "daum_search";
  if (is("instagram.com")) return "instagram";
  if (is("youtube.com") || host === "youtu.be") return "youtube";
  return null;
}

export function trafficSourceLabel(source: string | null | undefined) {
  // 출처가 비어 있으면 직접 유입 (손님 주문은 늘 출처를 저장한다 — 비어 있는 건 사장님 추가·링크결제·예전 주문)
  if (!source) return TRAFFIC_SOURCE_LABEL.direct;
  return TRAFFIC_SOURCE_LABEL[source] ?? source;
}

/** 주소에 붙은 출처 값을 정리 — 영문 소문자·숫자·_- 만, 30자 이내. 형식이 맞지 않으면 null */
export function normalizeTrafficSource(raw: unknown): string | null {
  if (typeof raw !== "string") return null;
  const v = raw.trim().toLowerCase();
  if (!/^[a-z0-9_-]{1,30}$/.test(v)) return null;
  return ALIASES[v] ?? v;
}

// ── 브라우저 전용 ──
// 같은 브라우저라면 새 탭·탭 닫고 다시 와도 7일 동안 기억 (localStorage)
// 새 ?utm_source= 로 들어오면 마지막 값으로 바꾸고 7일을 다시 센다

const sourceKey = (slug: string) => `flo_traffic_source_${slug}`;
/** 유입 출처를 기억하는 기간 */
const SOURCE_TTL_MS = 7 * 24 * 60 * 60 * 1000;

/** 최근 7일 안에 기억해 둔 유입 출처. 없거나 지났으면 direct */
export function readTrafficSource(slug: string): string {
  try {
    const raw = localStorage.getItem(sourceKey(slug));
    if (raw) {
      const { source, at } = JSON.parse(raw) as { source?: unknown; at?: unknown };
      const v = normalizeTrafficSource(source);
      if (v && typeof at === "number" && Date.now() - at < SOURCE_TTL_MS) return v;
      localStorage.removeItem(sourceKey(slug));
    }
  } catch {
    // 저장소를 쓸 수 없거나 값이 깨졌으면 아래로
  }
  // 예전 방식(탭 단위 sessionStorage)으로 기억해 둔 값 — 바뀌기 전에 열어 둔 탭
  try {
    return normalizeTrafficSource(sessionStorage.getItem(sourceKey(slug))) ?? "direct";
  } catch {
    return "direct";
  }
}

export function saveTrafficSource(slug: string, source: string) {
  try {
    localStorage.setItem(sourceKey(slug), JSON.stringify({ source, at: Date.now() }));
  } catch {
    // 저장소를 쓸 수 없는 환경(사파리 개인정보 보호 모드 등)이면 출처 없이 진행
  }
}
