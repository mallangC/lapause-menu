"use client";

import { useState } from "react";
import { describeDiscount, describePromoTerms, isBillingCycle, quoteCharge, type PromoCode } from "@/lib/billingPrice";
import RefreshButton from "./RefreshButton";

interface PromoOption extends PromoCode {
  description: string | null;
  active: boolean;
  operator_only: boolean;
}

interface StoreRow {
  id: string;
  name: string;
  slug: string;
  ownerName: string | null;
  ownerPhone: string | null;
  ownerUserId: string | null;
  /** 사장님이 처음 가입한 방법 — google · kakao · email */
  signupProvider: string | null;
  isSuspended: boolean;
  suspendReason: string | null;
  operatorMemo: string | null;
  plan: string | null;
  billingKey: string | null;
  planExpiresAt: string | null;
  trialEndsAt: string | null;
  subscriptionPlan: string | null;
  promo: { code: string; summary: string; cyclesRemaining: number | null } | null;
  // 매장별 현황 (예약·매출 숫자)
  createdAt: string;
  productCount: number;
  reservationCount: number;
  totalRevenue: number;
  thisMonthRevenue: number;
  /** Flo.Aide로 결제된 매출 (payment_id 있음) — 나머지는 사장님이 예약 추가로 직접 올린 금액 */
  cardRevenue: number;
  thisMonthCardRevenue: number;
  lastReservationAt: string | null;
  /** 마지막으로 Flo.Aide 결제가 들어온 때 (직접 추가한 예약은 보지 않는다) */
  lastPaidAt: string | null;
  consultEnabled: boolean;
  /** 활성(30일 안 예약) · 이탈위험(60일 넘게 예약 없음) · 미활성(예약 없음) · 휴면 */
  activity: "active" | "atRisk" | "inactive" | "dormant";
}

const ACTIVITY: Record<StoreRow["activity"], { label: string; cls: string }> = {
  active: { label: "활성", cls: "bg-green-50 text-green-700" },
  atRisk: { label: "이탈위험", cls: "bg-red-50 text-red-500" },
  inactive: { label: "미활성", cls: "bg-gray-100 text-gray-400" },
  dormant: { label: "휴면", cls: "bg-gray-100 text-gray-400" },
};
const shortDate = (iso: string) => {
  const d = new Date(iso);
  return `${String(d.getFullYear()).slice(2)}.${String(d.getMonth() + 1).padStart(2, "0")}.${String(d.getDate()).padStart(2, "0")}`;
};
const man = (n: number) => {
  const v = n / 10000;
  return `${v % 1 === 0 ? v.toFixed(0) : v.toFixed(1)}만원`;
};

interface Props {
  stores: StoreRow[];
}

const ROWS = 20;

