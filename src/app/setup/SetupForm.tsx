"use client";

import { useState, useRef, useEffect } from "react";
import { useRouter } from "next/navigation";
import Image from "next/image";
import { createClient } from "@/lib/supabase/client";
import { resizeToWebp } from "@/lib/imageThumb";
import { RESERVED_SLUGS } from "@/lib/constants";
import { gaEvent } from "@/components/GoogleAnalytics";

type SlugStatus = "idle" | "checking" | "available" | "taken" | "reserved";

interface Props {
  initialOwnerName?: string;
  initialOwnerPhone?: string;
  initialCompanyName?: string;
  initialSlug?: string;
  initialLogoUrl?: string | null;
  /** /setup/preview — 가입 없이 화면만 보기: 로고는 내 브라우저에서만 보이고, 저장·로그아웃은 하지 않는다 */
  previewMode?: boolean;
}

export default function SetupForm({ initialOwnerName = "", initialOwnerPhone = "", initialCompanyName = "", initialSlug = "", initialLogoUrl = null, previewMode = false }: Props) {
  const [ownerName, setOwnerName] = useState(initialOwnerName);
  const [ownerPhone, setOwnerPhone] = useState(initialOwnerPhone);
  const [name, setName] = useState(initialCompanyName);
  const [slug, setSlug] = useState(initialSlug);
  const [slugStatus, setSlugStatus] = useState<SlugStatus>(initialSlug ? "available" : "idle");
  const [logoUrl, setLogoUrl] = useState<string | null>(initialLogoUrl);
  const [uploading, setUploading] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [previewDone, setPreviewDone] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const router = useRouter();
  const supabase = createClient();

  useEffect(() => {
    if (!slug) { setSlugStatus("idle"); return; }
    // 기존 slug와 동일하면 체크 불필요
    if (slug === initialSlug) { setSlugStatus("available"); return; }
    if (RESERVED_SLUGS.has(slug)) { setSlugStatus("reserved"); return; }
    setSlugStatus("checking");
    const timer = setTimeout(async () => {
      // 다른 매장이 쓰는 주소와 예전에 쓰던 옛 주소(주소를 바꾼 매장)는 쓸 수 없다 — 서버에서 함께 확인
      const res = await fetch(`/api/company/slug?check=${encodeURIComponent(slug)}`).catch(() => null);
      const data = res?.ok ? await res.json().catch(() => null) : null;
      setSlugStatus(!data ? "available" : data.available ? "available" : data.reason === "format" && RESERVED_SLUGS.has(slug) ? "reserved" : "taken");
    }, 500);
    return () => clearTimeout(timer);
  }, [slug]);

  const formatPhone = (digits: string) => {
    if (digits.length <= 3) return digits;
    if (digits.length <= 7) return `${digits.slice(0, 3)}-${digits.slice(3)}`;
    return `${digits.slice(0, 3)}-${digits.slice(3, 7)}-${digits.slice(7)}`;
  };

  const handleNameChange = (value: string) => {
    setName(value);
  };

  // 고른 로고는 브라우저에만 담아 둔다 (미리보기 주소 blob: → 줄인 사진) — [시작하기]를 눌러야 올라간다
  const pendingLogo = useRef<{ url: string; blob: Blob; ext: string; type: string } | null>(null);

  const handleLogoUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (previewMode) { setLogoUrl(URL.createObjectURL(file)); return; }
    setUploading(true);

    // 로고는 작게 보이므로 긴 변 512px WebP로 줄여서 저장 (투명 배경 유지, 사진은 Supabase에서 바로 받는다)
    let upload: Blob = file;
    try {
      upload = await resizeToWebp(file, 512, 0.9);
    } catch {
      /* 줄이지 못하면 원본 그대로 */
    }
    if (pendingLogo.current) URL.revokeObjectURL(pendingLogo.current.url);
    const url = URL.createObjectURL(upload);
    pendingLogo.current = { url, blob: upload, ext: upload === file ? file.name.split(".").pop() || "png" : "webp", type: upload === file ? file.type : "image/webp" };
    setLogoUrl(url);
    setUploading(false);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    if (!slug) {
      setError("URL 슬러그를 입력해 주세요.");
      return;
    }

    if (slugStatus === "reserved") {
      setError("사이트에서 쓰는 주소라 사용할 수 없습니다. 다른 슬러그를 입력해 주세요.");
      return;
    }

    if (slugStatus === "taken") {
      setError("이미 사용 중인 URL입니다. 다른 슬러그를 입력해 주세요.");
      return;
    }

    if (!/^010\d{8}$/.test(ownerPhone)) {
      setError("010으로 시작하는 11자리 숫자를 입력해주세요.");
      return;
    }

    if (previewMode) { setPreviewDone(true); return; }

    setLoading(true);

    const { data: { user } } = await supabase.auth.getUser();
    if (!user) { router.push("/"); return; }

    // 고른 로고 — 이제 올리고 진짜 주소로 바꾼다
    let finalLogo = logoUrl;
    if (logoUrl && pendingLogo.current?.url === logoUrl) {
      const p = pendingLogo.current;
      const path = `logos/${Date.now()}.${p.ext}`;
      const { error: uploadError } = await supabase.storage.from("product_menu").upload(path, p.blob, { upsert: false, contentType: p.type });
      if (uploadError) {
        setError("로고 업로드 실패: " + uploadError.message);
        setLoading(false);
        return;
      }
      finalLogo = supabase.storage.from("product_menu").getPublicUrl(path).data.publicUrl;
      URL.revokeObjectURL(p.url);
      pendingLogo.current = null;
      setLogoUrl(finalLogo);
    }

    // 매장 이름·주소·로고 저장 + 카드 없는 무료 체험 시작 — 체험 전에는 DB가 사장님 키로 매장 수정을 막아 서버에서 처리한다
    // (무료 체험은 한 번도 체험하지 않은 매장만 시작되고, 이미 체험·구독했으면 서버가 그냥 넘어간다)
    const companyRes = await fetch("/api/setup/company", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ name, slug, logoUrl: finalLogo }),
    }).catch(() => null);
    const companyData = (await companyRes?.json().catch(() => null)) as { error?: string; wasPending?: boolean } | null;
    if (!companyRes?.ok) {
      setError(companyData?.error ?? "매장 정보를 저장하지 못했어요. 다시 시도해 주세요.");
      setLoading(false);
      return;
    }
    const wasPending = !!companyData?.wasPending;

    const { error: profileError } = await supabase
      .from("profiles")
      .upsert({ user_id: user.id, email: user.email, name: ownerName, phone_number: ownerPhone, role: "admin" }, { onConflict: "user_id" });

    if (profileError) {
      setError("프로필 저장에 실패했습니다: " + profileError.message);
      setLoading(false);
      return;
    }

    // 구글 애널리틱스 — 처음 매장을 등록했을 때 (무료 체험 시작 · 이메일·구글·카카오 가입 모두)
    if (wasPending) await gaEvent("store_created");
    // 처음 설정이면 온보딩으로, 이미 설정돼 있던 매장이면 대시보드로
    router.push(wasPending ? `/${slug}/admin/onboarding` : `/${slug}/admin/dashboard`);
  };

  const handleSignOut = async () => {
    await supabase.auth.signOut();
    window.location.href = "/";
  };

  return (
    <form onSubmit={handleSubmit} className="space-y-5">
      {previewDone && (
        <div className="p-3 bg-emerald-50 border border-emerald-200 rounded-lg text-emerald-700 text-sm">
          입력 확인 통과 — 미리보기라 저장되지 않아요. (실제로는 여기서 온보딩 화면으로 넘어가요)
        </div>
      )}
      {error && (
        <div className="p-3 bg-red-50 border border-red-200 rounded-lg text-red-600 text-sm">
          {error}
        </div>
      )}

      {/* 가게 정보 먼저 — 사장님이 가장 쉽게 답하는 매장 이름부터 */}
      {/* 매장 이름 */}
      <div>
        <label className="block text-sm font-medium text-gray-800 mb-1">
          매장 이름 <span className="text-red-500">*</span>
        </label>
        <input
          type="text"
          required
          value={name}
          onChange={(e) => handleNameChange(e.target.value)}
          className="w-full border border-gray-300 rounded-lg px-3 py-2.5 text-sm bg-white focus:outline-none focus:border-gray-500"
          placeholder="플로에이드"
        />
      </div>

      {/* URL 슬러그 */}
      <div>
        <label className="block text-sm font-medium text-gray-800 mb-1">
          매장 주소 <span className="text-red-500">*</span>
        </label>
        {/* 매장 정보를 이미 입력한 매장은 여기서 못 바꾼다 — 대시보드 매장 정보에서 한 번 (/api/company/slug) */}
        {!initialSlug && <p className="text-xs text-gray-400 mb-2">나중에 한 번 바꿀 수 있어요.</p>}
        <div className="flex items-center gap-1">
          <span className="text-sm text-gray-500 shrink-0">flo-aide.com/</span>
          <input
            type="text"
            required
            readOnly={!!initialSlug}
            value={slug}
            onChange={(e) => setSlug(e.target.value.toLowerCase().replace(/[^a-z0-9-]/g, ""))}
            className={`flex-1 border border-gray-300 rounded-lg px-3 py-2.5 text-sm focus:outline-none focus:border-gray-500 ${initialSlug ? "bg-gray-100 text-gray-500" : "bg-white"}`}
            placeholder="myflower"
          />
        </div>
        <div className="mt-1 h-4">
          {slugStatus === "checking" && <p className="text-xs text-gray-400">확인 중...</p>}
          {slugStatus === "available" && <p className="text-xs text-emerald-600">사용 가능한 URL입니다.</p>}
          {slugStatus === "taken" && <p className="text-xs text-red-500">이미 사용 중인 URL입니다.</p>}
          {slugStatus === "reserved" && <p className="text-xs text-red-500">사이트에서 쓰는 주소라 사용할 수 없습니다.</p>}
          {slugStatus === "idle" && <p className="text-xs text-gray-400">영문 소문자, 숫자, 하이픈(-)만 사용 가능</p>}
        </div>
      </div>

      {/* 로고 */}
      <div>
        <label className="block text-sm font-medium text-gray-800 mb-2">로고 이미지 <span className="text-xs font-normal text-gray-400">· 나중에 올려도 돼요</span></label>
        {logoUrl ? (
          <div className="relative w-24 h-24 rounded-xl overflow-hidden border border-gray-300">
            <Image src={logoUrl} alt="로고" fill className="object-contain p-2" unoptimized={logoUrl.startsWith("blob:")} />
            <button
              type="button"
              onClick={() => { setLogoUrl(null); if (fileInputRef.current) fileInputRef.current.value = ""; }}
              className="absolute top-1 right-1 bg-black/50 text-white rounded-full w-5 h-5 flex items-center justify-center text-xs"
            >
              ✕
            </button>
          </div>
        ) : (
          <div
            onClick={() => fileInputRef.current?.click()}
            className="w-24 h-24 rounded-xl border-2 border-dashed border-gray-300 flex flex-col items-center justify-center cursor-pointer hover:border-gray-400 transition-colors text-gray-400 hover:text-gray-500"
          >
            {uploading ? <span className="text-xs">준비 중...</span> : (
              <><span className="text-2xl">+</span><span className="text-xs mt-1">로고</span></>
            )}
          </div>
        )}
        <input ref={fileInputRef} type="file" accept="image/*" onChange={handleLogoUpload} className="hidden" />
      </div>

      {/* 사장님 정보 — 가게 정보를 다 채운 뒤 마지막에 */}
      <div className="pt-5 border-t border-gray-100">
        <p className="text-xs font-medium text-gray-500 mb-3">사장님 정보</p>
        <div className="grid grid-cols-[2fr_3fr] gap-3">
          <div>
            <label className="block text-sm font-medium text-gray-800 mb-1">
              이름 <span className="text-red-500">*</span>
            </label>
            <input
              type="text"
              required
              value={ownerName}
              onChange={(e) => setOwnerName(e.target.value)}
              placeholder="홍길동"
              className="w-full border border-gray-300 rounded-lg px-3 py-2.5 text-sm bg-white focus:outline-none focus:border-gray-500"
            />
          </div>
          <div>
            <label className="block text-sm font-medium text-gray-800 mb-1">
              휴대폰 번호 <span className="text-red-500">*</span>
            </label>
            <input
              type="tel"
              required
              value={formatPhone(ownerPhone)}
              onChange={(e) => {
                const d = e.target.value.replace(/\D/g, "");
                if (d.length <= 11) setOwnerPhone(d);
              }}
              placeholder="010-0000-0000"
              className="w-full border border-gray-300 rounded-lg px-3 py-2.5 text-sm bg-white focus:outline-none focus:border-gray-500"
            />
          </div>
        </div>
        <p className="mt-2 text-xs text-gray-400">새 주문과 문의가 들어오면 휴대폰 번호로 알림톡을 보내 드려요.</p>
      </div>

      <button
        type="submit"
        disabled={loading || uploading || slugStatus === "taken" || slugStatus === "reserved" || slugStatus === "checking"}
        className="w-full bg-gold-500 text-white py-2.5 rounded-lg text-sm font-medium hover:bg-gold-600 disabled:opacity-50 transition-colors"
      >
        {loading ? "저장 중..." : "시작하기"}
      </button>

      {!previewMode && <div className="text-center">
        <button
          type="button"
          onClick={handleSignOut}
          className="text-xs text-gray-400 hover:text-gray-600 underline underline-offset-2 transition-colors"
        >
          로그아웃
        </button>
      </div>}
    </form>
  );
}
