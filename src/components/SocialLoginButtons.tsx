"use client";

import { useState } from "react";
import { createClient } from "@/lib/supabase/client";
import { setOAuthIntent } from "@/lib/oauthIntent";

// 구글·카카오 로그인 버튼 — 로그인(/login)·회원가입(/signup) 화면에서 같이 쓴다
// 처음 들어오는 계정이면 콜백에서 매장 정보 입력(/setup)으로 가서 그대로 가입이 된다
// from: 같은 이메일 계정이 이미 있을 때 안내 모달을 띄울 화면 (콜백이 ?account_exists= 로 돌려보냄)
export default function SocialLoginButtons({ from, verb = "계속하기" }: { from: "/login" | "/signup"; verb?: string }) {
  const [loading, setLoading] = useState<"google" | "kakao" | null>(null);
  const supabase = createClient();

  const start = async (provider: "google" | "kakao") => {
    setLoading(provider);
    setOAuthIntent({ mode: "login", provider, from });
    await supabase.auth.signInWithOAuth({
      provider,
      options: { redirectTo: `${window.location.origin}/auth/callback` },
    });
    setLoading(null);
  };

  return (
    <div className="space-y-2">
      <button
        type="button"
        onClick={() => start("google")}
        disabled={loading !== null}
        className="w-full flex items-center justify-center gap-2 border border-gray-300 rounded-lg py-2.5 text-sm font-medium text-gray-700 bg-white hover:bg-gray-50 disabled:opacity-50 transition-colors"
      >
        <svg className="w-4 h-4" viewBox="0 0 24 24">
          <path fill="#4285F4" d="M23.52 12.27c0-.79-.07-1.54-.2-2.27H12v4.29h6.47c-.28 1.5-1.13 2.77-2.41 3.62v3.01h3.86c2.26-2.09 3.6-5.17 3.6-8.65z" />
          <path fill="#34A853" d="M12 24c3.24 0 5.95-1.08 7.93-2.92l-3.86-3.01c-1.07.72-2.45 1.15-4.07 1.15-3.13 0-5.78-2.11-6.73-4.96H1.27v3.1C3.26 21.3 7.28 24 12 24z" />
          <path fill="#FBBC05" d="M5.27 14.26A7.44 7.44 0 0 1 4.85 12c0-.78.14-1.54.38-2.26v-3.1H1.27A11.96 11.96 0 0 0 0 12c0 1.94.46 3.77 1.27 5.36l4-3.1z" />
          <path fill="#EA4335" d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.28 0 3.26 2.7 1.27 6.64l4 3.1C6.22 6.87 8.87 4.75 12 4.75z" />
        </svg>
        {loading === "google" ? "연결 중..." : `Google로 ${verb}`}
      </button>
      <button
        type="button"
        onClick={() => start("kakao")}
        disabled={loading !== null}
        className="w-full flex items-center justify-center gap-2 rounded-lg py-2.5 text-sm font-medium text-black bg-[#FEE500] hover:bg-[#f5dc00] disabled:opacity-50 transition-colors"
      >
        <svg className="w-4 h-4" viewBox="0 0 24 24" fill="#000000">
          <path d="M12 3C6.48 3 2 6.58 2 11c0 2.86 1.87 5.37 4.69 6.8-.15.53-.96 3.32-.99 3.54 0 0-.02.17.09.24.11.07.24.02.24.02.32-.04 3.7-2.42 4.27-2.83.55.08 1.12.12 1.7.12 5.52 0 10-3.58 10-8S17.52 3 12 3z" />
        </svg>
        {loading === "kakao" ? "연결 중..." : `카카오로 ${verb}`}
      </button>
    </div>
  );
}
