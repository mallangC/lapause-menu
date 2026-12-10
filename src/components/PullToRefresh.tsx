"use client";

import { useEffect, useRef, useState } from "react";
import { hasAnyUnsaved } from "@/components/admin/useDirty";

// 당겨서 새로고침 — 홈 화면에 추가해 앱처럼 쓸 때만 (브라우저는 자체 기능이 있다)
// 맨 위에서 아래로 당겼다 놓으면 새로고침 (저장하지 않은 설정이 있으면 먼저 묻는다). 팝업·창(position: fixed) 안이나 안쪽 스크롤이 내려가 있는 곳에서는 동작하지 않는다
const THRESHOLD = 70; // 이만큼(px, 화면에 보이는 거리) 당기면 새로고침
const MAX = 100;

function isStandalone() {
  return window.matchMedia("(display-mode: standalone)").matches || (navigator as Navigator & { standalone?: boolean }).standalone === true;
}

// 손가락을 댄 곳이 팝업 안이거나, 위로 더 올릴 수 있는 안쪽 스크롤 안이면 새로고침하지 않는다
function blockedTarget(el: Element | null) {
  for (let n = el; n && n !== document.body; n = n.parentElement) {
    const cs = getComputedStyle(n);
    if (cs.position === "fixed") return true;
    if (/(auto|scroll)/.test(cs.overflowY) && n.scrollTop > 0) return true;
  }
  return false;
}

export default function PullToRefresh() {
  const [pull, setPull] = useState(0);
  const [refreshing, setRefreshing] = useState(false);
  const start = useRef<{ y: number; x: number } | null>(null);
  const pullRef = useRef(0);

  useEffect(() => {
    if (!isStandalone()) return;
    const onStart = (e: TouchEvent) => {
      if (e.touches.length !== 1 || window.scrollY > 0 || blockedTarget(e.target as Element)) { start.current = null; return; }
      start.current = { y: e.touches[0].clientY, x: e.touches[0].clientX };
    };
    const onMove = (e: TouchEvent) => {
      if (!start.current) return;
      const dy = e.touches[0].clientY - start.current.y;
      const dx = Math.abs(e.touches[0].clientX - start.current.x);
      // 위로 밀거나, 옆으로 미는 동작(탭 줄 넘기기 등)이면 취소
      if (dy <= 0 || dx > dy || window.scrollY > 0) {
        start.current = null;
        pullRef.current = 0;
        setPull(0);
        return;
      }
      const d = Math.min(MAX, dy * 0.5);
      pullRef.current = d;
      setPull(d);
    };
    const onEnd = () => {
      if (!start.current) return;
      start.current = null;
      // 저장하지 않은 설정이 있으면 한 번 묻는다 (휴대폰 앱에서는 브라우저의 '나가기 확인'이 뜨지 않는다)
      if (pullRef.current >= THRESHOLD && (!hasAnyUnsaved() || window.confirm("저장하지 않은 내용이 있어요. 새로고침할까요?\n(바꾼 내용은 사라져요)"))) {
        setRefreshing(true);
        setPull(THRESHOLD);
        window.location.reload();
      } else {
        setPull(0);
      }
      pullRef.current = 0;
    };
    window.addEventListener("touchstart", onStart, { passive: true });
    window.addEventListener("touchmove", onMove, { passive: true });
    window.addEventListener("touchend", onEnd);
    window.addEventListener("touchcancel", onEnd);
    return () => {
      window.removeEventListener("touchstart", onStart);
      window.removeEventListener("touchmove", onMove);
      window.removeEventListener("touchend", onEnd);
      window.removeEventListener("touchcancel", onEnd);
    };
  }, []);

  if (pull <= 0 && !refreshing) return null;
  const ready = pull >= THRESHOLD;
  return (
    <div
      className="fixed left-1/2 z-[100] pointer-events-none"
      style={{ top: `calc(env(safe-area-inset-top) + ${pull - 36}px)`, transform: "translateX(-50%)" }}
      aria-hidden
    >
      <div className="w-9 h-9 rounded-full bg-white shadow-md border border-gray-100 flex items-center justify-center">
        <svg
          xmlns="http://www.w3.org/2000/svg"
          className={`w-4 h-4 ${ready ? "text-gray-900" : "text-gray-400"} ${refreshing ? "animate-spin" : ""}`}
          style={refreshing ? undefined : { transform: `rotate(${(pull / THRESHOLD) * 270}deg)` }}
          fill="none"
          viewBox="0 0 24 24"
          strokeWidth={2.2}
          stroke="currentColor"
        >
          <path strokeLinecap="round" strokeLinejoin="round" d="M16.023 9.348h4.992v-.001M2.985 19.644v-4.992m0 0h4.992m-4.993 0 3.181 3.183a8.25 8.25 0 0 0 13.803-3.7M4.031 9.865a8.25 8.25 0 0 1 13.803-3.7l3.181 3.182m0-4.991v4.99" />
        </svg>
      </div>
    </div>
  );
}
