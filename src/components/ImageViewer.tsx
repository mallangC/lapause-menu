"use client";

import { useEffect, useRef } from "react";
import { createPortal } from "react-dom";

// 사진 크게 보기 — 검은 바탕 전체 화면, 사진은 잘리지 않게 통째로 (화면 캡처처럼 글씨가 있는 사진도 다 보이게)
// 좌우 넘기기: 화살표 버튼 · 손가락으로 밀기 · 키보드 ←→ / 닫기: ✕ · 바깥 누르기 · Esc
export default function ImageViewer({ urls, index, onIndex, onClose }: { urls: string[]; index: number; onIndex: (i: number) => void; onClose: () => void }) {
  const last = urls.length - 1;
  const go = (d: number) => onIndex(Math.min(last, Math.max(0, index + d)));
  // 손가락으로 밀기 — 시작점에서 40px 넘게 옆으로 움직이면 넘긴다
  const touchX = useRef<number | null>(null);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "ArrowLeft") go(-1);
      else if (e.key === "ArrowRight") go(1);
      else if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    // 뒤 화면이 같이 스크롤되지 않게
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      window.removeEventListener("keydown", onKey);
      document.body.style.overflow = prev;
    };
  });

  const arrow = "absolute top-1/2 -translate-y-1/2 w-10 h-10 rounded-full bg-white/15 hover:bg-white/25 text-white flex items-center justify-center";

  return createPortal(
    <div
      className="fixed inset-0 z-[80] bg-black/90 flex items-center justify-center select-none"
      onClick={onClose}
      onTouchStart={(e) => (touchX.current = e.touches[0].clientX)}
      onTouchEnd={(e) => {
        if (touchX.current == null) return;
        const dx = e.changedTouches[0].clientX - touchX.current;
        touchX.current = null;
        if (Math.abs(dx) > 40) go(dx < 0 ? 1 : -1);
      }}
      role="dialog"
      aria-label="사진 크게 보기"
    >
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        key={urls[index]}
        src={urls[index]}
        alt=""
        onClick={(e) => e.stopPropagation()}
        className="max-w-[94vw] max-h-[84vh] object-contain rounded-lg"
      />

      {/* 몇 번째 사진인지 */}
      {urls.length > 1 && (
        <p className="absolute top-4 left-1/2 -translate-x-1/2 text-sm text-white/80 tabular-nums">
          {index + 1} / {urls.length}
        </p>
      )}
      <button type="button" onClick={onClose} aria-label="닫기" className="absolute top-3 right-3 w-10 h-10 rounded-full text-white/90 hover:bg-white/15 flex items-center justify-center">
        <svg className="w-6 h-6" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
          <path strokeLinecap="round" strokeLinejoin="round" d="M6 18 18 6M6 6l12 12" />
        </svg>
      </button>
      {index > 0 && (
        <button type="button" onClick={(e) => { e.stopPropagation(); go(-1); }} aria-label="이전 사진" className={`${arrow} left-3`}>
          <svg className="w-6 h-6" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
            <path strokeLinecap="round" strokeLinejoin="round" d="M15.75 19.5 8.25 12l7.5-7.5" />
          </svg>
        </button>
      )}
      {index < last && (
        <button type="button" onClick={(e) => { e.stopPropagation(); go(1); }} aria-label="다음 사진" className={`${arrow} right-3`}>
          <svg className="w-6 h-6" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
            <path strokeLinecap="round" strokeLinejoin="round" d="m8.25 4.5 7.5 7.5-7.5 7.5" />
          </svg>
        </button>
      )}
    </div>,
    document.body
  );
}