export default function StoreManagementTab({ stores }: Props) {
  const [search, setSearch] = useState("");
  const [refundTarget, setRefundTarget] = useState<StoreRow | null>(null);
  const [refundReason, setRefundReason] = useState("");
  const [refunding, setRefunding] = useState(false);
  const [refundError, setRefundError] = useState<string | null>(null);
  const [refundSuccess, setRefundSuccess] = useState<string | null>(null);
  const [refundType, setRefundType] = useState<"full" | "partial">("full");
  const [suspendTarget, setSuspendTarget] = useState<StoreRow | null>(null);
  const [suspendReason, setSuspendReason] = useState("");
  const [suspending, setSuspending] = useState(false);
  const [suspendError, setSuspendError] = useState<string | null>(null);
  const [openMenuId, setOpenMenuId] = useState<string | null>(null);
  const [localStores, setLocalStores] = useState<StoreRow[]>(stores);
  // 서버에서 새로 받은 목록(갱신 버튼·router.refresh)으로 바꾼다 — 처음 값만 쓰면 새로 가입한 매장이 갱신해도 안 보였다.
  // 부모가 다시 그릴 때마다 새 배열이 오므로 내용이 바뀐 때만 (정지·메모 등 방금 바꾼 화면 값이 되돌아가지 않게)
  const storesKey = JSON.stringify(stores);
  const [syncedKey, setSyncedKey] = useState(storesKey);
  if (storesKey !== syncedKey) {
    setSyncedKey(storesKey);
    setLocalStores(stores);
  }
  const [freePlanTarget, setFreePlanTarget] = useState<StoreRow | null>(null);
  const [settingFreePlan, setSettingFreePlan] = useState(false);
  const [freePlanError, setFreePlanError] = useState<string | null>(null);
  const [resetPlanTarget, setResetPlanTarget] = useState<StoreRow | null>(null);
  const [resettingPlan, setResettingPlan] = useState(false);
  const [resetPlanError, setResetPlanError] = useState<string | null>(null);
  const [extendTarget, setExtendTarget] = useState<StoreRow | null>(null);
  const [extendMonths, setExtendMonths] = useState("1");
  // 사장님 알림에 함께 나갈 한 줄 (선택, 100자)
  const [extendNote, setExtendNote] = useState("");
  const [extending, setExtending] = useState(false);
  const [extendError, setExtendError] = useState<string | null>(null);
  const [promoTarget, setPromoTarget] = useState<StoreRow | null>(null);
  const [promoOptions, setPromoOptions] = useState<PromoOption[] | null>(null);
  const [selectedPromoId, setSelectedPromoId] = useState("");
  const [savingPromo, setSavingPromo] = useState(false);
  const [promoError, setPromoError] = useState<string | null>(null);
  const [removePromoTarget, setRemovePromoTarget] = useState<StoreRow | null>(null);
  const [memoTarget, setMemoTarget] = useState<StoreRow | null>(null);
  const [memoDraft, setMemoDraft] = useState("");
  const [savingMemo, setSavingMemo] = useState(false);
  const [memoError, setMemoError] = useState<string | null>(null);
  // 매장 주소 변경 — 운영자는 횟수 제한 없음 (옛 주소는 새 주소로 자동 연결)
  const [slugTarget, setSlugTarget] = useState<StoreRow | null>(null);
  const [slugDraft, setSlugDraft] = useState("");
  const [savingSlug, setSavingSlug] = useState(false);
  const [slugError, setSlugError] = useState<string | null>(null);

  const filtered = search.trim()
    ? localStores.filter(s =>
        s.name.includes(search) ||
        s.slug.includes(search) ||
        (s.ownerName ?? "").includes(search) ||
        (s.ownerPhone ?? "").includes(search) ||
        (s.promo?.code ?? "").includes(search.trim().toUpperCase())
      )
    : localStores;

  const rows: (StoreRow | null)[] = [
    ...filtered,
    ...Array(Math.max(0, ROWS - filtered.length)).fill(null),
  ].slice(0, ROWS);

  const formatDate = (dateStr: string | null) => {
    if (!dateStr) return null;
    const d = new Date(dateStr);
    return `${d.getFullYear()}.${String(d.getMonth() + 1).padStart(2, "0")}.${String(d.getDate()).padStart(2, "0")}`;
  };

  const getPaymentDate = (store: StoreRow) => {
    if (store.planExpiresAt) {
      const d = new Date(store.planExpiresAt);
      d.setDate(d.getDate() - 30);
      return formatDate(d.toISOString());
    }
    return null;
  };

  const getExpiryDate = (store: StoreRow) => {
    return formatDate(store.planExpiresAt) ?? formatDate(store.trialEndsAt);
  };

  const handleRefund = async () => {
    if (!refundTarget || !refundReason.trim()) return;
    setRefunding(true);
    setRefundError(null);
    setRefundSuccess(null);

    try {
      const res = await fetch("/api/billing/refund", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ companyId: refundTarget.id, reason: refundReason.trim(), refundType }),
      });
      const data = await res.json();

      if (!res.ok) {
        setRefundError(data.error ?? "환불 처리 중 오류가 발생했습니다.");
      } else {
        setRefundSuccess(data.refunded
          ? (data.refundAmount != null ? `환불 완료 (₩${Number(data.refundAmount).toLocaleString()})` : "환불 완료")
          : data.message ?? "처리 완료");
        setLocalStores(prev =>
          prev.map(s =>
            s.id === refundTarget.id
              ? { ...s, plan: "none", billingKey: null, planExpiresAt: null, trialEndsAt: null, subscriptionPlan: null }
              : s
          )
        );
      }
    } catch {
      setRefundError("네트워크 오류가 발생했습니다.");
    } finally {
      setRefunding(false);
    }
  };

  const handleSetFreePlan = async () => {
    if (!freePlanTarget) return;
    setSettingFreePlan(true);
    setFreePlanError(null);

    try {
      const res = await fetch("/api/operator/set-free-plan", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ companyId: freePlanTarget.id }),
      });
      const data = await res.json();

      if (!res.ok) {
        setFreePlanError(data.error ?? "처리 중 오류가 발생했습니다.");
      } else {
        setLocalStores(prev =>
          prev.map(s =>
            s.id === freePlanTarget.id
              ? { ...s, plan: "free", billingKey: null, planExpiresAt: null, subscriptionPlan: null }
              : s
          )
        );
        setFreePlanTarget(null);
      }
    } catch {
      setFreePlanError("네트워크 오류가 발생했습니다.");
    } finally {
      setSettingFreePlan(false);
    }
  };

  const handleResetPlan = async () => {
    if (!resetPlanTarget) return;
    setResettingPlan(true);
    setResetPlanError(null);

    try {
      const res = await fetch("/api/operator/reset-plan", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ companyId: resetPlanTarget.id }),
      });
      const data = await res.json();

      if (!res.ok) {
        setResetPlanError(data.error ?? "처리 중 오류가 발생했습니다.");
      } else {
        setLocalStores(prev =>
          prev.map(s =>
            s.id === resetPlanTarget.id
              ? { ...s, plan: "none", billingKey: null, planExpiresAt: null, subscriptionPlan: null }
              : s
          )
        );
        setResetPlanTarget(null);
      }
    } catch {
      setResetPlanError("네트워크 오류가 발생했습니다.");
    } finally {
      setResettingPlan(false);
    }
  };

  // 무료체험 중(만료일 없음)이면 체험 종료일을, 유료 구독 중이면 다음 결제일을 늘린다 (서버와 같은 기준)
  const isInTrialPeriod = (store: StoreRow) => !store.planExpiresAt && !!store.trialEndsAt;
  const canExtend = (store: StoreRow) => store.plan !== null && store.plan !== "none" && store.plan !== "free";

  const handleExtendPlan = async () => {
    if (!extendTarget) return;
    const months = Number(extendMonths);
    if (!Number.isInteger(months) || months < 1 || months > 24) {
      setExtendError("1~24 사이의 개월 수를 입력해주세요.");
      return;
    }
    setExtending(true);
    setExtendError(null);

    try {
      const res = await fetch("/api/operator/extend-plan", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ companyId: extendTarget.id, months, note: extendNote }),
      });
      const data = await res.json();

      if (!res.ok) {
        setExtendError(data.error ?? "처리 중 오류가 발생했습니다.");
      } else {
        setLocalStores(prev =>
          prev.map(s => s.id === extendTarget.id ? { ...s, planExpiresAt: data.planExpiresAt, trialEndsAt: data.trialEndsAt } : s)
        );
        setExtendTarget(null);
        setExtendNote("");
      }
    } catch {
      setExtendError("네트워크 오류가 발생했습니다.");
    } finally {
      setExtending(false);
    }
  };

  const openPromoModal = async (store: StoreRow) => {
    setOpenMenuId(null);
    setPromoTarget(store);
    setSelectedPromoId("");
    setPromoError(null);
    if (promoOptions) return;
    try {
      const res = await fetch("/api/operator/promo-codes");
      const data = await res.json();
      if (!res.ok) throw new Error(data.error ?? "할인 코드를 불러오지 못했습니다.");
      setPromoOptions(data as PromoOption[]);
    } catch (err) {
      setPromoError(err instanceof Error ? err.message : "할인 코드를 불러오지 못했습니다.");
    }
  };

  const handleApplyPromo = async () => {
    if (!promoTarget || !selectedPromoId) return;
    setSavingPromo(true);
    setPromoError(null);
    try {
      const res = await fetch("/api/operator/store-promo", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ companyId: promoTarget.id, promoCodeId: selectedPromoId }),
      });
      const data = await res.json();
      if (!res.ok) {
        setPromoError(data.error ?? "처리 중 오류가 발생했습니다.");
      } else {
        setLocalStores(prev => prev.map(s => s.id === promoTarget.id ? { ...s, promo: data.promo } : s));
        setPromoTarget(null);
      }
    } catch {
      setPromoError("네트워크 오류가 발생했습니다.");
    } finally {
      setSavingPromo(false);
    }
  };

  const handleRemovePromo = async () => {
    if (!removePromoTarget) return;
    setSavingPromo(true);
    setPromoError(null);
    try {
      const res = await fetch("/api/operator/store-promo", {
        method: "DELETE",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ companyId: removePromoTarget.id }),
      });
      const data = await res.json();
      if (!res.ok) {
        setPromoError(data.error ?? "처리 중 오류가 발생했습니다.");
      } else {
        setLocalStores(prev => prev.map(s => s.id === removePromoTarget.id ? { ...s, promo: null } : s));
        setRemovePromoTarget(null);
      }
    } catch {
      setPromoError("네트워크 오류가 발생했습니다.");
    } finally {
      setSavingPromo(false);
    }
  };

  const handleSaveMemo = async () => {
    if (!memoTarget) return;
    setSavingMemo(true);
    setMemoError(null);

    try {
      const res = await fetch("/api/operator/memo", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ companyId: memoTarget.id, memo: memoDraft }),
      });
      const data = await res.json();

      if (!res.ok) {
        setMemoError(data.error ?? "처리 중 오류가 발생했습니다.");
      } else {
        const saved = memoDraft.trim() || null;
        setLocalStores(prev =>
          prev.map(s => s.id === memoTarget.id ? { ...s, operatorMemo: saved } : s)
        );
        setMemoTarget(null);
      }
    } catch {
      setMemoError("네트워크 오류가 발생했습니다.");
    } finally {
      setSavingMemo(false);
    }
  };

  const handleSaveSlug = async () => {
    if (!slugTarget || savingSlug) return;
    setSavingSlug(true);
    setSlugError(null);
    try {
      const res = await fetch("/api/operator/slug", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ companyId: slugTarget.id, slug: slugDraft }),
      });
      const data = await res.json();
      if (!res.ok) {
        setSlugError(data.error ?? "처리 중 오류가 발생했습니다.");
      } else {
        setLocalStores(prev => prev.map(s => s.id === slugTarget.id ? { ...s, slug: data.slug } : s));
        setSlugTarget(null);
      }
    } catch {
      setSlugError("네트워크 오류가 발생했습니다.");
    } finally {
      setSavingSlug(false);
    }
  };

  const closeModal = () => {
    setRefundTarget(null);
    setRefundReason("");
    setRefundError(null);
    setRefundSuccess(null);
  };

  const handleSuspend = async () => {
    if (!suspendTarget?.ownerUserId) return;
    const isSuspending = !suspendTarget.isSuspended;
    if (isSuspending && !suspendReason.trim()) return;

    setSuspending(true);
    setSuspendError(null);

    try {
      const res = await fetch("/api/operator/suspend", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          userId: suspendTarget.ownerUserId,
          suspend: isSuspending,
          reason: isSuspending ? suspendReason.trim() : null,
        }),
      });
      const data = await res.json();

      if (!res.ok) {
        setSuspendError(data.error ?? "처리 중 오류가 발생했습니다.");
      } else {
        setLocalStores(prev =>
          prev.map(s =>
            s.id === suspendTarget.id
              ? { ...s, isSuspended: isSuspending, suspendReason: isSuspending ? suspendReason.trim() : null }
              : s
          )
        );
        setSuspendTarget(null);
        setSuspendReason("");
      }
    } catch {
      setSuspendError("네트워크 오류가 발생했습니다.");
    } finally {
      setSuspending(false);
    }
  };

  return (
    <div className="space-y-4">
      {/* 검색 · 새로고침 */}
      <div className="flex items-stretch gap-2">
      <div className="flex-1 min-w-0 bg-white border border-gray-200 rounded-2xl px-4 py-3 flex items-center gap-3">
        <svg className="w-4 h-4 text-gray-400 shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
          <path strokeLinecap="round" strokeLinejoin="round" d="M21 21l-4.35-4.35m0 0A7.5 7.5 0 1 0 6.5 6.5a7.5 7.5 0 0 0 10.15 10.15z" />
        </svg>
        <input
          type="text"
          value={search}
          onChange={e => setSearch(e.target.value)}
          placeholder="매장명, slug, 담당자 이름·번호, 할인 코드로 검색"
          className="w-full text-sm text-gray-700 outline-none placeholder-gray-300"
        />
        {search && (
          <button onClick={() => setSearch("")} className="text-gray-300 hover:text-gray-500 shrink-0">
            ✕
          </button>
        )}
      </div>
      <RefreshButton className="!h-auto rounded-2xl" />
      </div>

      {/* 테이블 */}
      <div className="bg-white border border-gray-200 rounded-2xl overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-gray-100 text-xs text-gray-400">
                <th className="text-center px-5 py-3 font-medium whitespace-nowrap">매장명</th>
                <th className="text-center px-5 py-3 font-medium whitespace-nowrap">slug · 가입일</th>
                <th className="text-center px-5 py-3 font-medium whitespace-nowrap">담당자</th>
                <th className="text-center px-5 py-3 font-medium whitespace-nowrap">예약 · 상품</th>
                <th className="text-center px-5 py-3 font-medium whitespace-nowrap">Flo.Aide 결제 (이번 달 · 누적)</th>
                <th className="text-center px-5 py-3 font-medium whitespace-nowrap">마지막 결제</th>
                <th className="text-center px-5 py-3 font-medium whitespace-nowrap">맞춤 주문</th>
                <th className="text-center px-5 py-3 font-medium whitespace-nowrap">플랜</th>
                <th className="text-center px-5 py-3 font-medium whitespace-nowrap">결제일 · 만료일</th>
                <th className="text-center px-5 py-3 font-medium whitespace-nowrap">관리</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-50">
              {rows.map((store, i) =>
                store ? (
                  <tr key={store.id} className={`hover:bg-gray-50 transition-colors ${store.isSuspended ? "bg-orange-50/50" : store.activity === "atRisk" ? "bg-red-50/40" : ""}`}>
                    <td className="px-5 py-3.5 text-center whitespace-nowrap">
                      <span className="font-medium text-gray-900">{store.name}</span>
                      {store.isSuspended && (
                        <span className="ml-2 text-[10px] font-semibold px-1.5 py-0.5 rounded-full bg-orange-100 text-orange-600">정지</span>
                      )}
                      <div className="mt-1">
                        <span className={`inline-flex items-center px-2 py-0.5 rounded-full text-[11px] font-medium ${ACTIVITY[store.activity].cls}`}>{ACTIVITY[store.activity].label}</span>
                      </div>
                    </td>
                    <td className="px-5 py-3.5 text-center text-xs whitespace-nowrap">
                      {/* 매장 정보를 아직 입력하지 않은 임시 주소(pending-)는 열 수 있는 페이지가 없어 '미설정'으로만 */}
                      {store.slug.startsWith("pending-") ? (
                        <span className="text-gray-300">미설정</span>
                      ) : (
                        <a href={`/${store.slug}`} target="_blank" rel="noopener noreferrer" className="text-blue-400 hover:text-blue-600 hover:underline">
                          /{store.slug}
                        </a>
                      )}
                      <div className="text-gray-400 mt-0.5">{shortDate(store.createdAt)} 가입</div>
                    </td>
                    <td className="px-5 py-3.5 text-center text-gray-500 whitespace-nowrap">
                      <div className="inline-flex items-center gap-1.5">
                        <SignupProviderIcon provider={store.signupProvider} />
                        {store.ownerName ?? <span className="text-gray-300">—</span>}
                      </div>
                      {store.ownerPhone && (
                        <div className="text-xs text-gray-400 mt-0.5">{store.ownerPhone}</div>
                      )}
                    </td>
                    <td className="px-5 py-3.5 text-center whitespace-nowrap">
                      <div className="text-gray-900 font-medium">예약 {store.reservationCount}</div>
                      <div className="text-xs text-gray-400 mt-0.5">상품 {store.productCount}</div>
                    </td>
                    <td className="px-5 py-3.5 text-center whitespace-nowrap">
                      {/* Flo.Aide로 결제된 금액만 — 위: 이번 달 / 아래: 누적 (사장님이 예약 추가로 직접 올린 금액은 보지 않는다) */}
                      <div className="text-blue-600 font-medium">{store.thisMonthCardRevenue > 0 ? man(store.thisMonthCardRevenue) : <span className="text-gray-300">—</span>}</div>
                      <div className="text-xs text-gray-400 mt-0.5">누적 {store.cardRevenue > 0 ? man(store.cardRevenue) : "—"}</div>
                    </td>
                    <td className="px-5 py-3.5 text-center text-gray-500 whitespace-nowrap">
                      {store.lastPaidAt ? shortDate(store.lastPaidAt) : <span className="text-gray-300">없음</span>}
                    </td>
                    <td className="px-5 py-3.5 text-center">
                      <span className={`inline-flex items-center px-2 py-0.5 rounded-full text-xs font-medium ${store.consultEnabled ? "bg-blue-50 text-blue-600" : "bg-gray-100 text-gray-400"}`}>
                        {store.consultEnabled ? "ON" : "OFF"}
                      </span>
                    </td>
                    <td className="px-5 py-3.5 text-center whitespace-nowrap">
                      <span className={`inline-flex items-center whitespace-nowrap px-2 py-0.5 rounded-full text-xs font-medium ${
                        store.plan === "annual" ? "bg-gold-100 text-gold-600" :
                        store.plan === "monthly" ? "bg-blue-50 text-blue-600" :
                        store.plan === "free" ? "bg-green-50 text-green-600" :
                        store.plan === "trial" ? "bg-amber-50 text-amber-600" :
                        "bg-gray-100 text-gray-400"
                      }`}>
                        {store.subscriptionPlan === "annual" ? "연간" : store.subscriptionPlan === "monthly" ? "월간" : store.plan === "free" ? "Free" : store.plan === "trial" ? (
                          <span className="inline-flex items-center gap-1 whitespace-nowrap" title="카드 없이 무료 체험 중">
                            체험
                            {/* 카드 없음 — 빗금 친 카드 아이콘 */}
                            <svg className="w-3.5 h-3.5 shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2} aria-label="카드 없음">
                              <rect x="3" y="6" width="18" height="12" rx="2" />
                              <path strokeLinecap="round" d="M3 10h18M4 4l16 16" />
                            </svg>
                          </span>
                        ) : "—"}
                      </span>
                      {store.promo && (
                        <div
                          className="mt-1 text-[11px] font-mono text-gold-600"
                          title={`${store.promo.summary}${store.promo.cyclesRemaining !== null ? ` (남은 할인 ${store.promo.cyclesRemaining}회)` : ""}`}
                        >
                          {store.promo.code}
                        </div>
                      )}
                    </td>
                    {/* 결제일 · 만료일 — 한 칸에 두 줄 */}
                    <td className="px-5 py-3.5 text-center text-gray-900 whitespace-nowrap">
                      <div>
                        <span className="text-[11px] text-gray-400 mr-1">결제</span>
                        {getPaymentDate(store) ?? <span className="text-gray-300">—</span>}
                      </div>
                      <div className="mt-0.5">
                        <span className="text-[11px] text-gray-400 mr-1">만료</span>
                        {getExpiryDate(store) ? (
                          <>
                            {getExpiryDate(store)}
                            {store.trialEndsAt && !store.planExpiresAt && (
                              <span className="ml-1 text-xs text-gray-900">(체험)</span>
                            )}
                          </>
                        ) : (
                          <span className="text-gray-300">—</span>
                        )}
                      </div>
                    </td>
                    <td className="px-5 py-3.5 text-center relative">
                      <button
                        onClick={() => setOpenMenuId(openMenuId === store.id ? null : store.id)}
                        className="w-7 h-7 inline-flex items-center justify-center rounded-lg hover:bg-gray-100 text-gray-400 hover:text-gray-600 transition-colors"
                      >
                        <svg width="16" height="16" viewBox="0 0 24 24" fill="currentColor">
                          <circle cx="5" cy="12" r="2"/><circle cx="12" cy="12" r="2"/><circle cx="19" cy="12" r="2"/>
                        </svg>
                      </button>
                      {openMenuId === store.id && (
                        <>
                          <div className="fixed inset-0 z-10" onClick={() => setOpenMenuId(null)} />
                          <div className="absolute right-4 top-10 z-20 w-40 bg-white border border-gray-100 rounded-xl shadow-lg py-1 overflow-hidden">
                            {canExtend(store) && (
                              <button
                                onClick={() => { setOpenMenuId(null); setExtendTarget(store); setExtendMonths("1"); setExtendError(null); }}
                                className="w-full text-left px-4 py-2 text-sm text-gray-700 hover:bg-gray-50 transition-colors"
                              >
                                {isInTrialPeriod(store) ? "무료체험 연장" : "기간 연장"}
                              </button>
                            )}
                            {store.plan !== "free" && (
                              <button
                                onClick={() => openPromoModal(store)}
                                className="w-full text-left px-4 py-2 text-sm text-gold-600 hover:bg-gold-50 transition-colors"
                              >
                                {store.promo ? "할인 변경" : "할인 적용"}
                              </button>
                            )}
                            {store.promo && (
                              <button
                                onClick={() => { setOpenMenuId(null); setRemovePromoTarget(store); setPromoError(null); }}
                                className="w-full text-left px-4 py-2 text-sm text-gray-500 hover:bg-gray-50 transition-colors"
                              >
                                할인 해제
                              </button>
                            )}
                            {store.plan !== "free" && (
                              <button
                                onClick={() => { setOpenMenuId(null); setFreePlanTarget(store); setFreePlanError(null); }}
                                className="w-full text-left px-4 py-2 text-sm text-green-600 hover:bg-green-50 transition-colors"
                              >
                                Free 플랜으로 변경
                              </button>
                            )}
                            {store.plan !== "none" && store.plan !== null && (
                              <button
                                onClick={() => { setOpenMenuId(null); setResetPlanTarget(store); setResetPlanError(null); }}
                                className="w-full text-left px-4 py-2 text-sm text-gray-500 hover:bg-gray-50 transition-colors"
                              >
                                플랜 초기화
                              </button>
                            )}
                            <button
                              onClick={() => { setOpenMenuId(null); setMemoTarget(store); setMemoDraft(store.operatorMemo ?? ""); setMemoError(null); }}
                              className="w-full text-left px-4 py-2 text-sm text-gray-700 hover:bg-gray-50 transition-colors"
                            >
                              메모 {store.operatorMemo && <span className="text-gold-500">●</span>}
                            </button>
                            {!store.slug.startsWith("pending-") && (
                              <button
                                onClick={() => { setOpenMenuId(null); setSlugTarget(store); setSlugDraft(store.slug); setSlugError(null); }}
                                className="w-full text-left px-4 py-2 text-sm text-gray-700 hover:bg-gray-50 transition-colors"
                              >
                                주소 변경
                              </button>
                            )}
                            {store.billingKey && (
                              <button
                                onClick={() => { setOpenMenuId(null); setRefundTarget(store); setRefundType(store.subscriptionPlan === "annual" ? "partial" : "full"); }}
                                className="w-full text-left px-4 py-2 text-sm text-red-500 hover:bg-red-50 transition-colors"
                              >
                                환불
                              </button>
                            )}
                            {store.ownerUserId && (
                              <button
                                onClick={() => { setOpenMenuId(null); setSuspendTarget(store); setSuspendReason(""); setSuspendError(null); }}
                                className={`w-full text-left px-4 py-2 text-sm transition-colors ${
                                  store.isSuspended ? "text-gray-600 hover:bg-gray-50" : "text-orange-500 hover:bg-orange-50"
                                }`}
                              >
                                {store.isSuspended ? "정지 해제" : "정지"}
                              </button>
                            )}
                          </div>
                        </>
                      )}
                    </td>
                  </tr>
                ) : (
                  <tr key={`empty-${i}`} className="h-[52px]">
                    <td colSpan={10} />
                  </tr>
                )
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* 기간 연장 모달 */}
      {extendTarget && (() => {
        const trial = isInTrialPeriod(extendTarget);
        const months = Number(extendMonths);
        const validMonths = Number.isInteger(months) && months >= 1 && months <= 24;
        // 미리보기는 서버와 같은 규칙: 이미 지난 날짜면 오늘부터, 아니면 기존 날짜부터 더한다
        const currentStr = trial ? extendTarget.trialEndsAt : extendTarget.planExpiresAt;
        const now = new Date();
        const current = currentStr ? new Date(currentStr) : null;
        const preview = new Date(current && current > now ? current : now);
        if (validMonths) preview.setDate(preview.getDate() + months * 30);
        return (
          <div className="fixed inset-0 bg-black/40 z-50 flex items-center justify-center p-4">
            <div className="bg-white rounded-2xl w-full max-w-md p-6 space-y-4 shadow-xl">
              <div>
                <h3 className="text-base font-semibold text-gray-900">{trial ? "무료체험 연장" : "구독 기간 연장"}</h3>
                <p className="text-sm text-gray-500 mt-1">
                  <span className="font-medium text-gray-700">{extendTarget.name}</span>의 {trial ? "무료체험 종료일" : "다음 결제일"}을 늘립니다. 늘어난 기간만큼 결제 없이 이용할 수 있습니다. (1개월 = 30일)
                </p>
              </div>

              <div className="flex items-center gap-2">
                <input
                  type="number"
                  min={1}
                  max={24}
                  value={extendMonths}
                  onChange={e => setExtendMonths(e.target.value)}
                  className="w-24 text-sm border border-gray-200 rounded-xl px-3 py-2 outline-none focus:border-gray-400"
                />
                <span className="text-sm text-gray-600">개월 ({validMonths ? months * 30 : "—"}일)</span>
              </div>

              {/* 사장님 알림 종 'Flo.Aide 소식'에 함께 나가는 한 줄 */}
              <div>
                <input
                  type="text"
                  value={extendNote}
                  maxLength={100}
                  onChange={e => setExtendNote(e.target.value)}
                  placeholder="사장님께 전할 한 줄 (선택) 예) 설문에 참여해 주셔서 감사해요"
                  className="w-full text-sm border border-gray-200 rounded-xl px-3 py-2 outline-none focus:border-gray-400"
                />
                <p className="mt-1 text-[11px] text-gray-400">연장하면 사장님 알림에 바뀐 날짜와 이 문구가 함께 나가요.</p>
              </div>

              <div className="text-xs text-gray-500 bg-gray-50 rounded-lg px-3 py-2 space-y-0.5">
                <p>현재 {trial ? "체험 종료일" : "다음 결제일"}: {formatDate(currentStr) ?? "없음"}</p>
                <p className="font-medium text-gray-700">연장 후: {validMonths ? formatDate(preview.toISOString()) : "—"}</p>
              </div>

              {extendError && (
                <p className="text-xs text-red-500 bg-red-50 rounded-lg px-3 py-2">{extendError}</p>
              )}

              <div className="flex gap-2 pt-1">
                <button
                  onClick={() => { setExtendTarget(null); setExtendNote(""); }}
                  className="flex-1 text-sm px-4 py-2.5 rounded-xl border border-gray-200 text-gray-600 hover:bg-gray-50 transition-colors"
                >
                  취소
                </button>
                <button
                  onClick={handleExtendPlan}
                  disabled={extending || !validMonths}
                  className="flex-1 text-sm px-4 py-2.5 rounded-xl bg-gray-900 text-white font-medium hover:bg-gray-800 transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
                >
                  {extending ? "처리 중…" : "연장 확인"}
                </button>
              </div>
            </div>
          </div>
        );
      })()}

      {/* 할인 적용 모달 */}
      {promoTarget && (() => {
        const rawCycle = promoTarget.subscriptionPlan ?? promoTarget.plan;
        const cycle = isBillingCycle(rawCycle) ? rawCycle : null;
        const selected = promoOptions?.find(p => p.id === selectedPromoId) ?? null;
        return (
          <div className="fixed inset-0 bg-black/40 z-50 flex items-center justify-center p-4">
            <div className="bg-white rounded-2xl w-full max-w-md p-6 space-y-4 shadow-xl">
              <div>
                <h3 className="text-base font-semibold text-gray-900">{promoTarget.promo ? "할인 변경" : "할인 적용"}</h3>
                <p className="text-sm text-gray-500 mt-1">
                  <span className="font-medium text-gray-700">{promoTarget.name}</span>에 할인 코드를 직접 적용합니다. 사장님이 코드를 입력할 필요가 없고, <span className="font-medium text-gray-700">다음 결제부터</span> 할인된 금액으로 결제됩니다.
                </p>
                {promoTarget.promo && (
                  <p className="text-xs text-gray-500 mt-2">현재 적용: <span className="font-mono text-gold-600">{promoTarget.promo.code}</span> → 선택한 코드로 교체됩니다.</p>
                )}
              </div>

              {promoOptions === null && !promoError && <p className="text-sm text-gray-400">불러오는 중…</p>}
              {promoOptions?.length === 0 && <p className="text-sm text-gray-400">먼저 할인 코드 탭에서 코드를 만들어주세요.</p>}
              {!!promoOptions?.length && (
                <select
                  value={selectedPromoId}
                  onChange={e => setSelectedPromoId(e.target.value)}
                  className="w-full text-sm border border-gray-200 rounded-xl px-3 py-2.5 outline-none focus:border-gray-400 bg-white"
                >
                  <option value="">할인 코드 선택</option>
                  {promoOptions.map(p => (
                    <option key={p.id} value={p.id}>
                      {p.code} — {describeDiscount(p)} · {describePromoTerms(p)}{p.operator_only ? " · 운영자 전용" : ""}{p.description ? ` (${p.description})` : ""}
                    </option>
                  ))}
                </select>
              )}

              {selected && cycle && (() => {
                const q = quoteCharge(cycle, selected, selected.duration_cycles);
                return (
                  <div className="text-xs text-gray-600 bg-gray-50 rounded-lg px-3 py-2 space-y-0.5">
                    <p>현재 플랜({cycle === "annual" ? "연간" : "월간"}) 기준 다음 결제 금액</p>
                    <p className="font-medium text-gray-900">
                      ₩{q.baseAmount.toLocaleString()} → ₩{q.amount.toLocaleString()}
                      {q.discountAmount === 0 && <span className="font-normal text-gray-400"> (이 플랜은 할인 대상 아님)</span>}
                    </p>
                  </div>
                );
              })()}

              {promoError && <p className="text-xs text-red-500 bg-red-50 rounded-lg px-3 py-2">{promoError}</p>}

              <div className="flex gap-2 pt-1">
                <button
                  onClick={() => setPromoTarget(null)}
                  className="flex-1 text-sm px-4 py-2.5 rounded-xl border border-gray-200 text-gray-600 hover:bg-gray-50 transition-colors"
                >
                  취소
                </button>
                <button
                  onClick={handleApplyPromo}
                  disabled={savingPromo || !selectedPromoId}
                  className="flex-1 text-sm px-4 py-2.5 rounded-xl bg-gray-900 text-white font-medium hover:bg-gray-800 transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
                >
                  {savingPromo ? "처리 중…" : "적용 확인"}
                </button>
              </div>
            </div>
          </div>
        );
      })()}

      {/* 할인 해제 모달 */}
      {removePromoTarget && (
        <div className="fixed inset-0 bg-black/40 z-50 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl w-full max-w-md p-6 space-y-4 shadow-xl">
            <div>
              <h3 className="text-base font-semibold text-gray-900">할인 해제</h3>
              <p className="text-sm text-gray-500 mt-1">
                <span className="font-medium text-gray-700">{removePromoTarget.name}</span>의 할인(<span className="font-mono text-gold-600">{removePromoTarget.promo?.code}</span>)을 해제합니다. <span className="font-medium text-gray-700">다음 결제부터 정가</span>로 결제됩니다.
              </p>
              <p className="text-xs text-orange-500 bg-orange-50 rounded-lg px-3 py-2 mt-3">
                사장님 입장에서는 결제 금액이 오르는 변경이에요. 해제 전에 사장님께 미리 안내해주세요.
              </p>
            </div>

            {promoError && <p className="text-xs text-red-500 bg-red-50 rounded-lg px-3 py-2">{promoError}</p>}

            <div className="flex gap-2 pt-1">
              <button
                onClick={() => setRemovePromoTarget(null)}
                className="flex-1 text-sm px-4 py-2.5 rounded-xl border border-gray-200 text-gray-600 hover:bg-gray-50 transition-colors"
              >
                취소
              </button>
              <button
                onClick={handleRemovePromo}
                disabled={savingPromo}
                className="flex-1 text-sm px-4 py-2.5 rounded-xl bg-gray-700 text-white font-medium hover:bg-gray-800 transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
              >
                {savingPromo ? "처리 중…" : "해제 확인"}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Free 플랜 전환 모달 */}
      {freePlanTarget && (
        <div className="fixed inset-0 bg-black/40 z-50 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl w-full max-w-md p-6 space-y-4 shadow-xl">
            <div>
              <h3 className="text-base font-semibold text-gray-900">Free 플랜으로 변경</h3>
              <p className="text-sm text-gray-500 mt-1">
                <span className="font-medium text-gray-700">{freePlanTarget.name}</span>의 구독을 Free 플랜으로 전환합니다. 빌링키가 제거되어 이후 자동 결제가 중단되고, 만료일 없이 무기한 이용할 수 있습니다.
              </p>
            </div>

            {freePlanError && (
              <p className="text-xs text-red-500 bg-red-50 rounded-lg px-3 py-2">{freePlanError}</p>
            )}

            <div className="flex gap-2 pt-1">
              <button
                onClick={() => setFreePlanTarget(null)}
                className="flex-1 text-sm px-4 py-2.5 rounded-xl border border-gray-200 text-gray-600 hover:bg-gray-50 transition-colors"
              >
                취소
              </button>
              <button
                onClick={handleSetFreePlan}
                disabled={settingFreePlan}
                className="flex-1 text-sm px-4 py-2.5 rounded-xl bg-green-600 text-white font-medium hover:bg-green-700 transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
              >
                {settingFreePlan ? "처리 중…" : "변경 확인"}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* 플랜 초기화 모달 */}
      {resetPlanTarget && (
        <div className="fixed inset-0 bg-black/40 z-50 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl w-full max-w-md p-6 space-y-4 shadow-xl">
            <div>
              <h3 className="text-base font-semibold text-gray-900">플랜 초기화</h3>
              <p className="text-sm text-gray-500 mt-1">
                <span className="font-medium text-gray-700">{resetPlanTarget.name}</span>의 구독 상태를 플랜 없음으로 초기화합니다. 환불은 처리되지 않으며 구독 정보만 초기화됩니다.
              </p>
            </div>

            {resetPlanError && (
              <p className="text-xs text-red-500 bg-red-50 rounded-lg px-3 py-2">{resetPlanError}</p>
            )}

            <div className="flex gap-2 pt-1">
              <button
                onClick={() => setResetPlanTarget(null)}
                className="flex-1 text-sm px-4 py-2.5 rounded-xl border border-gray-200 text-gray-600 hover:bg-gray-50 transition-colors"
              >
                취소
              </button>
              <button
                onClick={handleResetPlan}
                disabled={resettingPlan}
                className="flex-1 text-sm px-4 py-2.5 rounded-xl bg-gray-700 text-white font-medium hover:bg-gray-800 transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
              >
                {resettingPlan ? "처리 중…" : "초기화 확인"}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* 메모 모달 */}
      {memoTarget && (
        <div className="fixed inset-0 bg-black/40 z-50 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl w-full max-w-md p-6 space-y-4 shadow-xl">
            <div>
              <h3 className="text-base font-semibold text-gray-900">매장 메모</h3>
              <p className="text-sm text-gray-500 mt-1">
                <span className="font-medium text-gray-700">{memoTarget.name}</span>에 대한 운영자 메모입니다. 손님·매장 담당자에게는 보이지 않습니다.
              </p>
            </div>

            <textarea
              value={memoDraft}
              onChange={e => setMemoDraft(e.target.value)}
              placeholder="메모를 입력하세요"
              rows={5}
              className="w-full text-sm border border-gray-200 rounded-xl px-3 py-2.5 outline-none focus:border-gray-400 resize-none placeholder-gray-300"
            />

            {memoError && (
              <p className="text-xs text-red-500 bg-red-50 rounded-lg px-3 py-2">{memoError}</p>
            )}

            <div className="flex gap-2 pt-1">
              <button
                onClick={() => setMemoTarget(null)}
                className="flex-1 text-sm px-4 py-2.5 rounded-xl border border-gray-200 text-gray-600 hover:bg-gray-50 transition-colors"
              >
                취소
              </button>
              <button
                onClick={handleSaveMemo}
                disabled={savingMemo}
                className="flex-1 text-sm px-4 py-2.5 rounded-xl bg-gray-900 text-white font-medium hover:bg-gray-700 transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
              >
                {savingMemo ? "저장 중…" : "저장"}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* 주소 변경 모달 */}
      {slugTarget && (
        <div className="fixed inset-0 bg-black/40 z-50 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl w-full max-w-md p-6 space-y-4 shadow-xl">
            <div>
              <h3 className="text-base font-semibold text-gray-900">매장 주소 변경</h3>
              <p className="text-sm text-gray-500 mt-1">
                <span className="font-medium text-gray-700">{slugTarget.name}</span> · 지금 주소 /{slugTarget.slug}
              </p>
            </div>

            <div className="flex items-center gap-1">
              <span className="text-sm text-gray-500 shrink-0">flo-aide.com/</span>
              <input
                type="text"
                autoFocus
                value={slugDraft}
                onChange={e => setSlugDraft(e.target.value.toLowerCase().replace(/[^a-z0-9-]/g, ""))}
                onKeyDown={e => { if (e.key === "Enter") handleSaveSlug(); }}
                className="flex-1 min-w-0 text-sm border border-gray-200 rounded-xl px-3 py-2.5 outline-none focus:border-gray-400"
              />
            </div>

            <p className="text-xs text-gray-500 bg-gray-50 rounded-lg px-3 py-2 leading-relaxed">
              옛 주소는 새 주소로 자동 연결되고 다른 매장은 옛 주소를 쓸 수 없어요. 운영자 변경은 횟수 제한이 없고 사장님의 한 번 변경 기회에는 영향을 주지 않아요.
            </p>

            {slugError && (
              <p className="text-xs text-red-500 bg-red-50 rounded-lg px-3 py-2">{slugError}</p>
            )}

            <div className="flex gap-2 pt-1">
              <button
                onClick={() => setSlugTarget(null)}
                className="flex-1 text-sm px-4 py-2.5 rounded-xl border border-gray-200 text-gray-600 hover:bg-gray-50 transition-colors"
              >
                취소
              </button>
              <button
                onClick={handleSaveSlug}
                disabled={savingSlug || !slugDraft || slugDraft === slugTarget.slug}
                className="flex-1 text-sm px-4 py-2.5 rounded-xl bg-gray-900 text-white font-medium hover:bg-gray-700 transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
              >
                {savingSlug ? "변경 중…" : "변경"}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* 정지 모달 */}
      {suspendTarget && (
        <div className="fixed inset-0 bg-black/40 z-50 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl w-full max-w-md p-6 space-y-4 shadow-xl">
            <div>
              <h3 className="text-base font-semibold text-gray-900">
                {suspendTarget.isSuspended ? "정지 해제" : "계정 정지"}
              </h3>
              <p className="text-sm text-gray-500 mt-1">
                <span className="font-medium text-gray-700">{suspendTarget.name}</span>
                {suspendTarget.isSuspended
                  ? "의 계정 정지를 해제합니다."
                  : "의 계정을 정지합니다. 해당 계정으로 로그인이 불가합니다."}
              </p>
            </div>

            {!suspendTarget.isSuspended && (
              <div>
                <label className="text-xs font-medium text-gray-500 mb-1.5 block">정지 사유</label>
                <textarea
                  value={suspendReason}
                  onChange={e => setSuspendReason(e.target.value)}
                  placeholder="사유를 입력하세요 (로그인 시 사용자에게 표시됩니다)"
                  rows={3}
                  className="w-full text-sm border border-gray-200 rounded-xl px-3 py-2.5 outline-none focus:border-gray-400 resize-none placeholder-gray-300"
                />
              </div>
            )}

            {suspendTarget.isSuspended && suspendTarget.suspendReason && (
              <div className="bg-orange-50 border border-orange-100 rounded-xl px-3 py-2.5">
                <p className="text-xs text-gray-500 mb-0.5">현재 정지 사유</p>
                <p className="text-sm text-gray-700">{suspendTarget.suspendReason}</p>
              </div>
            )}

            {suspendError && (
              <p className="text-xs text-red-500 bg-red-50 rounded-lg px-3 py-2">{suspendError}</p>
            )}

            <div className="flex gap-2 pt-1">
              <button
                onClick={() => setSuspendTarget(null)}
                className="flex-1 text-sm px-4 py-2.5 rounded-xl border border-gray-200 text-gray-600 hover:bg-gray-50 transition-colors"
              >
                취소
              </button>
              <button
                onClick={handleSuspend}
                disabled={suspending || (!suspendTarget.isSuspended && !suspendReason.trim())}
                className={`flex-1 text-sm px-4 py-2.5 rounded-xl text-white font-medium transition-colors disabled:opacity-50 disabled:cursor-not-allowed ${
                  suspendTarget.isSuspended ? "bg-gray-700 hover:bg-gray-800" : "bg-orange-500 hover:bg-orange-600"
                }`}
              >
                {suspending ? "처리 중…" : suspendTarget.isSuspended ? "정지 해제" : "정지 확인"}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* 환불 모달 */}
      {refundTarget && (
        <div className="fixed inset-0 bg-black/40 z-50 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl w-full max-w-md p-6 space-y-4 shadow-xl">
            <div>
              <h3 className="text-base font-semibold text-gray-900">환불 처리</h3>
              <p className="text-sm text-gray-500 mt-1">
                <span className="font-medium text-gray-700">{refundTarget.name}</span>의 최근 결제를 환불하고 구독을 해지합니다.
              </p>
            </div>

            {!refundSuccess && (
              <>
                {refundTarget.subscriptionPlan === "annual" && (
                  <div className="space-y-2">
                    <div className="flex bg-white border border-gray-200 rounded-xl overflow-hidden text-sm w-fit">
                      {(["partial", "full"] as const).map(t => (
                        <button
                          key={t}
                          type="button"
                          onClick={() => setRefundType(t)}
                          className={`px-3 py-2 transition-colors ${refundType === t ? "bg-gray-900 text-white" : "text-gray-500 hover:text-gray-700"}`}
                        >
                          {t === "partial" ? "부분환불" : "전액환불"}
                        </button>
                      ))}
                    </div>
                    <p className="text-[11px] text-gray-400 leading-relaxed">
                      {refundType === "partial"
                        ? "실제 결제 금액 − 사용 개월수(올림) × 월간 정가로 계산해 환불하고, 사용한 기간까지는 이용할 수 있게 둡니다."
                        : "결제 금액 전체를 환불합니다. 환불 규정상 서비스 귀책·중복 결제 등에 한해 처리하세요."}
                    </p>
                  </div>
                )}
                <div>
                  <label className="text-xs font-medium text-gray-500 mb-1.5 block">환불 사유</label>
                  <textarea
                    value={refundReason}
                    onChange={e => setRefundReason(e.target.value)}
                    disabled={refunding}
                    placeholder="환불 사유를 입력하세요"
                    rows={3}
                    className="w-full text-sm border border-gray-200 rounded-xl px-3 py-2.5 outline-none focus:border-gray-400 resize-none placeholder-gray-300"
                  />
                </div>

                {refundError && (
                  <p className="text-xs text-red-500 bg-red-50 rounded-lg px-3 py-2">{refundError}</p>
                )}

                <div className="flex gap-2 pt-1">
                  <button
                    onClick={closeModal}
                    disabled={refunding}
                    className="flex-1 text-sm px-4 py-2.5 rounded-xl border border-gray-200 text-gray-600 hover:bg-gray-50 transition-colors disabled:opacity-40"
                  >
                    취소
                  </button>
                  <button
                    onClick={handleRefund}
                    disabled={refunding || !refundReason.trim()}
                    className={`flex-1 inline-flex items-center justify-center gap-2 text-sm px-4 py-2.5 rounded-xl bg-red-500 text-white font-medium hover:bg-red-600 transition-colors ${refunding ? "disabled:opacity-80 disabled:cursor-wait" : "disabled:opacity-50 disabled:cursor-not-allowed"}`}
                  >
                    {refunding && <span className="w-4 h-4 rounded-full border-2 border-white border-t-transparent animate-spin" />}
                    {refunding ? "환불하는 중…" : "환불 확인"}
                  </button>
                </div>
              </>
            )}

            {refundSuccess && (
              <>
                <div className="text-center py-4">
                  <div className="text-3xl mb-2">✓</div>
                  <p className="text-sm text-gray-700 font-medium">{refundSuccess}</p>
                  <p className="text-xs text-gray-400 mt-1">구독이 해지되고 빌링키가 삭제되었습니다.</p>
                </div>
                <button
                  onClick={closeModal}
                  className="w-full text-sm px-4 py-2.5 rounded-xl border border-gray-200 text-gray-600 hover:bg-gray-50 transition-colors"
                >
                  닫기
                </button>
              </>
            )}
          </div>
        </div>
      )}
    </div>
  );
}

/** 사장님이 뭘로 가입했는지 — 이름 왼쪽 작은 로고 (마우스를 올리면 글자로) */
function SignupProviderIcon({ provider }: { provider: string | null }) {
  if (!provider) return null;
  if (provider === "google") {
    return (
      <span title="Google로 가입" className="w-4 h-4 shrink-0 rounded-full bg-white border border-gray-200 flex items-center justify-center">
        <svg className="w-2.5 h-2.5" viewBox="0 0 24 24" aria-label="Google">
          <path fill="#4285F4" d="M23.52 12.27c0-.79-.07-1.54-.2-2.27H12v4.29h6.47c-.28 1.5-1.13 2.77-2.41 3.62v3.01h3.86c2.26-2.09 3.6-5.17 3.6-8.65z" />
          <path fill="#34A853" d="M12 24c3.24 0 5.95-1.08 7.93-2.92l-3.86-3.01c-1.07.72-2.45 1.15-4.07 1.15-3.13 0-5.78-2.11-6.73-4.96H1.27v3.1C3.26 21.3 7.28 24 12 24z" />
          <path fill="#FBBC05" d="M5.27 14.26A7.44 7.44 0 0 1 4.85 12c0-.78.14-1.54.38-2.26v-3.1H1.27A11.96 11.96 0 0 0 0 12c0 1.94.46 3.77 1.27 5.36l4-3.1z" />
          <path fill="#EA4335" d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.28 0 3.26 2.7 1.27 6.64l4 3.1C6.22 6.87 8.87 4.75 12 4.75z" />
        </svg>
      </span>
    );
  }
  if (provider === "kakao") {
    return (
      <span title="카카오로 가입" className="w-4 h-4 shrink-0 rounded-full bg-[#FEE500] flex items-center justify-center">
        <svg className="w-2.5 h-2.5" viewBox="0 0 24 24" fill="#000000" aria-label="카카오">
          <path d="M12 3C6.48 3 2 6.58 2 11c0 2.86 1.87 5.37 4.69 6.8-.15.53-.96 3.32-.99 3.54 0 0-.02.17.09.24.11.07.24.02.24.02.32-.04 3.7-2.42 4.27-2.83.55.08 1.12.12 1.7.12 5.52 0 10-3.58 10-8S17.52 3 12 3z" />
        </svg>
      </span>
    );
  }
  // 이메일(또는 그 밖의 방법) — 회색 편지 봉투
  return (
    <span title={provider === "email" ? "이메일로 가입" : `${provider}로 가입`} className="w-4 h-4 shrink-0 rounded-full bg-gray-100 flex items-center justify-center">
      <svg className="w-2.5 h-2.5 text-gray-500" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" aria-label="이메일">
        <rect x="3" y="5" width="18" height="14" rx="2" />
        <path d="m3 7 9 6 9-6" />
      </svg>
    </span>
  );
}
