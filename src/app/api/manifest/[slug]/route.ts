import { NextResponse } from "next/server";

// 사장님 화면 앱 설정(웹 앱 매니페스트) — 휴대폰 '홈 화면에 추가' 때 쓰인다
// 매장마다 시작 화면이 달라 매장 주소별로 만든다 (사장님 화면 /[slug]/admin 에서만 연결 — 손님 메뉴판에는 걸지 않음)
// 로그인 전이면 시작 화면(대시보드)에서 로그인 화면으로 넘어간다
export async function GET(_req: Request, { params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  if (!/^[a-z0-9-]+$/.test(slug)) return NextResponse.json({ error: "Not found" }, { status: 404 });

  const base = `/${slug}/admin`;
  const manifest = {
    id: base,
    name: "Flo.Aide 사장님",
    short_name: "Flo.Aide",
    description: "꽃집 예약·주문 관리",
    lang: "ko",
    start_url: `${base}/dashboard`,
    scope: `${base}`,
    display: "standalone",
    background_color: "#f3f4f6",
    theme_color: "#ffffff",
    icons: [
      { src: "/pwa/icon-192.png", sizes: "192x192", type: "image/png", purpose: "any" },
      { src: "/pwa/icon-512.png", sizes: "512x512", type: "image/png", purpose: "any" },
      { src: "/pwa/icon-maskable-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
    ],
  };

  return new NextResponse(JSON.stringify(manifest), {
    headers: {
      "Content-Type": "application/manifest+json; charset=utf-8",
      "Cache-Control": "public, max-age=3600",
    },
  });
}
