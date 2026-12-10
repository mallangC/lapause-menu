"use client";

import { useEffect, useState } from "react";

// 내 정보 > 알림 받기 — '이 휴대폰으로 알림 받기' (웹 푸시, 무료)
// 휴대폰마다 따로 켠다 — PC에서는 스위치 대신 휴대폰에서 켜는 방법만 안내한다
// 아이폰은 사파리에서 '홈 화면에 추가'한 뒤 그 아이콘으로 연 화면에서만 켤 수 있다 (iOS 16.4 이상)

type State = "loading" | "pc" | "unsupported" | "ios-browser" | "denied" | "off" | "on";

const urlB64ToUint8Array = (s: string) => {
  const b64 = (s + "===".slice((s.length + 3) % 4)).replace(/-/g, "+").replace(/_/g, "/");
  const bin = atob(b64);
  return Uint8Array.from(bin, (c) => c.charCodeAt(0));
};

const isIos = () => /iPhone|iPad|iPod/.test(navigator.userAgent) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
/** 휴대폰·태블릿 (PC 웹이면 false) */
export const isMobileDevice = () => isIos() || /Android|Mobi/i.test(navigator.userAgent);
const isStandalone = () =>
  window.matchMedia("(display-mode: standalone)").matches || (navigator as Navigator & { standalone?: boolean }).standalone === true;

type Audience = "owner" | "operator";
/** 받는 사람마다 다른 말 — 사장님: 새 예약 · 운영자: 판매 신청 */
const COPY: Record<Audience, { what: string; screen: string; path: string }> = {
  owner: { what: "새 예약 접수, 링크결제 완료, 손님 문의가 있으면", screen: "Flo.Aide 사장님 화면", path: "내 정보 → 휴대폰 알림 받기" },
  operator: { what: "판매 신청이 접수되면", screen: "Flo.Aide 운영자 화면", path: "내 정보 → 휴대폰 알림 받기" },
};

/** 사장님은 companyId, 운영자는 audience="operator" */
export default function PushNotifySetting({ companyId, audience = "owner" }: { companyId?: string; audience?: Audience }) {
  const copy = COPY[audience];
  const [state, setState] = useState<State>("loading");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    (async () => {
      if (!isMobileDevice()) { setState("pc"); return; }
      const supported = "serviceWorker" in navigator && "PushManager" in window && "Notification" in window;
      if (!supported) {
        // 아이폰 사파리(홈 화면에 추가 전)는 알림 기능 자체가 없다고 나온다
        setState(isIos() && !isStandalone() ? "ios-browser" : "unsupported");
        return;
      }
      if (Notification.permission === "denied") { setState("denied"); return; }
      try {
        const reg = await navigator.serviceWorker.register("/sw.js");
        const sub = await reg.pushManager.getSubscription();
        setState(sub && Notification.permission === "granted" ? "on" : "off");
      } catch {
        setState("unsupported");
      }
    })();
  }, []);

  const enable = async () => {
    setSaving(true);
    setError(null);
    try {
      const permission = await Notification.requestPermission();
      if (permission !== "granted") { setState(permission === "denied" ? "denied" : "off"); return; }
      const keyRes = await fetch("/api/push/subscribe");
      if (!keyRes.ok) throw new Error("key");
      const { publicKey } = await keyRes.json();
      const reg = await navigator.serviceWorker.register("/sw.js");
      await navigator.serviceWorker.ready;
      const sub = (await reg.pushManager.getSubscription()) ?? (await reg.pushManager.subscribe({
        userVisibleOnly: true,
        applicationServerKey: urlB64ToUint8Array(publicKey),
      }));
      const res = await fetch("/api/push/subscribe", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(audience === "operator" ? { audience, subscription: sub.toJSON() } : { companyId, subscription: sub.toJSON() }),
      });
      if (!res.ok) throw new Error("save");
      setState("on");
    } catch {
      setError("활성화하지 못했어요. 다시 시도해 주세요.");
    } finally {
      setSaving(false);
    }
  };

  const disable = async () => {
    setSaving(true);
    setError(null);
    try {
      const reg = await navigator.serviceWorker.getRegistration("/sw.js");
      const sub = await reg?.pushManager.getSubscription();
      if (sub) {
        await fetch("/api/push/subscribe", {
          method: "DELETE",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ endpoint: sub.endpoint }),
        });
        await sub.unsubscribe();
      }
      setState("off");
    } catch {
      setError("비활성화하지 못했어요. 다시 시도해 주세요.");
    } finally {
      setSaving(false);
    }
  };

  if (state === "loading") return null;
  if (state === "pc") return <PushPhoneGuide audience={audience} />;

  const on = state === "on";
  const canToggle = state === "on" || state === "off";

  return (
    <div className="py-3">
      <div className="flex items-center justify-between gap-3">
        <div className="min-w-0">
          <p className="text-sm text-gray-800">이 휴대폰으로 알림 받기 <span className="text-xs text-gold-600">무료</span></p>
          <p className="text-xs text-gray-400 mt-0.5 break-keep">{copy.what} 이 휴대폰으로 바로 알려 드려요.</p>
        </div>
        {canToggle && (
          <button
            type="button"
            role="switch"
            aria-checked={on}
            aria-label="이 휴대폰으로 알림 받기"
            onClick={on ? disable : enable}
            disabled={saving}
            className={`shrink-0 w-12 h-6 rounded-full transition-colors relative disabled:opacity-50 ${on ? "bg-gold-500" : "bg-gray-200"}`}
          >
            <span className={`absolute top-0.5 w-5 h-5 bg-white rounded-full shadow transition-all ${on ? "left-6" : "left-0.5"}`} />
          </button>
        )}
      </div>

      {state === "ios-browser" && (
        <div className="mt-2 rounded-xl bg-gray-50 px-3 py-2.5 text-xs text-gray-600 break-keep leading-relaxed">
          아이폰은 <b className="font-medium text-gray-800">홈 화면에 추가</b>한 뒤 그 아이콘으로 열어야 알림을 받을 수 있어요.
          <br />사파리 아래쪽 <b className="font-medium text-gray-800">공유 버튼</b> → <b className="font-medium text-gray-800">홈 화면에 추가</b> → 홈 화면의 Flo.Aide 아이콘으로 열고 여기서 다시 활성화해 주세요.
        </div>
      )}
      {state === "denied" && (
        <p className="mt-2 text-xs text-amber-600 break-keep">
          이 기기에서 알림이 차단돼 있어요. 휴대폰 설정(또는 브라우저 설정)에서 Flo.Aide 알림을 허용한 뒤 다시 열어 주세요.
        </p>
      )}
      {state === "unsupported" && (
        <p className="mt-2 text-xs text-gray-400 break-keep">이 브라우저는 알림을 지원하지 않아요. 크롬이나 사파리 최신 버전에서 열어 주세요.</p>
      )}
      {error && <p className="mt-2 text-xs text-red-500">{error}</p>}
    </div>
  );
}

