import type { SupabaseClient } from "@supabase/supabase-js";

// 로그인 확인 — 빠른 길 (getClaims)
// 이 프로젝트는 공개키(ES256) 로그인 토큰이라 서명을 서버 안에서 바로 확인한다 → 인증 서버 왕복 없음 (getUser는 매번 왕복)
// 차이: 로그아웃·계정 삭제가 토큰 만료(최대 1시간) 전까지는 바로 반영되지 않는다.
// 그래서 자주 쓰는 사장님 기능(예약 수정·상태 변경·결제 링크 등)에만 쓰고,
// 결제·환불·2단계 인증·운영자·가입/로그인·서류처럼 민감한 곳은 지금처럼 getUser를 쓴다.

export type AuthUser = {
  id: string;
  email: string | null;
  /** 로그인 방법 (email·google·kakao 등) */
  provider: string | null;
};

export async function getAuthUser(supabase: { auth: SupabaseClient["auth"] }): Promise<AuthUser | null> {
  const { data, error } = await supabase.auth.getClaims();
  const c = data?.claims;
  if (error || !c?.sub) return null;
  return {
    id: c.sub,
    email: typeof c.email === "string" && c.email ? c.email : null,
    provider: (c.app_metadata as { provider?: string } | undefined)?.provider ?? null,
  };
}
