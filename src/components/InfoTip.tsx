"use client";

import { useEffect, useRef, useState } from "react";

/** 설명 (i) 아이콘 — 대시보드 모든 (i)가 같은 모양 (배송비 설정 아이콘) */
export function InfoIcon({ active = false }: { active?: boolean }) {
  return (
    <svg xmlns="http://www.w3.org/2000/svg" className={`w-3.5 h-3.5 transition-colors ${active ? "text-gray-600" : "text-gray-400 hover:text-gray-600"}`} fill="none" viewBox="0 0 24 24" strokeWidth={2} stroke="currentColor" aria-hidden>
      <path strokeLinecap="round" strokeLinejoin="round" d="m11.25 11.25.041-.02a.75.75 0 0 1 1.063.852l-.708 2.836a.75.75 0 0 0 1.063.853l.041-.021M21 12a9 9 0 1 1-18 0 9 9 0 0 1 18 0Zm-9-3.75h.008v.008H12V8.25Z" />
    </svg>
  );
}

// 제목 옆 작은 (i) — 누르면 설명 말풍선이 열리고, 바깥을 누르거나 다시 누르면 닫힌다
// align="right" — 줄 오른쪽 끝에 둔 (i)는 말풍선을 왼쪽으로 펼쳐 화면 밖으로 잘리지 않게
export default function InfoTip({ label, children, align = "left" }: { label: string; children: React.ReactNode; align?: "left" | "right" }) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLSpanElement>(null);
  useEffect(() => {
    if (!open) return;
    const close = (e: PointerEvent) => {
      if (!ref.current?.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener("pointerdown", close);
    return () => document.removeEventListener("pointerdown", close);
  }, [open]);

  return (
    <span ref={ref} className="relative inline-flex">
      <button type="button" onClick={() => setOpen((v) => !v)} aria-label={label} aria-expanded={open} className="flex">
        <InfoIcon active={open} />
      </button>
      {open && (
        <span
          role="tooltip"
          className={`absolute ${align === "right" ? "-right-2" : "-left-2"} top-full mt-2 z-20 w-max max-w-[240px] rounded-xl bg-gray-900 text-white text-xs leading-relaxed px-3 py-2.5 shadow-lg`}
        >
          {children}
        </span>
      )}
    </span>
  );
}
