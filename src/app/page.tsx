import type { Metadata } from "next";
import NewLanding from "./_landing/NewLanding";

// Flo.Aide 소개(첫 화면) — 제목·설명은 루트 레이아웃 것을 그대로 쓴다
export const metadata: Metadata = {
  alternates: { canonical: "/" },
};

export default function Page() {
  return <NewLanding />;
}
