// 문의 개인정보 가리기 — 30일 뒤 문의 내용은 남기고 개인정보 부분만 '***'로
// ① AI가 찾아 둔 조각(이름·주소 등, pii_spans) ② 손님이 연락처 칸에 적은 이름 ③ 모양이 정해진 번호·메일은 코드로 직접

export const MASK = "***";

const escape = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

/** 가릴 조각 목록 — 손님 이름은 '김민지'면 '민지'(이름만 부르는 경우)도 */
export function maskTargets(spans: string[], customerName?: string | null): string[] {
  const out = new Set<string>();
  for (const s of spans) if (s.trim().length >= 2) out.add(s.trim());
  const name = customerName?.trim();
  if (name && name.length >= 2) {
    out.add(name);
    if (/^[가-힣]{3}$/.test(name)) out.add(name.slice(1));
  }
  // 긴 것부터 — '김민지'를 먼저 가려야 '민지'만 가려지고 '김'이 남지 않는다
  return [...out].sort((a, b) => b.length - a.length);
}

export function maskPii(text: string | null | undefined, targets: string[]): string | null {
  if (text == null) return null;
  let t = text;
  for (const s of targets) t = t.replace(new RegExp(escape(s), "g"), MASK);
  return t
    // 이메일
    .replace(/[\w.+-]+@[\w-]+(\.[\w-]+)+/g, MASK)
    // 휴대폰·전화번호 (010-1234-5678, 01012345678, 02 123 4567)
    .replace(/(?<!\d)0\d{1,2}[-.\s]?\d{3,4}[-.\s]?\d{4}(?!\d)/g, MASK)
    // 계좌번호 등 숫자 10자리 이상 묶음 (날짜 2026-12-24 는 8자리라 남는다)
    .replace(/\d[\d-]{8,}\d/g, (m) => (m.replace(/-/g, "").length >= 10 ? MASK : m));
}
