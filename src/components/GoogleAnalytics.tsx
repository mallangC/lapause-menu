"use client";

// 구글 태그 매니저(→ 구글 애널리틱스) — Flo.Aide 소개·가입 화면에서 사장님(가입 고민 중인 분)이 어디서 왔는지 본다
// · 매장 메뉴판(/매장주소/…)·사장님 관리 화면·운영자 화면에서는 꺼 둔다 (꽃집 손님·관리 화면은 기록하지 않음)
// · 태그 매니저 안의 구글 애널리틱스 태그는 태그 매니저 화면에서 설정한다 (G-… 측정 ID)
// · 화면 이동(페이지 이동 없이 바뀌는 주소)은 GA4 '향상된 측정'이 알아서 센다 — 꺼 둔 화면으로 가면 그동안은 보내지 않는다
import Script from "next/script";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";

/** 구글 태그 매니저 컨테이너 ID (공개 값) — 비어 있으면 아무것도 불러오지 않는다 */
export const GTM_ID = "GTM-MKPSJ5VZ";

/** 기록하는 화면 — 주소 첫 칸 (""는 첫 화면) */
const TRACKED = new Set(["", "signup", "setup", "login", "plan", "guide", "preview", "announcements", "notice", "privacy", "terms", "refund", "forgot-password", "reset-password"]);

// 운영자(우리) 방문은 빼기 — 브라우저에 표시를 남긴다 (IP는 휴대폰에서 계속 바뀌어 쓰지 않음)
// · 운영자 화면(/admin/dashboard — 운영자만 열린다)이 열린 브라우저는 그 뒤로 집계하지 않는다
// · 운영자 로그인을 안 하는 기기는 주소에 ?ga=off 를 붙여 한 번 들어오면 빠진다 (?ga=on 으로 다시 켠다)
const OPT_OUT_KEY = "flo_ga_off";
function optedOut(pathname: string): boolean {
  try {
    const q = new URLSearchParams(window.location.search).get("ga");
    if (q === "on") localStorage.removeItem(OPT_OUT_KEY);
    if (q === "off" || pathname.startsWith("/admin/dashboard")) localStorage.setItem(OPT_OUT_KEY, "1");
    return localStorage.getItem(OPT_OUT_KEY) === "1";
  } catch {
    return false;
  }
}

function tracked(pathname: string) {
  // 미리보기 안의 사장님 화면 예시도 소개 화면이라 센다 (/preview/owner …)
  return TRACKED.has(pathname.split("/")[1] ?? "");
}

declare global {
  interface Window {
    dataLayer?: Record<string, unknown>[];
    google_tag_manager?: Record<string, unknown>;
  }
}

/** 꺼 둔 화면에서는 구글 애널리틱스 보내기를 멈춘다 — 태그 매니저가 불러 둔 G-… 측정 ID마다 */
function setAnalyticsDisabled(disabled: boolean) {
  const w = window as unknown as Record<string, unknown>;
  for (const id of Object.keys(window.google_tag_manager ?? {})) {
    if (id.startsWith("G-")) w[`ga-disable-${id}`] = disabled;
  }
}

/** 이벤트 보내기 (가입·매장 등록 등) — 태그 매니저의 '맞춤 이벤트' 트리거로 받는다
 *  보낸 뒤 꺼 둔 화면(사장님 관리 화면)으로 바로 넘어가면 못 보낼 수 있어 — 처리될 때까지(최대 0.8초) 기다린다 */
export function gaEvent(name: string, params?: Record<string, unknown>): Promise<void> {
  if (!GTM_ID || typeof window === "undefined" || !window.google_tag_manager) return Promise.resolve();
  return new Promise((resolve) => {
    let finished = false;
    const done = () => { if (!finished) { finished = true; resolve(); } };
    setTimeout(done, 800);
    window.dataLayer!.push({ event: name, ...params, eventCallback: done, eventTimeout: 800 });
  });
}

export default function GoogleAnalytics() {
  const pathname = usePathname() ?? "/";
  const pageOn = tracked(pathname);
  // 한 번 기록하는 화면에 들어오면 불러 둔다 (그 뒤 꺼 둔 화면으로 가면 보내기만 멈춘다)
  // 처음 그릴 때는 불러오지 않고, 브라우저에서 운영자 표시를 확인한 뒤에 정한다
  const [load, setLoad] = useState(false);
  useEffect(() => {
    if (!GTM_ID) return;
    const on = pageOn && !optedOut(pathname);
    if (on) setLoad(true);
    setAnalyticsDisabled(!on);
  }, [pageOn, pathname]);

  if (!GTM_ID || !load) return null;
  return (
    <Script id="gtm" strategy="afterInteractive">
      {`(function(w,d,s,l,i){w[l]=w[l]||[];w[l].push({'gtm.start':new Date().getTime(),event:'gtm.js'});var f=d.getElementsByTagName(s)[0],j=d.createElement(s),dl=l!='dataLayer'?'&l='+l:'';j.async=true;j.src='https://www.googletagmanager.com/gtm.js?id='+i+dl;f.parentNode.insertBefore(j,f);})(window,document,'script','dataLayer','${GTM_ID}');`}
    </Script>
  );
}
