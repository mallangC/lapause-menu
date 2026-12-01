"use client";

import { useRouter } from "next/navigation";
import { useEffect, useState, useTransition } from "react";

// 운영자 대시보드 — 서버에서 받은 표 데이터(매장·결제 이력)를 페이지를 다시 열지 않고 새로 받는다
// 누르면 아이콘이 돌고, 다 받으면 '방금 갱신'을 잠깐 보여준다 (검색어·필터·탭은 그대로)
export default function RefreshButton({ className = "" }: { className?: string }) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [done, setDone] = useState(false);
  const [asked, setAsked] = useState(false);

  // 새로 받기가 끝나면 2초 동안 '방금 갱신'
  useEffect(() => {
    if (!asked || pending) return;
    setAsked(false);
    setDone(true);
    const t = setTimeout(() => setDone(false), 2000);
    return () => clearTimeout(t);
  }, [asked, pending]);

  return (
    <button
      type="button"
      onClick={() => {
        setDone(false);
        setAsked(true);
        startTransition(() => router.refresh());
      }}
      disabled={pending}
      aria-label="새로고침"
      title="새로고침"
      className={`shrink-0 inline-flex items-center justify-center gap-1.5 h-10 px-3 rounded-xl bg-white border border-gray-200 text-sm text-gray-500 hover:text-gray-800 hover:border-gray-300 disabled:opacity-60 transition-colors ${className}`}
    >
      <svg className={`w-4 h-4 ${pending ? "animate-spin" : ""}`} fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
        <path strokeLinecap="round" strokeLinejoin="round" d="M16.023 9.348h4.992v-.001M2.985 19.644v-4.992m0 0h4.992m-4.993 0 3.181 3.183a8.25 8.25 0 0 0 13.803-3.7M4.031 9.865a8.25 8.25 0 0 1 13.803-3.7l3.181 3.182m0-4.991v4.99" />
      </svg>
      <span className="hidden sm:inline">{pending ? "불러오는 중" : done ? "방금 갱신" : "새로고침"}</span>
    </button>
  );
}
