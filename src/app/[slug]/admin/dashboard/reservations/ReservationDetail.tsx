"use client";

import InfoTip from "@/components/InfoTip";
import { useState, useRef, useEffect, createContext, useContext } from "react";
import { ORDER_PATH_DESC, ORDER_PATH_LABEL, trafficSourceLabel, type OrderPath } from "@/lib/trafficSource";
import { Reservation, canDeleteReservation } from "./types";
import { STATUS_OPTIONS } from "./constants";
import { formatDateHeader, formatDateTime, formatPhone, formatTimeOnly } from "./utils";
import CopyButton from "./CopyButton";
import FinishedPhotos from "./FinishedPhotos";
import { createClient } from "@/lib/supabase/client";
import { Product } from "@/types";
import { CONFIRM_NOTICE_MAX } from "@/lib/confirmNotice";
import { FLOWER_COLOR_MAP } from "@/lib/constants";
import { HOMETAX_URL } from "@/lib/payment";

// 서버(api/reservation/[id]/status)의 ALLOWED_TRANSITIONS와 동일 — 허용 안 되는 전이는 요청 자체를 보내지 않는다.
const ALLOWED_TRANSITIONS: Record<string, string[]> = {
  "미확인": ["준비중", "취소"],
  "준비중": ["제작완료", "픽업/배송완료", "취소"],
  "제작완료": ["픽업/배송완료", "취소"],
  "픽업/배송완료": ["취소"],
  "취소": [],
};

const STATUS_STYLE: Record<string, { dot: string; text: string; bg: string }> = {
  미확인:      { dot: "bg-red-400",    text: "text-red-600",    bg: "hover:bg-red-50" },
  준비중:      { dot: "bg-gray-300",   text: "text-gray-400",   bg: "hover:bg-gray-50" },
  제작완료:    { dot: "bg-yellow-400", text: "text-yellow-700", bg: "hover:bg-yellow-50" },
  "픽업/배송완료": { dot: "bg-blue-400",  text: "text-blue-600",   bg: "hover:bg-blue-50" },
  취소:        { dot: "bg-gray-400",   text: "text-gray-600",   bg: "hover:bg-gray-50" },
};

interface Props {
  r: Reservation;
  /** 상태 변경 — Promise를 돌려주면 끝날 때까지 버튼에 로딩을 보여준다 (false면 실패: 창을 닫지 않는다) */
  onUpdateStatus: (id: string, status: string, cancelReason?: string, confirmNotice?: string) => Promise<boolean | void> | boolean | void;
  onOpenLightbox: (url: string) => void;
  onSaveDeliveryFee: (r: Reservation, fee: string) => void;
  onEdit: (r: Reservation) => void;
  onDelete: (id: string) => void;
  /** 삭제 중 — 삭제 버튼에 로딩 */
  deleting?: boolean;
  /** 무통장 입금 입금 확인 → 결제완료로 (끝날 때까지 버튼에 로딩) */
  onMarkPaid?: (r: Reservation) => Promise<void> | void;
  /** 현금영수증 발행 완료 표시 / 되돌리기 (끝날 때까지 버튼에 로딩) */
  onSetCashReceiptIssued?: (r: Reservation, issued: boolean) => Promise<void> | void;
  messageCardPrice?: number;
  shoppingBagPrice?: number;
  preservativePrice?: number;
  /** 판매 신청 승인됨 — 승인된 매장만 결제 링크를 만들 수 있다 */
  payLinkEnabled?: boolean;
  /** 매장 id — 완성 사진을 올릴 때 */
  companyId?: string;
  /** 모바일 상세 창 — 상품 사진 아래에 수령 방법·날짜·시간을 크게 (이름은 창 제목에, PC는 예약 줄에 이미 보여서 넣지 않는다) */
  mobileSummary?: boolean;
}

function addonCount(value?: string | null) {
  if (!value) return 0;
  if (value === "추가") return 1;
  const m = value.match(/^(\d+)/);
  return m ? Number(m[1]) : 0;
}

// 현금영수증 번호 보기 좋게
const formatReceiptPhone = (v?: string | null) => (v ? v.replace(/^(\d{3})(\d{3,4})(\d{4})$/, "$1-$2-$3") : "-");
const formatBizNo = (v?: string | null) => (v ? v.replace(/^(\d{3})(\d{2})(\d{5})$/, "$1-$2-$3") : "-");

// 모바일 상세 창에서는 박스 대신 칸 사이를 두꺼운 회색 띠로 나눈다 (PC 펼친 줄은 회색 배경 위 박스 그대로)
const FlatSectionContext = createContext(false);

function SectionCard({ children }: { children: React.ReactNode }) {
  const flat = useContext(FlatSectionContext);
  if (flat) {
    // 화면 끝까지 닿는 8px 회색 띠 + 내용 (상세 창 좌우 여백 px-4 만큼 바깥으로)
    return <div className="bg-white -mx-4 px-4 py-3.5 space-y-2 border-t-8 border-gray-100">{children}</div>;
  }
  return (
    <div className="bg-white border border-gray-100 rounded-xl px-4 py-3 space-y-2">
      {children}
    </div>
  );
}

function Row({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="flex items-center sm:items-start gap-2 text-sm">
      <span className="w-16 shrink-0 text-gray-400">{label}</span>
      <span className="text-gray-800 flex-1 min-w-0">{children}</span>
    </div>
  );
}

