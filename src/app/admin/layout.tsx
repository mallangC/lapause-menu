import type { Metadata, Viewport } from "next";

// 운영자 화면 — 휴대폰 '홈 화면에 추가'로 앱처럼 쓰기 (PWA, 시작 화면 /admin/dashboard)
export const metadata: Metadata = {
  manifest: "/api/operator-manifest",
  appleWebApp: { capable: true, title: "Flo.Aide 운영", statusBarStyle: "default" },
  icons: { apple: "/pwa/apple-touch-icon.png" },
};

export const viewport: Viewport = { themeColor: "#ffffff" };

export default function OperatorLayout({ children }: { children: React.ReactNode }) {
  return children;
}