/** PC 웹 — 스위치 대신 휴대폰에서 켜는 방법 (미리보기에서도 같이 쓴다) */
export function PushPhoneGuide({ audience = "owner" }: { audience?: Audience }) {
  const copy = COPY[audience];
  const b = "font-medium text-gray-800";
  return (
    <div className="py-3">
      <p className="text-xs text-gray-500 break-keep">{copy.what} 휴대폰으로 바로 알려 드려요 <span className="text-gold-600">(무료)</span>. 휴대폰에서 한 번만 설정하면 돼요.</p>
      <div className="mt-2.5 grid gap-2 sm:grid-cols-2">
        <div className="rounded-xl bg-gray-50 px-3 py-2.5 text-xs text-gray-600 break-keep leading-relaxed">
          <p className={`${b} mb-1`}>아이폰</p>
          <ol className="list-decimal pl-4 space-y-0.5">
            <li><b className={b}>사파리</b>로 {copy.screen}에 로그인</li>
            <li>아래쪽 <b className={b}>공유 버튼</b> → <b className={b}>홈 화면에 추가</b></li>
            <li>홈 화면의 <b className={b}>Flo.Aide 아이콘</b>으로 열기</li>
            <li><b className={b}>{copy.path}</b>에서 활성화</li>
          </ol>
        </div>
        <div className="rounded-xl bg-gray-50 px-3 py-2.5 text-xs text-gray-600 break-keep leading-relaxed">
          <p className={`${b} mb-1`}>안드로이드</p>
          <ol className="list-decimal pl-4 space-y-0.5">
            <li><b className={b}>크롬</b>으로 {copy.screen}에 로그인</li>
            <li><b className={b}>{copy.path}</b>에서 활성화</li>
            <li>알림 허용을 물으면 <b className={b}>허용</b></li>
          </ol>
          <p className="mt-1 text-gray-400">홈 화면에 추가해 두면 앱처럼 바로 열 수 있어요.</p>
        </div>
      </div>
      <p className="mt-2 text-xs text-gray-400 break-keep">설정하면 바로 확인 알림이 가요. 이후 {audience === "operator" ? "판매 신청이 접수될" : "새 예약이 접수될"} 때마다 휴대폰으로 알림이 가요.</p>
    </div>
  );
}
