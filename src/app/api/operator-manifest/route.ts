import { NextResponse } from "next/server";

// 운영자 화면 앱 설정(웹 앱 매니페스트) — 휴대폰 '홈 화면에 추가' 때 쓰인다 (/admin 에서만 연결)
// 로그인 전이면 시작 화면(운영자 대시보드)에서 로그인 화면으로 넘어간다
export async function GET() {
  const manifest = {
    id: "/admin",
    name: "Flo.Aide 운영자",
    short_name: "Flo.Aide 운영",
    description: "Flo.Aide 운영자 대시보드",
    lang: "ko",
    start_url: "/admin/dashboard",
    scope: "/admin",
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
