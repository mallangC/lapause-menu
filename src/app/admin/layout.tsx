import type { Metadata, Viewport } from "next";
import PullToRefresh from "@/components/PullToRefresh";

// 운영자 화면 — 휴대폰 '홈 화면에 추가'로 앱처럼 쓰기 (PWA, 시작 화면 /admin/dashboard)
export const metadata: Metadata = {
  manifest: "/api/operator-manifest",
  appleWebApp: { capable: true, title: "Flo.Aide 운영", statusBarStyle: "default" },
  // icons를 여기서 정하면 상위의 브라우저 탭 아이콘(app/icon.png)이 덮여 사라진다 — 같은 그림(public/favicon.png)을 같이 넣는다
  icons: { icon: { url: "/favicon.png", type: "image/png" }, apple: "/pwa/apple-touch-icon.png" },
};

export const viewport: Viewport = { themeColor: "#ffffff" };

export default function OperatorLayout({ children }: { children: React.ReactNode }) {
  return (
    <>
      {/* 앱처럼 쓸 때 맨 위에서 당기면 새로고침 */}
      <PullToRefresh />
      {children}
    </>
  );
}
