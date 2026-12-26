"use client";

import { useEffect, useState } from "react";
import { createPortal } from "react-dom";

// 매장 정보 탭 '메뉴 URL' — 매장 주소는 한 번 바꿀 수 있다 (/api/company/slug)
// 바꾸면 옛 주소로 들어와도 새 주소로 이어진다 (알림톡 주문 링크·QR·인스타 링크)

type Status = { canChange: boolean; changedAt: string | null; ready: boolean } | null;
type Check = "idle" | "checking" | "available" | "unavailable";

export default function SlugField({ slug }: { slug: string }) {
  const [status, setStatus] = useState<Status>(null);
  const [open, setOpen] = useState(false);

  useEffect(() => {
    let alive = true;
    fetch("/api/company/slug")
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => { if (alive && d) setStatus({ canChange: !!d.canChange, changedAt: d.changedAt ?? null, ready: !!d.ready }); })
      .catch(() => {});
    return () => { alive = false; };
  }, []);

  return (
    <div>
      <label className="block text-sm font-medium text-gray-700 mb-1">메뉴 URL</label>
      <div className="flex items-center gap-2">
        <div className="flex-1 min-w-0 flex items-center gap-1 px-3 py-2.5 border border-gray-200 rounded-lg bg-gray-100 text-sm text-gray-400">
          <span className="shrink-0">flo-aide.com/</span>
          <span className="text-gray-900 font-medium truncate">{slug}</span>
        </div>
        {status?.canChange && (
          <button
            type="button"
            onClick={() => setOpen(true)}
            className="shrink-0 px-3.5 py-2.5 rounded-lg border border-gray-300 text-sm text-gray-700 hover:bg-gray-50 transition-colors"
          >
            변경
          </button>
        )}
      </div>
      {status?.ready && (
        <p className="text-xs text-gray-400 mt-1.5">
          {status.canChange ? "매장 주소는 한 번 바꿀 수 있어요." : "매장 주소는 이미 한 번 바꿨어요. 더 바꾸려면 카카오톡 채널로 문의해 주세요."}
        </p>
      )}
      {open && createPortal(<SlugChangeModal slug={slug} onClose={() => setOpen(false)} />, document.body)}
    </div>
  );
}

function SlugChangeModal({ slug, onClose }: { slug: string; onClose: () => void }) {
  const [value, setValue] = useState("");
  const [check, setCheck] = useState<Check>("idle");
  const [checkError, setCheckError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // 입력이 멈추면 쓸 수 있는 주소인지 확인
  useEffect(() => {
    setError(null);
    if (!value) { setCheck("idle"); setCheckError(null); return; }
    setCheck("checking");
    const timer = setTimeout(async () => {
      try {
        const res = await fetch(`/api/company/slug?check=${encodeURIComponent(value)}`);
        const d = await res.json();
        setCheck(d.available ? "available" : "unavailable");
        setCheckError(d.available ? null : d.error ?? "쓸 수 없는 주소예요.");
      } catch {
        setCheck("unavailable");
        setCheckError("확인하지 못했어요. 잠시 후 다시 시도해 주세요.");
      }
    }, 400);
    return () => clearTimeout(timer);
  }, [value]);

  const submit = async () => {
    if (check !== "available" || saving) return;
    setSaving(true);
    setError(null);
    try {
      const res = await fetch("/api/company/slug", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ slug: value }),
      });
      const d = await res.json();
      if (!res.ok) { setError(d.error ?? "주소를 바꾸지 못했어요."); setSaving(false); return; }
      // 새 주소의 매장 정보 탭으로 (지금 화면 주소는 옛 주소라 새로 연다)
      window.location.href = `/${d.slug}/admin/dashboard?tab=company`;
    } catch {
      setError("네트워크 오류가 발생했어요. 다시 시도해 주세요.");
      setSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 z-[60] flex items-center justify-center bg-black/40 p-4" onClick={() => !saving && onClose()}>
      <div className="bg-white rounded-2xl shadow-xl w-full max-w-sm p-6 space-y-4" onClick={(e) => e.stopPropagation()}>
        <div>
          <h3 className="text-base font-semibold text-gray-900">매장 주소 변경</h3>
          <p className="text-sm text-gray-500 mt-1">지금 주소: flo-aide.com/<span className="font-medium text-gray-700">{slug}</span></p>
        </div>

        <div>
          <div className="flex items-center gap-1">
            <span className="text-sm text-gray-500 shrink-0">flo-aide.com/</span>
            <input
              type="text"
              autoFocus
              value={value}
              onChange={(e) => setValue(e.target.value.toLowerCase().replace(/[^a-z0-9-]/g, ""))}
              onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); submit(); } }}
              placeholder="새 주소"
              className="flex-1 min-w-0 border border-gray-300 rounded-lg px-3 py-2.5 text-sm bg-white focus:outline-none focus:border-gray-500"
            />
          </div>
          <div className="mt-1 h-4">
            {check === "idle" && <p className="text-xs text-gray-400">영문 소문자, 숫자, 하이픈(-)만 사용 가능</p>}
            {check === "checking" && <p className="text-xs text-gray-400">확인 중...</p>}
            {check === "available" && <p className="text-xs text-emerald-600">사용 가능한 주소예요.</p>}
            {check === "unavailable" && <p className="text-xs text-red-500">{checkError}</p>}
          </div>
        </div>

        <ul className="text-xs text-gray-500 leading-relaxed space-y-1 bg-gray-50 rounded-xl px-4 py-3 break-keep">
          <li>· 옛 주소로 들어와도 새 주소로 자동 연결돼요.</li>
          <li>· 인스타그램 링크와 QR 코드는 새 주소로 바꿔 주세요.</li>
          <li>· <span className="font-medium text-gray-700">매장 주소는 한 번만 바꿀 수 있어요.</span> 바꾼 뒤에는 다시 바꿀 수 없어요.</li>
        </ul>

        {error && <p className="text-xs text-red-500 bg-red-50 rounded-lg px-3 py-2">{error}</p>}

        <div className="flex gap-2">
          <button
            type="button"
            onClick={onClose}
            disabled={saving}
            className="flex-1 text-sm px-4 py-2.5 rounded-xl border border-gray-200 text-gray-600 hover:bg-gray-50 transition-colors disabled:opacity-50"
          >
            취소
          </button>
          <button
            type="button"
            onClick={submit}
            disabled={check !== "available" || saving}
            className="flex-1 text-sm px-4 py-2.5 rounded-xl bg-gold-500 text-white font-medium hover:bg-gold-600 transition-colors disabled:opacity-50"
          >
            {saving ? "바꾸는 중..." : "이 주소로 변경"}
          </button>
        </div>
      </div>
    </div>
  );
}
