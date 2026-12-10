// 공지 목록·보기와 작성 화면이 함께 쓰는 것

export interface Announcement {
  id: string;
  created_at: string;
  updated_at: string;
  title: string;
  body: string | null;
  image_urls: string[];
  view_count: number;
  /** 중요 공지 — 목록 맨 위에 고정 */
  pinned: boolean;
  /** 분류 (없으면 표시 안 함) */
  category: AnnouncementCategory | null;
}

export const ANNOUNCEMENT_CATEGORIES = ["안내", "새 기능", "업데이트", "점검", "이벤트"] as const;
export type AnnouncementCategory = (typeof ANNOUNCEMENT_CATEGORIES)[number];

/** 저장할 때 — 정해진 분류만 받는다 */
export function cleanCategory(v: unknown): AnnouncementCategory | null {
  return ANNOUNCEMENT_CATEGORIES.includes(v as AnnouncementCategory) ? (v as AnnouncementCategory) : null;
}

// 본문 속 사진 자리 — [사진1], [사진2] … (번호는 이미지 순서, 1부터)
export const PHOTO_TOKEN = /\[사진(\d+)\]/g;

// 목록 줄 — "1. ", "2) ", "- ", "• ", "· ", "* " 로 시작하는 줄. 길어서 넘어가는 줄은 글자 시작점에 맞춘다(내어쓰기)
export const LIST_LINE = /^(\d{1,3}[.)]|[-•·*])[ \t]+/;

/** 목록 기호 칸 너비(em) — 첫 줄 글자와 넘어간 줄 글자가 같은 자리에서 시작하게 칸을 고정한다 */
export function listMarkerWidth(marker: string): number {
  const digits = marker.match(/^\d+/)?.[0].length ?? 0;
  return digits ? Math.round((digits * 0.62 + 0.7) * 100) / 100 : 1.1;
}