export default function ReservationDetail({
  r,
  onUpdateStatus,
  onOpenLightbox,
  onSaveDeliveryFee,
  onEdit,
  onDelete,
  deleting = false,
  messageCardPrice = 0,
  shoppingBagPrice = 0,
  preservativePrice = 0,
  onMarkPaid,
  onSetCashReceiptIssued,
  payLinkEnabled = false,
  companyId,
  mobileSummary = false,
}: Props) {
  const [statusDropdownOpen, setStatusDropdownOpen] = useState(false);
  const statusDropdownRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const handler = (e: MouseEvent) => {
      if (statusDropdownRef.current && !statusDropdownRef.current.contains(e.target as Node)) {
        setStatusDropdownOpen(false);
      }
    };
    document.addEventListener("mousedown", handler);
    return () => document.removeEventListener("mousedown", handler);
  }, []);

  const [showPayLinkModal, setShowPayLinkModal] = useState(false);
  const [payLinkHours, setPayLinkHours] = useState("24");
  const [payLinkLoading, setPayLinkLoading] = useState(false);
  const [payLinkResult, setPayLinkResult] = useState<{ token: string; expiresAt: string } | null>(
    r.payment_token && r.payment_link_expires_at
      ? { token: r.payment_token, expiresAt: r.payment_link_expires_at }
      : null
  );
  const [payLinkCopied, setPayLinkCopied] = useState(false);
  const [isExtending, setIsExtending] = useState(false);
  const [extendHours, setExtendHours] = useState("24");

  const handleExtendPayLink = async () => {
    if (!payLinkResult) return;
    setPayLinkLoading(true);
    try {
      const res = await fetch("/api/pay-link/extend", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ reservationId: r.id, expiresInHours: Number(extendHours) }),
      });
      const data = await res.json();
      if (data.error) { alert(data.error); return; }
      setPayLinkResult({ token: payLinkResult.token, expiresAt: data.expiresAt });
      setIsExtending(false);
    } catch {
      alert("연장에 실패했습니다.");
    } finally {
      setPayLinkLoading(false);
    }
  };

  const handleGeneratePayLink = async () => {
    setPayLinkLoading(true);
    try {
      const res = await fetch("/api/pay-link/generate", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ reservationId: r.id, expiresInHours: Number(payLinkHours) }),
      });
      const data = await res.json();
      if (data.error) { alert(data.error); return; }
      setPayLinkResult(data);
    } catch {
      alert("링크 생성에 실패했습니다.");
    } finally {
      setPayLinkLoading(false);
    }
  };

  const slug = typeof window !== "undefined" ? window.location.pathname.split("/")[1] : "";
  const payLinkUrl = payLinkResult
    ? `${typeof window !== "undefined" ? window.location.origin : ""}/${slug}/pay/${payLinkResult.token}`
    : null;

  const handleCopyPayLink = () => {
    if (!payLinkUrl) return;
    navigator.clipboard.writeText(payLinkUrl).then(() => {
      setPayLinkCopied(true);
      setTimeout(() => setPayLinkCopied(false), 2000);
    });
  };

  const [editingDeliveryFee, setEditingDeliveryFee] = useState(false);
  const [deliveryFeeInput, setDeliveryFeeInput] = useState(r.delivery_fee != null ? String(r.delivery_fee) : "");
  const [showCancelModal, setShowCancelModal] = useState(false);
  const [cancelReason, setCancelReason] = useState("");
  const [showConfirmModal, setShowConfirmModal] = useState(false);
  const [pendingStatus, setPendingStatus] = useState("");
  // 지금 바꾸는 중인 상태 (API 요청이 끝날 때까지 버튼에 로딩, 창은 닫지 않는다)
  const [updating, setUpdating] = useState<string | null>(null);
  // 확정 때 손님께 보낼 안내 사항 (확정 알림톡 #{안내사항}) — 새 템플릿 검수 전에는 입력칸을 숨긴다
  const [confirmNotice, setConfirmNotice] = useState("");
  const runUpdate = async (status: string, reason?: string, notice?: string) => {
    setUpdating(status);
    try {
      return (await onUpdateStatus(r.id, status, reason, notice)) !== false;
    } finally {
      setUpdating(null);
    }
  };
  const [lightboxIndex, setLightboxIndex] = useState<number | null>(null);
  // 제작 완료 — 완성 사진을 함께 올리는 창 (사진은 선택)
  const [showMadeModal, setShowMadeModal] = useState(false);
  // 완성 사진을 상품 상세에 붙일 상품 — 상품을 골라 한 주문(상품이 하나)만
  const photoProductIds = [...new Set((r.items ?? []).map((i) => i.product_id).filter((x): x is string => !!x))];
  const photoProductId = photoProductIds.length === 1 ? photoProductIds[0] : null;
  const [productDetail, setProductDetail] = useState<Product | null>(null);

  useEffect(() => {
    const productId = r.items?.[0]?.product_id;
    if (!productId) return;
    const supabase = createClient();
    supabase.from("products").select("*").eq("id", productId).single()
      .then(({ data }) => { if (data) setProductDetail(data as Product); });
  }, [r.items]);

  const handleStatusChange = (status: string) => {
    if (status === r.status) return;
    if (!ALLOWED_TRANSITIONS[r.status]?.includes(status)) {
      alert(`'${r.status}' 상태에서 '${status}'(으)로 바로 변경할 수 없습니다.`);
      return;
    }
    if (status === "취소") {
      setPendingStatus("취소");
      setShowConfirmModal(true);
    } else if (status === "준비중" && r.status === "미확인") {
      setPendingStatus("준비중");
      setShowConfirmModal(true);
    } else if (status === "픽업/배송완료") {
      // 완료는 취소 말고 되돌릴 수 없어 한 번 더 묻는다 (모바일 큰 버튼을 실수로 누르는 것도 막는다)
      setPendingStatus("픽업/배송완료");
      setShowConfirmModal(true);
    } else if (status === "제작완료" && companyId) {
      // 제작 완료 — 같은 창에서 완성 사진을 올리고(선택) 처리
      setShowMadeModal(true);
    } else {
      runUpdate(status);
    }
  };

  const handleConfirmYes = async () => {
    if (pendingStatus === "취소") {
      setShowConfirmModal(false);
      setCancelReason("");
      setShowCancelModal(true);
      return;
    }
    // 확정 — 끝날 때까지 창을 열어 두고 '네' 버튼에 로딩 (확정이면 안내 사항도 함께)
    const ok = await runUpdate(pendingStatus, undefined, pendingStatus === "준비중" ? confirmNotice.trim() || undefined : undefined);
    setShowConfirmModal(false);
    if (ok) setConfirmNotice("");
  };

  const handleCancelConfirm = async () => {
    if (!cancelReason.trim() || updating) return;
    // 취소(카드 결제면 환불까지) — 끝날 때까지 창을 열어 두고 '취소 확정' 버튼에 로딩, 실패하면 창을 그대로 둔다
    if (await runUpdate("취소", cancelReason.trim())) setShowCancelModal(false);
  };

  const refImages = r.reference_images?.filter(Boolean) ?? [];

  // 결제 금액은 저장된 최종 금액(결제 링크가 실제로 청구하는 값)을 그대로 쓰고, 상품 합계는 거기서 배송비를 뺀 값으로 보여준다
  // (옵션 가격을 지금 설정값으로 다시 계산하면, 주문 뒤 가격을 바꾼 경우 결제 링크 금액과 달라질 수 있어서)
  const isDelivery = r.delivery_type === "배송";
  const deliveryFeeAmount = isDelivery ? r.delivery_fee ?? 0 : 0;
  // 배송인데 배송비를 아직 정하지 않음 — 링크 금액은 만드는 순간 고정되므로 미리 알려준다
  const deliveryFeeMissing = isDelivery && r.delivery_fee == null;
  const payAmount = r.final_price ?? 0;
  // 무통장 입금 주문 (현금영수증 신청·입금 확인)
  const isTransfer = r.payment_method === "transfer";
  // 입금 확인 처리 중 — 눌렀는지 모르게 멈춰 보이지 않도록 버튼에 로딩을 보여준다
  const [markingPaid, setMarkingPaid] = useState(false);
  // 현금영수증 — 신청했는지 · 발행 완료 표시 저장 중
  const receiptRequested = isTransfer && (r.cash_receipt_type === "소득공제" || r.cash_receipt_type === "지출증빙");
  const [savingReceipt, setSavingReceipt] = useState(false);
  const setReceiptIssued = async (issued: boolean) => {
    if (!onSetCashReceiptIssued || savingReceipt) return;
    setSavingReceipt(true);
    try {
      await onSetCashReceiptIssued(r, issued);
    } finally {
      setSavingReceipt(false);
    }
  };
  const productsTotal = payAmount - deliveryFeeAmount;

  return (
    <>
      {showPayLinkModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40" onClick={() => { setShowPayLinkModal(false); setIsExtending(false); }}>
          <div className="bg-white rounded-2xl shadow-xl p-6 w-full max-w-sm mx-4 space-y-4" onClick={(e) => e.stopPropagation()}>
            {/* 헤더 */}
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-semibold text-gray-900">결제 링크 생성</h3>
              <button type="button" onClick={() => { setShowPayLinkModal(false); setIsExtending(false); }} className="w-7 h-7 flex items-center justify-center rounded-full hover:bg-gray-100 text-gray-400 hover:text-gray-600 transition-colors">
                <svg xmlns="http://www.w3.org/2000/svg" className="w-4 h-4" fill="none" viewBox="0 0 24 24" strokeWidth={2} stroke="currentColor">
                  <path strokeLinecap="round" strokeLinejoin="round" d="M6 18 18 6M6 6l12 12" />
                </svg>
              </button>
            </div>
            {!payLinkResult ? (
              <>
                <div className="space-y-1.5">
                  <p className="text-xs text-gray-400">링크 만료 기간</p>
                  <div className="flex gap-2 flex-wrap">
                    {["1", "6", "12", "24", "48"].map((h) => (
                      <button
                        key={h}
                        type="button"
                        onClick={() => setPayLinkHours(h)}
                        className={`px-3 py-1.5 rounded-lg text-xs font-medium border transition-colors ${
                          payLinkHours === h
                            ? "bg-gold-500 text-white border-gold-500"
                            : "border-gray-200 text-gray-500 hover:border-gray-400"
                        }`}
                      >
                        {h}시간
                      </button>
                    ))}
                  </div>
                </div>
                <div className="bg-gray-50 rounded-xl px-4 py-3 text-sm space-y-1">
                  <div className="flex justify-between">
                    <span className="text-gray-400">결제 금액</span>
                    <span className="font-medium text-gray-800">{r.final_price.toLocaleString()}원</span>
                  </div>
                  {/* 상세 화면 결제 칸과 같은 내역 — 배송비가 더해진 금액이라는 걸 보여준다 */}
                  <p className="text-[11px] text-gray-400 text-right -mt-0.5">
                    상품 {productsTotal.toLocaleString()}원{isDelivery && deliveryFeeAmount > 0 ? ` + 배송비 ${deliveryFeeAmount.toLocaleString()}원` : ""}
                  </p>
                  <div className="flex justify-between">
                    <span className="text-gray-400">만료</span>
                    <span className="text-gray-600">
                      {new Date(Date.now() + Number(payLinkHours) * 3600_000).toLocaleString("ko-KR", {
                        month: "numeric", day: "numeric", hour: "numeric", minute: "2-digit",
                      })}
                    </span>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={handleGeneratePayLink}
                  disabled={payLinkLoading}
                  className="w-full bg-gold-500 text-white py-2.5 rounded-xl text-sm font-medium hover:bg-gold-600 disabled:opacity-50 transition-colors"
                >
                  {payLinkLoading ? "생성 중..." : "링크 생성"}
                </button>
              </>
            ) : isExtending ? (
              <>
                <div className="space-y-1.5">
                  <p className="text-xs text-gray-400">현재 시간 기준으로 만료 연장</p>
                  <div className="flex gap-2 flex-wrap">
                    {["1", "6", "12", "24", "48"].map((h) => (
                      <button
                        key={h}
                        type="button"
                        onClick={() => setExtendHours(h)}
                        className={`px-3 py-1.5 rounded-lg text-xs font-medium border transition-colors ${
                          extendHours === h
                            ? "bg-gold-500 text-white border-gold-500"
                            : "border-gray-200 text-gray-500 hover:border-gray-400"
                        }`}
                      >
                        {h}시간
                      </button>
                    ))}
                  </div>
                  <p className="text-xs text-gray-400 pt-0.5">
                    새 만료: {new Date(Date.now() + Number(extendHours) * 3600_000).toLocaleString("ko-KR", {
                      month: "numeric", day: "numeric", hour: "numeric", minute: "2-digit",
                    })}
                  </p>
                </div>
                <div className="flex gap-2">
                  <button
                    type="button"
                    onClick={handleExtendPayLink}
                    disabled={payLinkLoading}
                    className="flex-1 bg-gold-500 text-white py-2 rounded-xl text-sm font-medium hover:bg-gold-600 disabled:opacity-50 transition-colors"
                  >
                    {payLinkLoading ? "연장 중..." : "연장하기"}
                  </button>
                  <button
                    type="button"
                    onClick={() => setIsExtending(false)}
                    className="flex-1 border border-gray-200 text-gray-500 py-2 rounded-xl text-sm hover:border-gray-400 transition-colors"
                  >
                    취소
                  </button>
                </div>
              </>
            ) : (
              <>
                <div className="space-y-2">
                  <p className="text-xs text-gray-400">생성된 결제 링크</p>
                  <div className="bg-gray-50 rounded-xl px-3 py-2.5">
                    <span className="text-xs text-gray-600 truncate block">{payLinkUrl}</span>
                  </div>
                  {payLinkResult.expiresAt && (
                    <p className="text-xs text-gray-400">
                      만료: {new Date(payLinkResult.expiresAt).toLocaleString("ko-KR", {
                        month: "numeric", day: "numeric", hour: "numeric", minute: "2-digit",
                      })}
                    </p>
                  )}
                </div>
                {/* 결제가 끝나면 누가 무엇을 받는지 — 링크를 만들 때가 아니라 손님이 결제를 마친 뒤 (pay-link/confirm) */}
                <div className="bg-gray-50 rounded-xl px-3.5 py-3 space-y-1">
                  <p className="text-xs font-medium text-gray-700">손님이 결제하면 알림톡이 자동으로 가요</p>
                  <p className="text-xs flex gap-2">
                    <span className="w-10 shrink-0 font-medium text-gray-700">· 손님</span>
                    {r.orderer_phone
                      ? <span className="text-gray-500">예약 확정 안내</span>
                      : <span className="text-orange-500">연락처가 없어 보내지 않아요</span>}
                  </p>
                  <p className="text-xs flex gap-2">
                    <span className="w-10 shrink-0 font-medium text-gray-700">· 사장님</span>
                    <span className="text-gray-500">결제 완료 알림</span>
                  </p>
                </div>
                <div className="flex gap-2">
                  <button
                    type="button"
                    onClick={handleCopyPayLink}
                    className={`flex-1 py-2 rounded-xl text-sm font-medium transition-colors ${payLinkCopied ? "bg-green-500 text-white" : "bg-gold-500 text-white hover:bg-gold-600"}`}
                  >
                    {payLinkCopied ? "복사됨!" : "링크 복사"}
                  </button>
                  <button
                    type="button"
                    onClick={() => { setIsExtending(true); setExtendHours("24"); }}
                    className="flex-1 border border-gray-200 text-gray-600 py-2 rounded-xl text-sm font-medium hover:border-gray-400 transition-colors"
                  >
                    만료 연장
                  </button>
                </div>
              </>
            )}
          </div>
        </div>
      )}

      {/* 제작 완료 — 완성 사진 올리기(선택) + 처리 */}
      {showMadeModal && companyId && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4" onClick={() => !updating && setShowMadeModal(false)}>
          <div className="bg-white rounded-2xl shadow-xl p-5 w-full max-w-md space-y-4 max-h-[90vh] overflow-y-auto" onClick={(e) => e.stopPropagation()}>
            <div>
              <h3 className="text-base font-semibold text-gray-900">제작 완료</h3>
              <p className="text-sm text-gray-500 mt-0.5">완성 사진이 있으면 함께 올려 주세요. (선택)</p>
            </div>
            <FinishedPhotos reservationId={r.id} companyId={companyId} productId={photoProductId} />
            <div className="flex gap-2 pt-1">
              <button type="button" onClick={() => setShowMadeModal(false)} disabled={!!updating} className="flex-1 py-2.5 rounded-xl border border-gray-200 text-sm text-gray-600 hover:bg-gray-50 disabled:opacity-50">
                닫기
              </button>
              <button
                type="button"
                onClick={async () => {
                  const ok = await runUpdate("제작완료");
                  if (ok) setShowMadeModal(false);
                }}
                disabled={!!updating}
                className="flex-1 inline-flex items-center justify-center gap-2 py-2.5 rounded-xl bg-gold-500 text-white text-sm font-medium hover:bg-gold-600 disabled:opacity-80"
              >
                {updating === "제작완료" && <span className="w-4 h-4 rounded-full border-2 border-white border-t-transparent animate-spin" />}
                제작 완료로 바꾸기
              </button>
            </div>
          </div>
        </div>
      )}

      {showConfirmModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40" onClick={() => !updating && setShowConfirmModal(false)}>
          <div className="bg-white rounded-2xl shadow-xl p-6 w-full max-w-sm mx-4 space-y-4" onClick={(e) => e.stopPropagation()}>
            {pendingStatus === "취소" && r.settlement_id ? (
              <div className="space-y-1.5">
                <p className="text-sm font-medium text-red-600">이미 정산된 예약입니다.</p>
                <p className="text-sm text-gray-600">정산이 끝난 건이라 취소해도 자동으로 환불되지 않습니다. 환불은 직접 처리해주세요.</p>
                <p className="text-sm text-gray-800 pt-1">그래도 취소 처리하시겠습니까?</p>
              </div>
            ) : (
              <p className="text-sm text-gray-800">
                {pendingStatus === "취소"
                  ? "주문이 취소됩니다. 변경하시겠습니까?"
                  : pendingStatus === "픽업/배송완료"
                    ? `${r.delivery_type === "배송" ? "배송 완료" : "픽업 완료"}로 바꿀까요?`
                    : "예약이 확정됩니다. 변경하시겠습니까?"}
              </p>
            )}
            {/* 확정 — 손님 요청을 보며 안내 사항을 적으면 확정 알림톡에 함께 간다 (비우면 그 줄이 빠진다) */}
            {pendingStatus === "준비중" && (
              <div className="space-y-2">
                {r.requests && (
                  <div>
                    <p className="text-xs text-gray-400 mb-1">손님 요청</p>
                    <p className="text-sm text-gray-700 bg-gray-50 rounded-lg px-3 py-2 whitespace-pre-wrap break-keep">{r.requests}</p>
                  </div>
                )}
                <div>
                  <p className="text-xs text-gray-400 mb-1">손님께 전할 안내 사항 (선택)</p>
                  <textarea
                    value={confirmNotice}
                    onChange={(e) => setConfirmNotice(e.target.value.slice(0, CONFIRM_NOTICE_MAX))}
                    disabled={!!updating}
                    rows={3}
                    placeholder={"예) 파란색 꽃은 구하기 어려워 하늘색 계열로 준비할게요."}
                    className="w-full border border-gray-200 rounded-xl px-3 py-2 text-sm focus:outline-none focus:border-gray-400 resize-none disabled:bg-gray-50"
                  />
                  <div className="flex justify-between gap-2 text-[11px] text-gray-400">
                    <span className="break-keep">확정 알림톡에 함께 보내져요. 할인·이벤트 같은 광고 문구는 보낼 수 없어요.</span>
                    <span className="shrink-0">{confirmNotice.length}/{CONFIRM_NOTICE_MAX}</span>
                  </div>
                </div>
              </div>
            )}
            <div className="flex gap-2">
              <button type="button" onClick={handleConfirmYes} disabled={!!updating} className="flex-1 inline-flex items-center justify-center gap-2 bg-gold-500 text-white py-2 rounded-xl text-sm font-medium hover:bg-gold-600 disabled:opacity-80 disabled:cursor-wait transition-colors">
                {updating && <span className="w-4 h-4 rounded-full border-2 border-white border-t-transparent animate-spin" />}
                {updating ? (pendingStatus === "준비중" ? "확정하는 중..." : "변경하는 중...") : "네"}
              </button>
              <button type="button" onClick={() => setShowConfirmModal(false)} disabled={!!updating} className="flex-1 border border-gray-200 text-gray-500 py-2 rounded-xl text-sm hover:border-gray-400 disabled:opacity-40 transition-colors">아니요</button>
            </div>
          </div>
        </div>
      )}
      {showCancelModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40" onClick={() => !updating && setShowCancelModal(false)}>
          <div className="bg-white rounded-2xl shadow-xl p-6 w-full max-w-sm mx-4 space-y-4" onClick={(e) => e.stopPropagation()}>
            <div>
              <h3 className="text-sm font-medium text-gray-900 mb-1">취소 사유 입력</h3>
              <p className="text-xs text-gray-400">사유는 내부 기록으로 저장되며, 고객 안내 시 활용할 수 있습니다.</p>
            </div>
            <textarea value={cancelReason} onChange={(e) => setCancelReason(e.target.value)} disabled={!!updating} placeholder="예) 재료 수급 불가, 고객 요청으로 취소 등" rows={3} autoFocus className="w-full border border-gray-200 rounded-xl px-3 py-2.5 text-sm focus:outline-none focus:border-gray-400 resize-none disabled:bg-gray-50" />
            {/* 카드 결제는 환불까지 해서 몇 초 걸린다 — 기다리는 중이라고 알려준다 */}
            {updating && r.payment_id && !r.settlement_id && (
              <p className="text-xs text-gray-500">결제 취소(환불)까지 처리하고 있어요. 잠시만 기다려 주세요.</p>
            )}
            <div className="flex gap-2">
              <button type="button" onClick={handleCancelConfirm} disabled={!cancelReason.trim() || !!updating} className={`flex-1 inline-flex items-center justify-center gap-2 bg-red-500 text-white py-2 rounded-xl text-sm font-medium hover:bg-red-600 transition-colors ${updating ? "disabled:opacity-80 disabled:cursor-wait" : "disabled:opacity-40"}`}>
                {updating && <span className="w-4 h-4 rounded-full border-2 border-white border-t-transparent animate-spin" />}
                {updating ? "취소하는 중..." : "취소 확정"}
              </button>
              <button type="button" onClick={() => setShowCancelModal(false)} disabled={!!updating} className="flex-1 border border-gray-200 text-gray-500 py-2 rounded-xl text-sm hover:border-gray-400 disabled:opacity-40 transition-colors">돌아가기</button>
            </div>
          </div>
        </div>
      )}

      {/* 참고 이미지 라이트박스 */}
      {lightboxIndex !== null && refImages[lightboxIndex] && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80" onClick={() => setLightboxIndex(null)}>
          <div className="relative" onClick={(e) => e.stopPropagation()}>
            <button onClick={() => setLightboxIndex(null)} className="absolute -top-3 -right-3 bg-white rounded-full w-7 h-7 flex items-center justify-center shadow-md text-gray-600 hover:text-gray-900 transition-colors z-10">
              <svg xmlns="http://www.w3.org/2000/svg" className="w-4 h-4" fill="none" viewBox="0 0 24 24" strokeWidth={2} stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" d="M6 18 18 6M6 6l12 12" /></svg>
            </button>
            {lightboxIndex > 0 && (
              <button onClick={() => setLightboxIndex(lightboxIndex - 1)} className="absolute left-2 top-1/2 -translate-y-1/2 bg-white/80 rounded-full w-8 h-8 flex items-center justify-center shadow text-gray-700 hover:bg-white transition-colors z-10">‹</button>
            )}
            {lightboxIndex < refImages.length - 1 && (
              <button onClick={() => setLightboxIndex(lightboxIndex + 1)} className="absolute right-2 top-1/2 -translate-y-1/2 bg-white/80 rounded-full w-8 h-8 flex items-center justify-center shadow text-gray-700 hover:bg-white transition-colors z-10">›</button>
            )}
            <img src={refImages[lightboxIndex]} alt="" className="max-w-[90vw] max-h-[90vh] object-contain rounded-xl" />
          </div>
        </div>
      )}

      <div className="space-y-2">
        {/* 상품 이미지 — 모바일: 상단 중앙, 데스크톱: 좌측 고정 */}
        {productDetail?.image_url && (
          <div
            className="relative w-40 mx-auto md:hidden rounded-xl overflow-hidden bg-gray-100"
            style={{ aspectRatio: "3/4" }}
          >
            <img
              src={productDetail.image_url}
              alt={productDetail.name}
              className="w-full h-full object-cover"
            />
            {/* 꽃색 + 포장지 색 오버레이 */}
            {(productDetail.flower_colors?.length > 0 || productDetail.wrapping_color) && (
              <div className="absolute bottom-2 left-2 flex flex-col gap-1">
                {productDetail.flower_colors?.length > 0 && (
                  <div className="flex gap-1 flex-wrap">
                    {productDetail.flower_colors.map((color) => (
                      <span
                        key={color}
                        className={`w-4 h-4 rounded-full shadow-sm shrink-0 border ${color === "흰색" ? "border-gray-300" : "border-white/60"}`}
                        style={{ backgroundColor: FLOWER_COLOR_MAP[color] ?? "#e5e7eb" }}
                        title={color}
                      />
                    ))}
                  </div>
                )}
                {productDetail.wrapping_color && (
                  <span className="text-[10px] font-medium text-white bg-black/40 rounded-md px-1.5 py-0.5 w-fit backdrop-blur-sm">
                    {productDetail.wrapping_color}
                  </span>
                )}
              </div>
            )}
          </div>
        )}

        {/* 모바일 상세 — 상품 사진 바로 아래에 수령 방법 · 날짜 · 시간을 크게 (박스·구분선 없이) */}
        {mobileSummary && (
          <div className="pt-1 pb-1 text-base font-semibold text-gray-900 text-center">
            {/* 픽업 · 12/3(수) · 오후 2:00 — 배송은 파란 글씨 */}
            <span className={r.delivery_type === "배송" ? "text-blue-500" : ""}>{r.delivery_type}</span>
            <span className="text-gray-300 mx-1.5">·</span>
            {formatDateHeader(r.desired_date)}
            {r.desired_time && (
              <>
                <span className="text-gray-300 mx-1.5">·</span>
                {formatTimeOnly(r.desired_time)}
              </>
            )}
          </div>
        )}

        {/* 모바일 상세 — 취소된 예약만 날짜 줄 아래 회색 띠로 알린다 (완료는 목록에서 알고 누르므로 따로 표시 안 함) */}
        {mobileSummary && r.status === "취소" && (
          <div className="rounded-xl py-2.5 text-center text-sm font-medium bg-gray-100 text-gray-500">취소된 예약이에요</div>
        )}

        {/* 섹션 카드들 */}
        <FlatSectionContext.Provider value={mobileSummary}>
        <div className="flex gap-3">

          {/* 상품 이미지 — 데스크톱 전용 좌측 컬럼 */}
          {productDetail && (
            <div className="hidden md:flex shrink-0 w-28 flex-col items-center gap-1.5">
              {productDetail.image_url && (
                <div
                  className="w-28 h-28 rounded-xl overflow-hidden bg-gray-100 cursor-zoom-in"
                  onClick={() => onOpenLightbox(productDetail.image_url!)}
                >
                  <img
                    src={productDetail.image_url}
                    alt={productDetail.name}
                    className="w-full h-full object-cover"
                  />
                </div>
              )}
              {productDetail.flower_colors?.length > 0 && (
                <div className="flex gap-1 flex-wrap justify-center">
                  {productDetail.flower_colors.map((color) => (
                    <span
                      key={color}
                      className={`w-4 h-4 rounded-full shrink-0 border ${color === "흰색" ? "border-gray-300 shadow-sm" : "border-gray-200"}`}
                      style={{ backgroundColor: FLOWER_COLOR_MAP[color] ?? "#e5e7eb" }}
                      title={color}
                    />
                  ))}
                </div>
              )}
              {productDetail.wrapping_color && (
                <p className="text-xs text-gray-400 text-center">{productDetail.wrapping_color}</p>
              )}
            </div>
          )}

          <div className={`flex-1 min-w-0 ${mobileSummary ? "-mx-4 px-4 border-b-8 border-gray-100" : "space-y-2"}`}>
            {/* 취소 사유 — 취소된 예약은 가장 먼저 봐야 해서 맨 위 */}
            {r.status === "취소" && r.cancel_reason && (
              <SectionCard>
                <Row label="취소 사유"><span className="text-red-500">{r.cancel_reason}</span></Row>
              </SectionCard>
            )}

            {/* 주문자 */}
            <SectionCard>
              {/* 모바일 상세에서만 이름 (정보 표시만 — 손님 정보는 창 제목의 이름을 눌러 연다) */}
              {mobileSummary && <Row label="이름">{r.orderer_name}</Row>}
              <Row label="연락처">
                {r.orderer_phone ? (
                  <span className="flex items-center gap-1">
                    {formatPhone(r.orderer_phone)}
                    <CopyButton text={r.orderer_phone} />
                  </span>
                ) : (
                  // 네이버 예약 메일로 들어온 예약 — 메일에 연락처가 없다 (필요하면 수정에서 넣는다)
                  <span className="text-gray-400">연락처 없음{r.naver_booking_id ? " · 네이버 예약" : ""}</span>
                )}
              </Row>
            </SectionCard>

            {/* 제작 정보 — 선물 용도(상품을 해석하는 기준) → 상품·옵션·카드 문구 → 요청 사항(꼭 지킬 지시) 순 */}
            <SectionCard>
              {(r.recipient_gender || r.recipient_age || r.relationship || r.purpose || r.mood) && (
                <div className="pb-2 border-b border-gray-50">
                  <Row label="선물 용도">
                    {[r.recipient_gender, r.recipient_age, r.relationship, r.purpose, r.mood].filter(Boolean).join(" · ")}
                  </Row>
                </div>
              )}
                {r.items.map((item, i) => (
                  <div key={i} className={i > 0 ? "pt-2 border-t border-gray-50" : ""}>
                    <div className="flex gap-2 text-sm">
                      <span className="w-16 shrink-0 text-gray-400">{i === 0 ? "상품" : ""}</span>
                      <div className="flex-1 min-w-0 flex flex-col sm:flex-row sm:items-start sm:justify-between gap-1 sm:gap-2">
                        <div className="flex-1 min-w-0">
                          <span className="text-gray-800">
                            {item.name || item.type}
                            {/* 같은 상품 2개 이상 */}
                            {(item.quantity ?? 1) >= 2 && <span className="ml-1 font-medium">× {item.quantity}</span>}
                            {item.name && item.type && item.name !== item.type && (
                              <span className="text-gray-400 ml-1">({item.type})</span>
                            )}
                          </span>
                          {item.product_options && <p className="text-xs text-gray-500 mt-0.5 break-keep">{item.product_options}</p>}
                          {item.memo && <p className="text-xs text-gray-400 mt-0.5">{item.memo}</p>}
                          {(item.shopping_bag && item.shopping_bag !== "없음" && item.shopping_bag !== "미포함") && (
                            <p className="text-xs text-gray-400 mt-0.5">쇼핑백 {item.shopping_bag}</p>
                          )}
                          {(item.preservative && item.preservative !== "없음" && item.preservative !== "미포함") && (
                            <p className="text-xs text-gray-400 mt-0.5">생화 수명연장제 {item.preservative}</p>
                          )}
                          {(item.message_card && item.message_card !== "없음" && item.message_card !== "미포함") && (
                            <div className="mt-1 space-y-0.5">
                              <p className="text-xs text-gray-400">메시지카드 {item.message_card}</p>
                              {item.message_card_content && (
                                <p className="text-xs text-gray-500 flex items-start gap-1">
                                  <span className="whitespace-pre-wrap">{item.message_card_content}</span>
                                  <CopyButton text={item.message_card_content} />
                                </p>
                              )}
                            </div>
                          )}
                        </div>
                      </div>
                    </div>
                  </div>
                ))}
              {r.prepared_color && (
                // 손님이 고른 꽃 색 (가까운 날은 당일 주문 가능 색, 그 이후는 모든 색 중에서) — 만들 때 꼭 봐야 해서 요청 사항 바로 위에
                <div className="pt-2 border-t border-gray-50">
                  <Row label="꽃 색상">
                    <span className="inline-flex items-center gap-1.5 text-gray-800">
                      {/* 색 동그라미 — '사장님께 맡길게요'는 색이 없어 동그라미 없이 */}
                      {FLOWER_COLOR_MAP[r.prepared_color] && (
                        <span className="w-3.5 h-3.5 rounded-full border border-black/10 shrink-0" style={{ background: FLOWER_COLOR_MAP[r.prepared_color] }} />
                      )}
                      {r.prepared_color}
                    </span>
                  </Row>
                </div>
              )}
              {r.requests && (
                <div className="pt-2 border-t border-gray-50">
                  <Row label="요청 사항"><span className="whitespace-pre-wrap">{r.requests}</span></Row>
                </div>
              )}
              {/* 확정할 때 손님께 보낸 안내 사항 (확정 알림톡에 함께 갔다) */}
              {r.confirm_notice && (
                <div className="pt-2 border-t border-gray-50">
                  <Row label="보낸 안내"><span className="whitespace-pre-wrap">{r.confirm_notice}</span></Row>
                </div>
              )}
            </SectionCard>

            {/* 배송 정보 — 수령 방법(픽업·배송)은 예약 줄·모바일 상세 맨 위 칸에 보여서 여기서는 배송일 때만 */}
            {r.delivery_type === "배송" && (
              <SectionCard>
                <Row label="받는 분">
                  <span className="flex items-center gap-1">
                    {r.recipient_name} / {formatPhone(r.recipient_phone ?? "")}
                    <CopyButton text={r.recipient_phone ?? ""} />
                  </span>
                </Row>
                <Row label="배송 주소">
                  <span className="flex items-center gap-1 flex-wrap">
                    {r.address} {r.address_detail}
                    <CopyButton text={`${r.address} ${r.address_detail ?? ""}`.trim()} />
                  </span>
                </Row>
                <Row label="배송비">
                  {editingDeliveryFee ? (
                    <div className="flex items-center gap-2">
                      <input
                        type="text"
                        inputMode="numeric"
                        value={deliveryFeeInput}
                        onChange={(e) => setDeliveryFeeInput(e.target.value.replace(/\D/g, ""))}
                        onClick={(e) => e.stopPropagation()}
                        placeholder="0"
                        className="w-24 border border-gray-200 rounded-lg px-2 py-1 text-xs focus:outline-none focus:border-gold-400"
                        autoFocus
                      />
                      <span className="text-xs text-gray-400">원</span>
                      <button type="button" onClick={(e) => { e.stopPropagation(); onSaveDeliveryFee(r, deliveryFeeInput); setEditingDeliveryFee(false); }} className="text-xs px-2.5 py-1 bg-gold-500 text-white rounded-lg hover:bg-gold-600 transition-colors">저장</button>
                      <button type="button" onClick={(e) => { e.stopPropagation(); setEditingDeliveryFee(false); }} className="text-xs px-2.5 py-1 border border-gray-200 text-gray-500 rounded-lg hover:border-gray-400 transition-colors">취소</button>
                    </div>
                  ) : (
                    <span className="flex items-center gap-2">
                      {r.delivery_fee != null ? `${r.delivery_fee.toLocaleString()}원` : ""}
                      <button type="button" onClick={(e) => { e.stopPropagation(); setDeliveryFeeInput(r.delivery_fee != null ? String(r.delivery_fee) : ""); setEditingDeliveryFee(true); }} className="text-xs px-2 py-0.5 border border-gray-200 text-gray-400 rounded-md hover:border-gray-400 hover:text-gray-600 transition-colors">
                        {r.delivery_fee != null ? "수정" : "+ 추가"}
                      </button>
                    </span>
                  )}
                </Row>
              </SectionCard>
            )}

            {/* 결제 — 상품별 금액·옵션 + 배송비 = 총 금액을 영수증처럼 쌓고, 결제 링크는 그 금액 바로 아래에서 만든다 */}
            <SectionCard>
              <div className="flex items-center justify-between text-sm">
                <span className="text-gray-400">결제</span>
                <span className="flex items-center gap-1.5">
                  {/* 결제 방법 — 무통장 입금만 저장되고, 비어 있으면 카드·간편결제 */}
                  <span className={`inline-flex items-center px-2 py-0.5 rounded-full text-xs font-medium ${isTransfer ? "bg-amber-50 text-amber-700" : "bg-gray-50 text-gray-500"}`}>
                    {isTransfer ? "계좌이체" : "카드·간편결제"}
                  </span>
                  <span className={`inline-flex items-center px-2 py-0.5 rounded-full text-xs font-medium ${r.paid ? "bg-green-50 text-green-600" : "bg-gray-100 text-gray-400"}`}>
                    {r.paid ? "결제완료" : isTransfer ? "입금 대기" : "미결제"}
                  </span>
                </span>
              </div>
              {isTransfer && !receiptRequested && (
                <div className="flex justify-between text-sm text-gray-600">
                  <span>현금영수증</span>
                  <span className="text-right">신청 안 함</span>
                </div>
              )}
              {/* 현금영수증 신청 — 번호·금액 복사 → 홈택스에서 발행 → '발행 완료'로 표시 (대시보드 '발행할 현금영수증'에서 빠진다) */}
              {receiptRequested && (
                <div className={`rounded-lg px-3 py-2.5 space-y-2 ${r.cash_receipt_issued_at ? "bg-gray-50" : r.paid ? "bg-amber-50/70" : "bg-gray-50"}`}>
                  <div className="flex items-center justify-between text-sm">
                    <span className="text-gray-600">현금영수증</span>
                    <span
                      className={`inline-flex items-center px-2 py-0.5 rounded-full text-xs font-medium ${
                        r.cash_receipt_issued_at ? "bg-green-50 text-green-600" : r.paid ? "bg-amber-100 text-amber-700" : "bg-gray-100 text-gray-400"
                      }`}
                    >
                      {r.cash_receipt_issued_at
                        ? `발행 완료 ${new Date(r.cash_receipt_issued_at).getMonth() + 1}/${new Date(r.cash_receipt_issued_at).getDate()}`
                        : r.paid ? "발행 필요" : "입금 확인 후 발행"}
                    </span>
                  </div>
                  <div className="flex items-center justify-between text-sm text-gray-600">
                    <span className="text-gray-400">{r.cash_receipt_type}</span>
                    <span className="flex items-center tabular-nums">
                      {r.cash_receipt_type === "소득공제" ? formatReceiptPhone(r.cash_receipt_number) : formatBizNo(r.cash_receipt_number)}
                      {r.cash_receipt_number && <CopyButton text={r.cash_receipt_number} />}
                    </span>
                  </div>
                  <div className="flex items-center justify-between text-sm text-gray-600">
                    <span className="text-gray-400">발행 금액</span>
                    <span className="flex items-center tabular-nums">
                      {payAmount.toLocaleString()}원
                      <CopyButton text={String(payAmount)} />
                    </span>
                  </div>
                  {r.paid && onSetCashReceiptIssued && (
                    r.cash_receipt_issued_at ? (
                      <button
                        type="button"
                        disabled={savingReceipt}
                        onClick={(e) => { e.stopPropagation(); setReceiptIssued(false); }}
                        className="w-full text-xs text-gray-400 hover:text-gray-600 underline underline-offset-2 disabled:opacity-60 py-0.5"
                      >
                        {savingReceipt ? "변경 중..." : "발행 완료 표시 취소"}
                      </button>
                    ) : (
                      <div className="flex gap-2 pt-0.5">
                        <a
                          href={HOMETAX_URL}
                          target="_blank"
                          rel="noopener noreferrer"
                          onClick={(e) => e.stopPropagation()}
                          className="flex-1 inline-flex items-center justify-center gap-1 text-sm py-2 rounded-lg border border-gray-200 bg-white text-gray-700 hover:border-gray-400 transition-colors"
                        >
                          홈택스 열기
                          <svg className="w-3.5 h-3.5 text-gray-400" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2} aria-hidden><path strokeLinecap="round" strokeLinejoin="round" d="M13.5 6H5.25A2.25 2.25 0 0 0 3 8.25v10.5A2.25 2.25 0 0 0 5.25 21h10.5A2.25 2.25 0 0 0 18 18.75V10.5m-10.5 6L21 3m0 0h-5.25M21 3v5.25" /></svg>
                        </a>
                        <button
                          type="button"
                          disabled={savingReceipt}
                          onClick={(e) => { e.stopPropagation(); setReceiptIssued(true); }}
                          className="flex-1 inline-flex items-center justify-center gap-2 text-sm font-medium py-2 rounded-lg bg-gold-500 text-white hover:bg-gold-600 disabled:opacity-70 disabled:cursor-wait transition-colors"
                        >
                          {savingReceipt && <span className="w-4 h-4 rounded-full border-2 border-white border-t-transparent animate-spin" />}
                          {savingReceipt ? "저장 중..." : "발행 완료로 표시"}
                        </button>
                      </div>
                    )
                  )}
                </div>
              )}
              {isTransfer && !r.paid && onMarkPaid && (
                // 무통장 입금 — 입금을 확인하면 결제완료로 바꾼다
                <button
                  type="button"
                  disabled={markingPaid}
                  onClick={async (e) => {
                    e.stopPropagation();
                    setMarkingPaid(true);
                    try {
                      await onMarkPaid(r);
                    } finally {
                      setMarkingPaid(false);
                    }
                  }}
                  className="w-full inline-flex items-center justify-center gap-2 text-sm font-medium py-2 rounded-lg bg-green-50 text-green-700 border border-green-200 hover:bg-green-100 disabled:opacity-70 disabled:cursor-wait transition-colors"
                >
                  {markingPaid && <span className="w-4 h-4 rounded-full border-2 border-green-600 border-t-transparent animate-spin" />}
                  {markingPaid ? "결제완료로 변경 중..." : "입금 확인 (결제완료로 변경)"}
                </button>
              )}
              {/* 결제 내역 — 상품마다(같은 상품 여러 개는 × 개수) 금액을 나누고, 그 아래에 옵션을 한 줄씩 */}
              {(() => {
                const optionLines = (item: (typeof r.items)[number]) =>
                  ([
                    ["메시지카드", messageCardPrice, addonCount(item.message_card)],
                    ["쇼핑백", shoppingBagPrice, addonCount(item.shopping_bag)],
                    ["생화 수명연장제", preservativePrice, addonCount(item.preservative)],
                  ] as const).filter(([, price, n]) => price > 0 && n > 0);
                const itemsSum = r.items.reduce(
                  (sum, item) => sum + item.price * (item.quantity ?? 1) + optionLines(item).reduce((s, [, price, n]) => s + price * n, 0),
                  0
                );
                // 주문 뒤 옵션 가격을 바꿨거나 금액을 직접 고친 경우 — 저장된 금액과 맞추는 줄 (총 금액은 늘 저장된 결제 금액)
                const adjust = productsTotal - itemsSum;
                return (
                  <div className="space-y-1.5">
                    {r.items.map((item, i) => {
                      const qty = item.quantity ?? 1;
                      return (
                        <div key={i} className="space-y-1">
                          <div className="flex justify-between gap-3 text-sm text-gray-700">
                            <span className="min-w-0 break-keep">
                              {item.name || item.type}
                              {qty >= 2 && <span className="text-gray-400"> × {qty}</span>}
                            </span>
                            <span className="shrink-0">{(item.price * qty).toLocaleString()}원</span>
                          </div>
                          {optionLines(item).map(([label, price, n]) => (
                            <div key={label} className="flex justify-between gap-3 text-xs text-gray-400 pl-3">
                              <span>{label}{n >= 2 ? ` × ${n}` : ""}</span>
                              <span className="shrink-0">+{(price * n).toLocaleString()}원</span>
                            </div>
                          ))}
                        </div>
                      );
                    })}
                    {adjust !== 0 && (
                      <div className="flex justify-between gap-3 text-xs text-gray-400">
                        <span>금액 조정</span>
                        <span className="shrink-0">{adjust > 0 ? "+" : "−"}{Math.abs(adjust).toLocaleString()}원</span>
                      </div>
                    )}
                  </div>
                );
              })()}
              {isDelivery && (
                <div className="flex justify-between text-sm text-gray-600">
                  <span>배송비</span>
                  <span>{deliveryFeeMissing ? "미정" : `+${deliveryFeeAmount.toLocaleString()}원`}</span>
                </div>
              )}
              <div className="pt-2 border-t border-gray-100 flex items-center justify-between">
                {/* 이미 결제됐을 수도, 아직일 수도 있어 '결제 금액' 대신 '총 금액' */}
                <span className="text-sm font-medium text-gray-700">총 금액</span>
                <span className="text-base font-bold text-gray-900">{payAmount.toLocaleString()}원</span>
              </div>
              {!r.paid && !isTransfer && (
                <>
                  {deliveryFeeMissing && (
                    <p className="text-xs text-amber-700 bg-amber-50 rounded-lg px-3 py-2">배송비가 아직 없어요. 결제 링크를 만들기 전에 위에서 배송비를 넣어주세요.</p>
                  )}
                  {payLinkEnabled ? (
                  <button
                    type="button"
                    data-coach="rv-paylink"
                    onClick={(e) => { e.stopPropagation(); setShowPayLinkModal(true); }}
                    className="w-full flex items-center justify-center gap-1.5 text-sm font-medium py-2 rounded-lg bg-gold-500/10 text-gold-600 border border-gold-400/60 hover:bg-gold-500/20 active:bg-gold-500/20 transition-all"
                  >
                    <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                      <path strokeLinecap="round" strokeLinejoin="round" d="M13.19 8.688a4.5 4.5 0 011.242 7.244l-4.5 4.5a4.5 4.5 0 01-6.364-6.364l1.757-1.757m13.35-.622l1.757-1.757a4.5 4.5 0 00-6.364-6.364l-4.5 4.5a4.5 4.5 0 001.242 7.244" />
                    </svg>
                    이 금액으로 결제 링크 만들기
                  </button>
                  ) : (
                    // 판매 신청 승인 전 — 같은 버튼을 회색·자물쇠로 보여 주고(눌리지 않음) 바로 아래 안내 한 줄
                    <div className="space-y-1.5">
                      <button
                        type="button"
                        disabled
                        aria-disabled
                        className="w-full flex items-center justify-center gap-1.5 text-sm font-medium py-2 rounded-lg bg-gray-50 text-gray-400 border border-gray-200 cursor-not-allowed"
                      >
                        <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2} aria-hidden>
                          <path strokeLinecap="round" strokeLinejoin="round" d="M16.5 10.5V6.75a4.5 4.5 0 1 0-9 0v3.75m-.75 11.25h10.5a2.25 2.25 0 0 0 2.25-2.25v-6.75a2.25 2.25 0 0 0-2.25-2.25H6.75a2.25 2.25 0 0 0-2.25 2.25v6.75a2.25 2.25 0 0 0 2.25 2.25Z" />
                        </svg>
                        이 금액으로 결제 링크 만들기
                      </button>
                      <p className="text-xs text-gray-400 text-center">판매 신청이 승인되면 카드 결제 링크를 보낼 수 있어요.</p>
                    </div>
                  )}
                </>
              )}
            </SectionCard>

            {/* 주문 정보 — 채널·주문 경로·유입·접수 시각·예약번호 (기록용, 늘 펼쳐서 보여 준다) */}
            <SectionCard>
              <p className="text-sm font-medium text-gray-900">주문 정보</p>
              {r.channel && <Row label="채널">{r.channel}</Row>}
              <Row label="주문 경로">
                <span className="inline-flex items-center gap-1 align-middle">
                  {ORDER_PATH_LABEL[r.order_path as OrderPath] ?? "—"}
                  {/* 이름만으로 어떤 주문인지 헷갈리지 않게 — (i)를 누르면 그 경로의 한 줄 설명 */}
                  {ORDER_PATH_DESC[r.order_path as OrderPath] && (
                    <InfoTip label="주문 경로 설명">{ORDER_PATH_DESC[r.order_path as OrderPath]}</InfoTip>
                  )}
                </span>
              </Row>
              {/* 유입 — 손님이 직접 한 주문만 (사장님 추가·링크결제는 유입이 없어 줄을 뺀다) */}
              {r.order_path !== "manual" && r.order_path !== "pay_link" && <Row label="유입">{trafficSourceLabel(r.traffic_source)}</Row>}
              {/* 문의 — 같은 손님이 주문 전 7일 안에 첫 화면 '궁금한 게 있어요'로 물어봤으면 */}
              {r.inquiry_via && <Row label="문의">{r.inquiry_via === "ai" ? "AI 답변을 보고 주문" : "사장님께 문의한 뒤 주문"}</Row>}
              {r.created_at && <Row label="접수">{formatDateTime(r.created_at)}</Row>}
              {r.naver_booking_id && <Row label="예약번호">{r.naver_booking_id} <span className="text-gray-400">(네이버)</span></Row>}
            </SectionCard>
          </div>
        </div>
        </FlatSectionContext.Provider>

        {/* 참고 이미지 */}
        {refImages.length > 0 && (
          <div className="flex gap-2 pt-1">
            {refImages.map((url, i) => (
              <img
                key={i}
                src={url}
                alt={`참고 이미지 ${i + 1}`}
                onClick={() => setLightboxIndex(i)}
                className="w-20 h-20 object-cover rounded-xl border border-gray-100 cursor-zoom-in hover:opacity-90 transition-opacity"
              />
            ))}
          </div>
        )}

        {/* 완성 사진 — 제작 완료 뒤에도 올리고·공개를 바꾸고·지울 수 있다 */}
        {companyId && (r.status === "제작완료" || r.status === "픽업/배송완료") && (
          <div className="pt-1 space-y-2">
            <p className="text-sm font-medium text-gray-700">완성 사진</p>
            <FinishedPhotos reservationId={r.id} companyId={companyId} productId={photoProductId} />
          </div>
        )}

        {/* 모바일 — 창 맨 아래 고정: 지금 할 다음 단계를 큰 버튼 하나로, 나머지(바로 완료·취소)는 작은 글씨 버튼 */}
        {mobileSummary ? (() => {
          const doneLabel = r.delivery_type === "배송" ? "배송 완료" : "픽업 완료";
          const NEXT: Record<string, { status: string; label: string } | undefined> = {
            미확인: { status: "준비중", label: "예약 확정" },
            준비중: { status: "제작완료", label: "제작 완료" },
            제작완료: { status: "픽업/배송완료", label: doneLabel },
          };
          const nextStep = NEXT[r.status];
          const others: { status: string; label: string; danger?: boolean }[] = [
            ...(r.status === "준비중" ? [{ status: "픽업/배송완료", label: `바로 ${doneLabel}` }] : []),
            ...(r.status !== "취소" ? [{ status: "취소", label: "예약 취소", danger: true }] : []),
          ];
          // 완료·취소된 예약 — 더 누를 단계가 없으니 고정 줄을 두지 않는다. 완료된 예약의 취소는 드물어 본문 맨 끝에 작게
          if (!nextStep) return (
            <div className="pt-2 pb-[max(1rem,env(safe-area-inset-bottom))] text-center">
              {r.status !== "취소" && (
                <button
                  type="button"
                  onClick={(e) => { e.stopPropagation(); handleStatusChange("취소"); }} disabled={!!updating}
                  className="px-2 py-1.5 rounded-lg text-xs text-red-400 active:bg-red-50 disabled:opacity-50"
                >
                  {updating === "취소" ? "취소 처리 중..." : "예약 취소"}
                </button>
              )}
            </div>
          );
          return (
            <div className="sticky bottom-0 z-10 -mx-4 px-4 pt-3 pb-[max(1rem,env(safe-area-inset-bottom))] bg-white border-t border-gray-100 space-y-2">
                <button
                  type="button"
                  onClick={(e) => { e.stopPropagation(); handleStatusChange(nextStep.status); }}
                  disabled={!!updating}
                  className="w-full h-12 inline-flex items-center justify-center gap-2 rounded-xl bg-gold-500 text-white text-base font-semibold active:bg-gold-600 disabled:opacity-80 disabled:cursor-wait transition-colors"
                >
                  {updating === nextStep.status && <span className="w-5 h-5 rounded-full border-2 border-white border-t-transparent animate-spin" />}
                  {updating === nextStep.status ? `${nextStep.label} 처리 중...` : nextStep.label}
                </button>
              {others.length > 0 && (
                <div className="flex items-center justify-center gap-1 text-sm">
                  {others.map((o, i) => (
                    <span key={o.status} className="inline-flex items-center gap-1">
                      {i > 0 && <span className="text-gray-300">·</span>}
                      <button
                        type="button"
                        onClick={(e) => { e.stopPropagation(); handleStatusChange(o.status); }}
                  disabled={!!updating}
                        className={`px-2 py-1.5 rounded-lg disabled:opacity-50 ${o.danger ? "text-red-400 active:bg-red-50" : "text-gray-500 active:bg-gray-100"}`}
                      >
                        {o.label}
                      </button>
                    </span>
                  ))}
                </div>
              )}
            </div>
          );
        })() : (
        // PC 하단: 상태 변경(또는 미확인일 때 확정/취소 버튼) + 수정/삭제
        <div className="flex items-center gap-2 pt-1">
          {r.status === "미확인" ? (
            <div className="flex gap-2 flex-1">
              <button
                type="button"
                onClick={(e) => { e.stopPropagation(); handleStatusChange("준비중"); }}
                disabled={!!updating}
                className="flex-1 inline-flex items-center justify-center gap-2 bg-gold-500 text-white py-2.5 rounded-xl text-sm font-medium hover:bg-gold-600 disabled:opacity-80 disabled:cursor-wait transition-colors"
              >
                {updating === "준비중" && <span className="w-4 h-4 rounded-full border-2 border-white border-t-transparent animate-spin" />}
                {updating === "준비중" ? "확정하는 중..." : "예약 확정"}
              </button>
              <button
                type="button"
                onClick={(e) => { e.stopPropagation(); handleStatusChange("취소"); }}
                disabled={!!updating}
                className="flex-1 inline-flex items-center justify-center gap-2 border border-red-200 text-red-500 py-2.5 rounded-xl text-sm font-medium hover:bg-red-50 disabled:opacity-60 disabled:cursor-wait transition-colors"
              >
                {updating === "취소" && <span className="w-4 h-4 rounded-full border-2 border-red-400 border-t-transparent animate-spin" />}
                {updating === "취소" ? "취소하는 중..." : "예약 취소"}
              </button>
            </div>
          ) : (
            <>
              <span className="text-xs text-gray-500 shrink-0">상태 변경</span>
              <div ref={statusDropdownRef} className="relative">
                <button
                  type="button"
                  disabled={r.status === "취소" || !!updating}
                  onClick={(e) => { e.stopPropagation(); setStatusDropdownOpen((v) => !v); }}
                  className={`flex items-center gap-1.5 px-2.5 py-1 rounded-lg border text-[11px] font-medium transition-colors disabled:cursor-not-allowed bg-white border-gray-200 hover:border-gray-400 ${updating ? "disabled:cursor-wait" : "disabled:opacity-40"} ${STATUS_STYLE[updating ?? r.status]?.text ?? "text-gray-600"}`}
                >
                  {/* 바꾸는 중이면 바꿀 상태를 로딩과 함께 보여준다 */}
                  {updating ? (
                    <span className="w-3 h-3 rounded-full border-2 border-current border-t-transparent animate-spin shrink-0" />
                  ) : (
                    <span className={`w-1.5 h-1.5 rounded-full shrink-0 ${STATUS_STYLE[r.status]?.dot ?? "bg-gray-400"}`} />
                  )}
                  {updating ? `${updating} 변경 중...` : r.status}
                  <svg className="w-3 h-3 text-gray-400" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2.5}><path strokeLinecap="round" strokeLinejoin="round" d="M19 9l-7 7-7-7" /></svg>
                </button>
                {statusDropdownOpen && (
                  <div className="absolute left-0 bottom-full mb-1 bg-white border border-gray-200 rounded-xl shadow-lg py-1 z-20 min-w-[120px]" onClick={(e) => e.stopPropagation()}>
                    {STATUS_OPTIONS.map((s) => (
                      <button
                        key={s}
                        type="button"
                        onClick={() => { setStatusDropdownOpen(false); handleStatusChange(s); }}
                        className={`w-full flex items-center gap-2 px-3 py-1.5 text-[11px] transition-colors ${s === r.status ? "font-semibold" : ""} ${STATUS_STYLE[s]?.text ?? "text-gray-600"} ${STATUS_STYLE[s]?.bg ?? ""}`}
                      >
                        <span className={`w-1.5 h-1.5 rounded-full shrink-0 ${STATUS_STYLE[s]?.dot ?? "bg-gray-400"}`} />
                        {s}
                      </button>
                    ))}
                  </div>
                )}
              </div>
            </>
          )}
          <div className="ml-auto hidden md:flex gap-1.5 items-center">
            <button
              type="button"
              onClick={(e) => { e.stopPropagation(); onEdit(r); }}
              aria-label="수정"
              title="수정"
              // 휴대폰 카드를 밀면 나오는 버튼과 같은 계열 — 수정 파랑 (바탕 없이 아이콘 색만, 올리면 연한 바탕)
              className="w-7 h-7 flex items-center justify-center rounded-lg text-blue-400 hover:bg-blue-50 hover:text-blue-500 transition-colors"
            >
              <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.8}>
                <path strokeLinecap="round" strokeLinejoin="round" d="M16.862 4.487l1.687-1.688a1.875 1.875 0 112.652 2.652L6.832 19.82a4.5 4.5 0 01-1.897 1.13l-2.685.8.8-2.685a4.5 4.5 0 011.13-1.897L16.863 4.487z" />
              </svg>
            </button>
            {canDeleteReservation(r) && (
            <button
              type="button"
              onClick={(e) => { e.stopPropagation(); onDelete(r.id); }}
              disabled={deleting}
              aria-label={deleting ? "삭제하는 중" : "삭제"}
              title="삭제"
              className="w-7 h-7 flex items-center justify-center rounded-lg text-red-400 hover:bg-red-50 hover:text-red-500 disabled:cursor-wait transition-colors"
            >
              {deleting ? (
                <span className="w-4 h-4 rounded-full border-2 border-red-400 border-t-transparent animate-spin" />
              ) : (
              <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.8}>
                <path strokeLinecap="round" strokeLinejoin="round" d="M14.74 9l-.346 9m-4.788 0L9.26 9m9.968-3.21c.342.052.682.107 1.022.166m-1.022-.165L18.16 19.673a2.25 2.25 0 01-2.244 2.077H8.084a2.25 2.25 0 01-2.244-2.077L4.772 5.79m14.456 0a48.108 48.108 0 00-3.478-.397m-12 .562c.34-.059.68-.114 1.022-.165m0 0a48.11 48.11 0 013.478-.397m7.5 0v-.916c0-1.18-.91-2.164-2.09-2.201a51.964 51.964 0 00-3.32 0c-1.18.037-2.09 1.022-2.09 2.201v.916m7.5 0a48.667 48.667 0 00-7.5 0" />
              </svg>
              )}
            </button>
            )}
          </div>
        </div>
        )}

      </div>
    </>
  );
}
