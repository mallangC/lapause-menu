import { createServerClient } from "@supabase/ssr";
import { isAuthRetryableFetchError } from "@supabase/supabase-js";
import { NextResponse, type NextRequest } from "next/server";

export async function updateSession(request: NextRequest) {
  const { pathname } = request.nextUrl;

  // 대표 주소(https://www.flo-aide.com)로 통일 — 루트 도메인/http 접속이 200으로 응답하면
  // 구글이 같은 페이지를 중복으로 판단해 색인에서 제외하므로 301로 넘긴다
  const host = request.headers.get("host") ?? "";
  const isHttp = request.headers.get("x-forwarded-proto") === "http";
  if (host === "flo-aide.com" || (host === "www.flo-aide.com" && isHttp)) {
    const url = request.nextUrl.clone();
    url.protocol = "https:";
    url.host = "www.flo-aide.com";
    url.port = "";
    return NextResponse.redirect(url, 301);
  }

  // 지금 주소(경로+쿼리)를 페이지에 넘긴다 — 바뀐 매장 주소(옛 주소)로 들어오면 /[slug] layout이 뒷부분까지 그대로 새 주소로 보낸다
  // (layout은 지금 경로를 알 수 없어서. 손님이 보낸 같은 이름 헤더는 덮어쓴다)
  request.headers.set("x-flo-path", pathname + request.nextUrl.search);

  // /:slug/admin 라우트 — 로그인 확인 + 세션 갱신 + 미인증이면 로그인으로
  const slugMatch = pathname.match(/^\/([^/]+)\/admin(\/.*)?$/);
  // 서버에서 로그인 상태를 읽는 다른 페이지 — 세션 갱신만 (이동은 각 페이지가 정한다)
  // 여기서 갱신해 두지 않으면 서버 컴포넌트가 만료된 토큰을 갱신하고도 쿠키에 저장하지 못해, 브라우저에 이미 쓴 갱신 토큰이 남는다.
  // 그 토큰이 나중(10초 뒤)에 다시 쓰이면 Supabase가 '도난된 토큰'으로 보고 세션을 끊어 로그인이 풀린다.
  const refreshOnly = /^\/(login|setup|plan|announcements|admin)(\/.*)?$/.test(pathname);
  // 그 밖의 공개 페이지/API는 세션 조회를 아예 생략한다 — Workers CPU 시간 절약
  if (!slugMatch && !refreshOnly) {
    return NextResponse.next({ request });
  }

  let supabaseResponse = NextResponse.next({ request });

  const supabase = createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
    {
      cookies: {
        getAll() {
          return request.cookies.getAll();
        },
        setAll(cookiesToSet) {
          cookiesToSet.forEach(({ name, value }) =>
            request.cookies.set(name, value)
          );
          supabaseResponse = NextResponse.next({ request });
          cookiesToSet.forEach(({ name, value, options }) =>
            supabaseResponse.cookies.set(name, value, options)
          );
        },
      },
    }
  );

  if (!slugMatch) {
    // 갱신만 — getSession은 쿠키만 읽고, 토큰이 만료됐을 때만 Supabase에 갱신 요청을 1번 보낸다 (평소엔 네트워크 요청 없음)
    // 로그인 판단은 각 페이지가 따로 한다
    await supabase.auth.getSession();
    return supabaseResponse;
  }

  // 로그인 확인 — getClaims는 토큰 서명을 서버 안에서 확인한다 (공개키 방식이라 인증 서버 왕복 없음, 만료됐으면 갱신은 똑같이 한다)
  // 실제 권한(내 매장인지 등)은 각 페이지·API가 다시 확인한다
  const { data: claimsData, error: claimsError } = await supabase.auth.getClaims();
  const user = claimsData?.claims?.sub ? { id: claimsData.claims.sub } : null;

  // Supabase 연결이 잠깐 안 될 때(공개키 받기·토큰 갱신 실패 — 배포 직후 새 서버에서 잘 생긴다)는
  // 로그인이 살아 있어도 확인을 못 한 것이라 로그인 화면으로 보내지 않고 그대로 통과시킨다.
  // 가짜·만료·서명 오류 토큰은 이 오류가 아니라 지금처럼 막히고, 각 페이지가 로그인을 다시 확인한다.
  if (!user && isAuthRetryableFetchError(claimsError)) {
    return supabaseResponse;
  }

  const slug = slugMatch[1];
  const isLoginPage = pathname === `/${slug}/admin`;

  // 리다이렉트 응답에도 방금 갱신한 로그인 쿠키를 옮겨 담는다 — 빠뜨리면 이미 쓴 갱신 토큰이 브라우저에 남아
  // 나중에 다시 쓰일 때 Supabase가 '도난된 토큰'으로 보고 세션을 끊는다
  const redirectTo = (path: string) => {
    const redirectUrl = request.nextUrl.clone();
    redirectUrl.pathname = path;
    const res = NextResponse.redirect(redirectUrl);
    supabaseResponse.cookies.getAll().forEach((c) => res.cookies.set(c));
    return res;
  };

  if (!isLoginPage && !user) {
    // 미인증 사용자가 보호된 페이지 접근 → 로그인으로
    return redirectTo(`/${slug}/admin`);
  }
  // 정지 안내(?suspended=1)로 온 경우는 보내지 않는다 — 대시보드가 정지 계정을 이 화면으로 보냈는데
  // 아직 남은 로그인 쿠키 때문에 다시 대시보드로 보내면 둘 사이를 끝없이 오간다 (쿠키는 이 화면이 지운다)
  if (isLoginPage && user && !request.nextUrl.searchParams.has("suspended")) {
    // 이미 로그인된 사용자가 로그인 페이지 접근 → 대시보드로
    return redirectTo(`/${slug}/admin/dashboard`);
  }
  return supabaseResponse;
}
