"use client";

import { hasEverSubscribed, isActivePlan } from "@/lib/subscriptionAccess";
import { useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { createClient } from "@/lib/supabase/client";
import SocialLoginButtons from "@/components/SocialLoginButtons";
import FloAideFooter from "@/components/FloAideFooter";

export default function RootLoginForm() {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const router = useRouter();
  const supabase = createClient();

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setLoading(true);

    const { data: authData, error: authError } = await supabase.auth.signInWithPassword({
      email,
      password,
    });

    // 메일 인증 전 계정은 Supabase가 로그인 단계에서 email_not_confirmed 로 막는다 — 비밀번호 오류와 구분해 안내
    if (authError?.code === "email_not_confirmed") {
      setError("이메일 인증이 완료되지 않았습니다. 메일함에서 인증 링크를 확인해주세요.");
      setLoading(false);
      return;
    }

    if (authError || !authData.user) {
      setError("이메일 또는 비밀번호가 올바르지 않습니다.");
      setLoading(false);
      return;
    }

    // 이메일 인증 여부 확인
    if (!authData.user.email_confirmed_at) {
      await supabase.auth.signOut();
      setError("이메일 인증이 완료되지 않았습니다. 메일함에서 인증 링크를 확인해주세요.");
      setLoading(false);
      return;
    }

    // 정지 여부 + role 체크
    const { data: profile } = await supabase
      .from("profiles")
      .select("role, is_suspended, suspend_reason")
      .eq("user_id", authData.user.id)
      .single();

    if (profile?.is_suspended) {
      await supabase.auth.signOut();
      setError(`${profile.suspend_reason ?? "정책 위반"}으로 계정이 정지되었습니다. 문의: contact@flo-aide.com`);
      setLoading(false);
      return;
    }

    if (profile?.role === "operator") {
      router.push("/admin/dashboard");
      return;
    }

    // 로그인한 사용자의 회사 slug 조회
    const { data: company } = await supabase
      .from("companies")
      .select("slug, subscription:company_subscriptions(plan, trial_ends_at)")
      .eq("owner_id", authData.user.id)
      .single();

    // 매장이 아직 없으면(신규 가입) 매장 정보 입력으로 — 입력을 마치면 카드 없이 무료 체험이 시작된다.
    if (!company) {
      router.push("/setup");
      return;
    }

    const sub = (Array.isArray(company.subscription) ? company.subscription[0] : company.subscription) as { plan?: string; trial_ends_at?: string | null } | null;
    // 구독 중이거나 구독한 적 있으면 대시보드 (구독이 끝났으면 거기서 보기 전용), 매장 정보를 아직 입력하지 않았으면 매장 정보 입력
    if (!isActivePlan(sub?.plan) && !hasEverSubscribed(company.slug, sub?.trial_ends_at)) {
      router.push("/setup");
      return;
    }

    router.push(`/${company.slug}/admin/dashboard`);
  };

  return (
    <div className="space-y-4">
      {error && (
        <div className="p-3 bg-red-50 border border-red-200 rounded-lg text-red-600 text-sm">
          {error}
        </div>
      )}

      {/* 소셜 로그인 */}
      <SocialLoginButtons from="/login" />

      <div className="flex items-center gap-2">
        <div className="flex-1 h-px bg-gray-200" />
        <span className="text-xs text-gray-400">또는</span>
        <div className="flex-1 h-px bg-gray-200" />
      </div>

      {/* 이메일 로그인 */}
      <form onSubmit={handleSubmit} className="space-y-3">
        <input
          type="email"
          required
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          placeholder="이메일"
          className="w-full border border-gray-300 rounded-lg px-3 py-2.5 text-sm bg-white focus:outline-none focus:border-gray-500"
        />
        <input
          type="password"
          required
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          placeholder="비밀번호"
          className="w-full border border-gray-300 rounded-lg px-3 py-2.5 text-sm bg-white focus:outline-none focus:border-gray-500"
        />
        <button
          type="submit"
          disabled={loading}
          className="w-full bg-gold-500 text-white py-2.5 rounded-lg text-sm font-medium hover:bg-gold-600 disabled:opacity-50 transition-colors"
        >
          {loading ? "로그인 중..." : "로그인"}
        </button>
      </form>

      <div className="flex items-center justify-center gap-3 text-xs">
        <Link href="/forgot-password" className="text-gray-400 hover:text-gray-600 transition-colors underline underline-offset-2">
          비밀번호를 잊으셨나요?
        </Link>
        <span className="text-gray-200">·</span>
        <Link href="/signup" className="text-gray-400 hover:text-gray-600 transition-colors underline underline-offset-2">
          이메일로 회원가입
        </Link>
      </div>

      <div className="flex items-center justify-center gap-3 pt-1">
        <Link href="/terms" className="text-xs text-gray-400 hover:text-gray-600 transition-colors">이용약관</Link>
        <span className="text-gray-200 text-xs">·</span>
        <Link href="/privacy" className="text-xs text-gray-400 hover:text-gray-600 transition-colors">개인정보처리방침</Link>
      </div>

      <FloAideFooter />
    </div>
  );
}
