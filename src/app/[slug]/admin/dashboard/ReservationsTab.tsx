"use client";

import React, { useState, useEffect, useRef, Dispatch, SetStateAction } from "react";
import { createClient } from "@/lib/supabase/client";
import AddReservationModal from "./AddReservationModal";
import { Reservation, SortKey, canDeleteReservation, DELETE_BLOCKED_MESSAGE } from "./reservations/types";
import type { CompanySettings } from "./companySettings";
import { STATUS_ROW_BG, STATUS_LEGEND, PAGE_SIZE, WEEKDAYS as WEEKDAY_NAMES } from "./reservations/constants";
import ReservationDetail from "./reservations/ReservationDetail";
import CustomerProfileModal from "./reservations/CustomerProfileModal";
import { formatDateHeader, formatTimeOnly } from "./reservations/utils";
import type { DateOverrides } from "@/lib/businessHours";
import Pagination from "@/components/admin/Pagination";
import ChannelLogo from "./reservations/ChannelLogo";
import WeekStrip, { WEEK_STRIP_DAYS, addDays, type WeekRow } from "./reservations/WeekStrip";
import { CASH_RECEIPT_FILTER, needsCashReceipt } from "@/lib/payment";

const ACTION_WIDTH = 116;

function SwipeableReservationCard({
  children,
  onEdit,
  onDelete,
  deleting,
}: {
  children: React.ReactNode;
  onEdit: () => void;
  onDelete: () => void;
  deleting?: boolean;
}) {
  const [offset, setOffset] = useState(0);
  const startX = useRef(0);
  const startOffset = useRef(0);
  const liveOffset = useRef(0);
  const isDragging = useRef(false);
  const cardRef = useRef<HTMLDivElement>(null);

  const handleTouchStart = (e: React.TouchEvent) => {
    startX.current = e.touches[0].clientX;
    startOffset.current = liveOffset.current;
    isDragging.current = true;
  };

  const handleTouchMove = (e: React.TouchEvent) => {
    if (!isDragging.current) return;
    const dx = e.touches[0].clientX - startX.current;
    const next = Math.max(-ACTION_WIDTH, Math.min(0, startOffset.current + dx));
    liveOffset.current = next;
    setOffset(next);
  };

  const handleTouchEnd = () => {
    isDragging.current = false;
    const snap = liveOffset.current < -(ACTION_WIDTH / 2) ? -ACTION_WIDTH : 0;
    liveOffset.current = snap;
    setOffset(snap);
  };

  return (
    <div className="relative overflow-hidden">
      {/* 액션 버튼 — 카드 뒤에 위치, 스와이프 시 드러남
          밀지 않을 땐 숨긴다 — 아이폰 사파리가 움직이는 카드 가장자리를 반투명하게 그려 뒤의 빨강·파랑이 1px 비쳐 보여서.
          닫힐 땐 카드가 돌아오는 0.2초 뒤에 숨겨 빈칸이 보이지 않게 */}
      <div
        className="absolute inset-y-0 right-0 flex items-stretch"
        style={{
          width: ACTION_WIDTH,
          visibility: offset === 0 ? "hidden" : "visible",
          transition: `visibility 0s linear ${offset === 0 ? "0.2s" : "0s"}`,
        }}
      >
        <button
          onPointerDown={(e) => e.stopPropagation()}
          onClick={(e) => { e.stopPropagation(); setOffset(0); liveOffset.current = 0; onEdit(); }}
          className="flex-1 flex flex-col items-center justify-center gap-1 bg-blue-500 text-white"
        >
          <svg xmlns="http://www.w3.org/2000/svg" className="w-5 h-5" fill="none" viewBox="0 0 24 24" strokeWidth={1.8} stroke="currentColor">
            <path strokeLinecap="round" strokeLinejoin="round" d="m16.862 4.487 1.687-1.688a1.875 1.875 0 1 1 2.652 2.652L10.582 16.07a4.5 4.5 0 0 1-1.897 1.13L6 18l.8-2.685a4.5 4.5 0 0 1 1.13-1.897l8.932-8.931Z" />
          </svg>
        </button>
        <button
          onPointerDown={(e) => e.stopPropagation()}
          onClick={(e) => { e.stopPropagation(); setOffset(0); liveOffset.current = 0; onDelete(); }}
          className="flex-1 flex items-center justify-center bg-red-500 text-white"
        >
          <svg xmlns="http://www.w3.org/2000/svg" className="w-5 h-5" fill="none" viewBox="0 0 24 24" strokeWidth={1.8} stroke="currentColor">
            <path strokeLinecap="round" strokeLinejoin="round" d="m14.74 9-.346 9m-4.788 0L9.26 9m9.968-3.21c.342.052.682.107 1.022.166m-1.022-.165L18.16 19.673a2.25 2.25 0 0 1-2.244 2.077H8.084a2.25 2.25 0 0 1-2.244-2.077L4.772 5.79m14.456 0a48.108 48.108 0 0 0-3.478-.397m-12 .562c.34-.059.68-.114 1.022-.165m0 0a48.11 48.11 0 0 1 3.478-.397m7.5 0v-.916c0-1.18-.91-2.164-2.09-2.201a51.964 51.964 0 0 0-3.32 0c-1.18.037-2.09 1.022-2.09 2.201v.916m7.5 0a48.667 48.667 0 0 0-7.5 0" />
          </svg>
        </button>
      </div>
      {/* 카드 본체 — z-10으로 버튼 위에 올라가 있다가 슬라이드로 버튼을 드러냄 */}
      <div
        ref={cardRef}
        style={{ transform: `translateX(${offset}px)`, transition: isDragging.current ? "none" : "transform 0.2s ease" }}
        className="relative z-10"
        onTouchStart={handleTouchStart}
        onTouchMove={handleTouchMove}
        onTouchEnd={handleTouchEnd}
      >
        {children}
      </div>
      {/* 삭제 중 — 카드를 덮어 로딩을 보여주고 다른 동작을 막는다 */}
      {deleting && (
        <div className="absolute inset-0 z-20 flex items-center justify-center gap-2 bg-white/75 text-sm text-gray-600">
          <span className="w-4 h-4 rounded-full border-2 border-red-400 border-t-transparent animate-spin" />
          삭제하는 중...
        </div>
      )}
    </div>
  );
}

interface Props {
  companyId: string;
  allReservations: Reservation[];
  setAllReservations: Dispatch<SetStateAction<Reservation[]>>;
  loading: boolean;
  onRefresh: () => void;
  /** 보고 있는 달이 바뀌면 호출 — 부모가 해당 달 예약만 다시 불러온다 */
  onMonthChange: (year: number, month: number) => void;
  settings: CompanySettings;
  /** 예약을 열어 보면 네이버 '확인 필요'를 끈다 */
  onCheckNaver?: (id?: string) => void;
  /** 위쪽 알림 종에서 고른 예약 — 그 달로 옮겨 상세를 연다 (nonce: 같은 예약을 다시 골라도) */
  openRequest?: { reservation: Reservation; nonce: number } | null;
  /** 요청을 처리했어요 — 탭이 다시 그려져도 같은 요청을 또 열지 않게 */
  onOpenRequestDone?: () => void;
  initialStatusFilter?: string;
  onClearStatusFilter?: () => void;
}

// 추가 옵션 뱃지 — 저장 값은 주문 방식마다 달라서('추가' / '1장'·'2개' / '미포함' / '서비스') 뱃지에는 세 가지로만 보여준다
//  · 하나라도 넣었으면 '추가'(초록) · 상품에 포함이면 '서비스'(보라) · 그 외 '없음'
// 단, 같은 상품을 2개 이상 산 줄은 옵션도 몇 개인지가 의미 있으니 '2개'·'1장'처럼 개수로 보여준다
function optionBadge(v?: string | null): "추가" | "서비스" | "없음" {
  if (!v || v === "없음" || v === "미포함") return "없음";
  if (v === "서비스") return "서비스";
  if (v === "추가") return "추가";
  const n = Number(v.match(/^(\d+)/)?.[1] ?? 0);
  return n > 0 ? "추가" : "없음";
}
const OptionBadge = ({ v, qty = 1 }: { v?: string | null; qty?: number }) => {
  const b = optionBadge(v);
  // 수량 2개 이상인 줄 — 저장된 개수(예: 2개, 1장)를 그대로
  const label = b === "추가" && qty >= 2 && v && /^\d/.test(v) ? v : b;
  return b === "없음" ? (
    <span className="text-xs text-gray-300">없음</span>
  ) : (
    <span className={`text-xs font-medium px-2 py-0.5 rounded-full whitespace-nowrap ${b === "추가" ? "border border-green-500 text-green-600" : "border border-purple-400 text-purple-500"}`}>{label}</span>
  );
};
/** 상품 이름 — 같은 상품 2개 이상이면 '× 2' */
const itemLabel = (item?: { name?: string; type?: string; quantity?: number }, fallback = "—") => {
  const name = item?.name || item?.type || fallback;
  return item?.quantity && item.quantity >= 2 ? `${name} × ${item.quantity}` : name;
};

export default function ReservationsTab({ companyId, allReservations, setAllReservations, loading, onRefresh, onMonthChange, settings, initialStatusFilter, onClearStatusFilter, onCheckNaver, openRequest, onOpenRequestDone }: Props) {
  // 예약을 열어 보면 '확인 필요'를 끈다
  const openedCheck = (r: Reservation) => { if (r.naver_unchecked || r.pay_unchecked) onCheckNaver?.(r.id); };
  // 알림에서 고른 예약 — 그 달로 옮겨 불러온 뒤 상세를 연다
  const [pendingOpenId, setPendingOpenId] = useState<string | null>(null);
  const [page, setPage] = useState(1);
  const sortKey: SortKey = "desired_date";
  const [expandedId, setExpandedId] = useState<string | null>(null);
  const [mobileDetailId, setMobileDetailId] = useState<string | null>(null);
  const [editingReservation, setEditingReservation] = useState<Reservation | null>(null);
  const [lightboxUrl, setLightboxUrl] = useState<string | null>(null);
  const [showAddModal, setShowAddModal] = useState(false);
  const [viewYear, setViewYear] = useState(() => new Date().getFullYear());
  const [viewMonth, setViewMonth] = useState(() => new Date().getMonth() + 1);
  const [showPast, setShowPast] = useState(() => !!initialStatusFilter);
  const [statusFilter, setStatusFilter] = useState<string | undefined>(initialStatusFilter);
  // 7일 날짜 줄에서 고른 날짜 — 고르면 목록이 그날만
  const [selectedDate, setSelectedDate] = useState<string | null>(null);
  const [profileModal, setProfileModal] = useState<{ profileId: string; name: string; phone: string } | null>(null);
  const [itemStatusPopover, setItemStatusPopover] = useState<{ reservationId: string; itemIdx: number; x: number; y: number } | null>(null);
  const [messageCardEnabled, setMessageCardEnabled] = useState(false);
  const [messageCardPrice, setMessageCardPrice] = useState(0);
  const [shoppingBagEnabled, setShoppingBagEnabled] = useState(false);
  const [shoppingBagPrice, setShoppingBagPrice] = useState(0);
  const [preservativeEnabled, setPreservativeEnabled] = useState(false);
  const [preservativePrice, setPreservativePrice] = useState(0);

  // 예약 목록 추가 옵션 칸 — 판매 설정에서 활성화한 옵션만 (쇼핑백·메시지카드·수명연장제). 비활성화하면 칸도 빠진다 (예약 상세에는 그대로)
  const optionCols = ([
    { key: "shopping_bag", label: "쇼핑백", on: shoppingBagEnabled },
    { key: "message_card", label: "메시지카드", on: messageCardEnabled },
    { key: "preservative", label: "수명연장제", on: preservativeEnabled },
  ] as const).filter((c) => c.on);
  const [customProductTypes, setCustomProductTypes] = useState<string[]>([]);
  const [businessHours, setBusinessHours] = useState<Record<string, { closed: boolean; open: string; close: string }>>({});
  const [closedDates, setClosedDates] = useState<string[]>([]);
  const [dateOverrides, setDateOverrides] = useState<DateOverrides>({});

  // ── 예약자 검색 (이름·전화번호, 전체 기간) ──
  // 돋보기를 누르면 입력칸이 펼쳐지고, 검색 결과는 allReservations에 합쳐 넣어 수정·삭제·상태 변경이 그대로 동작하게 한다.
  // (월 보기는 해당 달 예약만 걸러 보여주므로 다른 달 검색 결과가 섞이지 않는다)
  const [searchOpen, setSearchOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState("");
  const [searchIds, setSearchIds] = useState<string[] | null>(null); // null = 검색 중 아님
  const [searching, setSearching] = useState(false);
  const searchInputRef = useRef<HTMLInputElement>(null);
  const searchRequestId = useRef(0);

  const supabase = createClient();

  // 매장 설정은 대시보드가 한 번 받아둔 값을 사용 (DB 재조회 없음)
  useEffect(() => {
    setMessageCardEnabled(settings.message_card_enabled ?? false);
    setMessageCardPrice(settings.message_card_price ?? 0);
    setShoppingBagEnabled(settings.shopping_bag_enabled ?? false);
    setShoppingBagPrice(settings.shopping_bag_price ?? 0);
    setPreservativeEnabled(settings.preservative_enabled ?? false);
    setPreservativePrice(settings.preservative_price ?? 0);
    if (settings.business_hours) setBusinessHours(settings.business_hours as Record<string, { closed: boolean; open: string; close: string }>);
    if (settings.closed_dates) setClosedDates(settings.closed_dates as string[]);
    if (settings.date_overrides) setDateOverrides(settings.date_overrides as DateOverrides);
  }, [settings]);

  // 검색어 판별: 숫자·하이픈·공백만이면 전화번호(숫자 4자리 이상), 아니면 이름(2글자 이상)
  const parseSearch = (q: string): { kind: "phone" | "name"; value: string } | null => {
    const t = q.trim();
    if (/^[\d\s-]+$/.test(t)) {
      const digits = t.replace(/\D/g, "");
      return digits.length >= 4 ? { kind: "phone", value: digits } : null;
    }
    return t.length >= 2 ? { kind: "name", value: t } : null;
  };

  const runSearch = async (q: string) => {
    const parsed = parseSearch(q);
    const requestId = ++searchRequestId.current;
    if (!parsed) {
      setSearchIds(null);
      setSearching(false);
      return;
    }
    setSearching(true);
    // LIKE 특수문자(% _ \)는 글자 그대로 찾도록 이스케이프
    const pattern = `%${parsed.value.replace(/[\\%_]/g, (c) => `\\${c}`)}%`;
    const { data, error } = await supabase
      .from("reservations")
      .select("*")
      .eq("company_id", companyId)
      .is("deleted_at", null)
      .ilike(parsed.kind === "phone" ? "orderer_phone" : "orderer_name", pattern)
      .order("desired_date", { ascending: false })
      .limit(100);
    // 빠르게 타이핑할 때 늦게 온 이전 검색 결과가 덮어쓰지 않도록 최신 요청만 반영
    if (requestId !== searchRequestId.current) return;
    if (error) console.error("[ReservationsTab] 예약 검색 실패:", error.message);
    const rows = (data as Reservation[] | null) ?? [];
    setAllReservations((prev) => {
      const byId = new Map(prev.map((r) => [r.id, r]));
      for (const r of rows) byId.set(r.id, r);
      return [...byId.values()];
    });
    setSearchIds(rows.map((r) => r.id));
    setSearching(false);
    setPage(1);
  };

  // 입력이 멈추고 0.3초 뒤 검색
  useEffect(() => {
    const t = setTimeout(() => runSearch(searchQuery), 300);
    return () => clearTimeout(t);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [searchQuery]);

  // 새로고침·수정 저장 등으로 목록이 월 단위로 다시 불러와지면 검색 결과가 빠지므로 다시 검색해서 채운다
  useEffect(() => {
    if (!searchIds || searching) return;
    const present = new Set(allReservations.map((r) => r.id));
    if (searchIds.some((id) => !present.has(id))) runSearch(searchQuery);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [allReservations]);

  const openSearch = () => {
    setSearchOpen(true);
    // 펼쳐지는 애니메이션과 함께 바로 입력할 수 있게 포커스 (모바일은 키보드가 올라옴)
    requestAnimationFrame(() => searchInputRef.current?.focus());
  };

  const closeSearch = () => {
    setSearchQuery("");
    setSearchIds(null);
    setSearchOpen(false);
    searchRequestId.current++;
    setPage(1);
  };

  // ── 미확인·준비중 필터 — 달과 관계없이 오늘 이후 전체 (대시보드 예약 현황 숫자와 같은 기준) ──
  // 월 단위로 불러온 목록에는 다음 달 이후 예약이 없어서, 검색처럼 따로 불러와 목록에 합친다
  // 현금영수증 필터(대시보드 '발행할 현금영수증')도 같은 방식 — 달과 관계없이 발행할 예약 전체를 따로 불러온다
  const receiptMode = statusFilter === CASH_RECEIPT_FILTER;
  const upcomingMode = !!statusFilter && (statusFilter === "미확인" || statusFilter === "준비중" || receiptMode);
  /** 상태 필터에 맞는 예약인지 — 현금영수증 필터는 상태가 아니라 '발행할 현금영수증'으로 고른다 */
  const matchesStatusFilter = (r: Reservation) => !statusFilter || (receiptMode ? needsCashReceipt(r) : r.status === statusFilter);
  const [upcomingIds, setUpcomingIds] = useState<string[] | null>(null);
  const upcomingRequestId = useRef(0);
  const localToday = () => {
    const d = new Date();
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
  };
  const loadUpcoming = async (status: string) => {
    const requestId = ++upcomingRequestId.current;
    const base = supabase.from("reservations").select("*").eq("company_id", companyId).is("deleted_at", null);
    const { data, error } = await (status === CASH_RECEIPT_FILTER
      // 발행할 현금영수증 — 무통장 입금 · 결제완료 · 신청함 · 발행 완료 표시 안 함 · 취소 아님 (needsCashReceipt 와 같은 기준, 날짜 무관)
      ? base
          .eq("payment_method", "transfer")
          .eq("paid", true)
          .in("cash_receipt_type", ["소득공제", "지출증빙"])
          .is("cash_receipt_issued_at", null)
          .neq("status", "취소")
          .order("desired_date", { ascending: true })
          .limit(500)
      : base
          .eq("status", status)
          .gte("desired_date", localToday())
          .order("desired_date", { ascending: true })
          .limit(500));
    if (requestId !== upcomingRequestId.current) return;
    if (error) console.error("[ReservationsTab] 오늘 이후 예약 불러오기 실패:", error.message);
    const rows = (data as Reservation[] | null) ?? [];
    setAllReservations((prev) => {
      const byId = new Map(prev.map((r) => [r.id, r]));
      for (const r of rows) byId.set(r.id, r);
      return [...byId.values()];
    });
    setUpcomingIds(rows.map((r) => r.id));
  };
  useEffect(() => {
    if (!upcomingMode || !statusFilter) {
      upcomingRequestId.current++;
      setUpcomingIds(null);
      return;
    }
    loadUpcoming(statusFilter);
    setPage(1);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [upcomingMode, statusFilter]);
  // 새로고침·저장으로 목록이 월 단위로 다시 불러와지면 다른 달 예약이 빠지므로 다시 채운다
  useEffect(() => {
    if (!upcomingMode || !statusFilter || !upcomingIds) return;
    const present = new Set(allReservations.map((r) => r.id));
    if (upcomingIds.some((id) => !present.has(id))) loadUpcoming(statusFilter);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [allReservations]);

  useEffect(() => {
    onMonthChange(viewYear, viewMonth);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [viewYear, viewMonth]);

  // 오늘부터 7일 날짜 줄의 예약 — 달이 넘어갈 수 있어 월 목록과 따로 가볍게 (목록이 바뀌면 = 저장·새로고침 뒤 다시)
  const [weekRows, setWeekRows] = useState<WeekRow[]>([]);
  const weekRequestId = useRef(0);
  useEffect(() => {
    const requestId = ++weekRequestId.current;
    const from = localToday();
    // 목록이 잇따라 바뀔 때(저장 직후 새로고침 + 실시간 반영) 한 번만 — 0.4초 기다렸다가 불러온다
    const timer = setTimeout(() => supabase
      .from("reservations")
      .select("id, desired_date, desired_time, orderer_name, status")
      .eq("company_id", companyId)
      .is("deleted_at", null)
      .neq("status", "취소")
      .gte("desired_date", from)
      .lte("desired_date", addDays(from, WEEK_STRIP_DAYS - 1))
      .limit(1000)
      .then(({ data, error }) => {
        if (requestId !== weekRequestId.current) return;
        if (error) console.error("[ReservationsTab] 7일 예약 불러오기 실패:", error.message);
        setWeekRows((data as WeekRow[] | null) ?? []);
      }), weekRows.length === 0 && requestId === 1 ? 0 : 400);
    return () => clearTimeout(timer);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [allReservations, companyId]);

  /** 날짜 줄에서 날짜를 고르면 — 그 날이 든 달 목록을 불러와 그날만 보여 준다 */
  const selectCalendarDate = (date: string | null) => {
    setSelectedDate(date);
    setPage(1);
    if (!date) return;
    const [y, mo] = date.split("-").map(Number);
    if (y !== viewYear || mo !== viewMonth) {
      setViewYear(y);
      setViewMonth(mo);
    }
  };
  /** '오늘' — 보고 있는 달을 이번 달로 (다른 달을 볼 때만 달 옆에 보인다) */
  const goCalendarToday = () => {
    const t = localToday();
    setSelectedDate(null);
    setShowPast(false);
    setPage(1);
    const [y, mo] = t.split("-").map(Number);
    setViewYear(y);
    setViewMonth(mo);
  };

  useEffect(() => {
    document.body.style.overflow = (lightboxUrl || showAddModal || !!profileModal || !!editingReservation || !!mobileDetailId) ? "hidden" : "";
    return () => { document.body.style.overflow = ""; };
  }, [lightboxUrl, showAddModal, profileModal, editingReservation, mobileDetailId]);

  useEffect(() => {
    supabase
      .from("company_categories")
      .select("name, hidden")
      .eq("company_id", companyId)
      .eq("category_type", "product_type")
      .then(({ data }) => {
        setCustomProductTypes((data ?? []).filter((c) => !c.hidden).map((c) => c.name as string));
      });
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [companyId]);

  /** 상태 변경 — 끝날 때까지 기다릴 수 있게 성공 여부를 돌려준다 (버튼 로딩) */
  const updateStatus = async (id: string, status: string, cancelReason?: string, confirmNotice?: string): Promise<boolean> => {
    const previousStatus = allReservations.find((r) => r.id === id)?.status ?? "";
    const res = await fetch(`/api/reservation/${id}/status`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ status, previousStatus, cancelReason, confirmNotice }),
    });
    if (!res.ok) {
      const data = await res.json().catch(() => ({}));
      alert(data.error ?? "상태 변경에 실패했습니다.");
      return false;
    }
    setAllReservations((prev) => prev.map((r) =>
      r.id === id ? { ...r, status: status as Reservation["status"], ...(cancelReason ? { cancel_reason: cancelReason } : {}), ...(confirmNotice ? { confirm_notice: confirmNotice } : {}) } : r
    ));
    return true;
  };

  const patchReservation = (id: string, body: Record<string, unknown>) =>
    fetch(`/api/reservation/${id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    });

  const saveDeliveryFee = async (r: Reservation, feeInput: string) => {
    const newFee = Number(feeInput) || 0;
    const oldFee = r.delivery_fee ?? 0;
    const newFinalPrice = (r.final_price ?? 0) - oldFee + newFee;
    await patchReservation(r.id, { delivery_fee: newFee, final_price: newFinalPrice });
    setAllReservations((prev) => prev.map((item) =>
      item.id === r.id ? { ...item, delivery_fee: newFee, final_price: newFinalPrice } : item
    ));
  };

  // 현금영수증 발행 완료 표시 / 되돌리기 — 홈택스에서 발행한 뒤 사장님이 표시한다
  const setCashReceiptIssued = async (r: Reservation, issued: boolean) => {
    const issuedAt = issued ? new Date().toISOString() : null;
    const res = await patchReservation(r.id, { cash_receipt_issued_at: issuedAt });
    if (!res.ok) {
      const data = await res.json().catch(() => ({}));
      alert(data.error ?? "저장하지 못했어요. 잠시 후 다시 시도해 주세요.");
      return;
    }
    // (setAllReservations 가 대시보드 새로고침 신호도 같이 올린다 — '발행할 현금영수증' 숫자가 바로 맞춰진다)
    setAllReservations((prev) => prev.map((item) => (item.id === r.id ? { ...item, cash_receipt_issued_at: issuedAt } : item)));
  };

  // 무통장 입금 입금 확인 → 결제완료
  const markPaid = async (r: Reservation) => {
    const res = await patchReservation(r.id, { paid: true });
    if (!res.ok) return;
    setAllReservations((prev) => prev.map((item) => (item.id === r.id ? { ...item, paid: true } : item)));
  };

  const saveMemo = async (id: string, memo: string) => {
    const trimmed = memo.trim() || null;
    await patchReservation(id, { admin_memo: trimmed });
    setAllReservations((prev) => prev.map((r) => r.id === id ? { ...r, admin_memo: trimmed } : r));
  };

  const updateItemStatus = async (reservationId: string, itemIdx: number, status: string) => {
    const r = allReservations.find((r) => r.id === reservationId);
    if (!r) return;
    const newItems = r.items.map((item, i) => i === itemIdx ? { ...item, status } : item);
    await patchReservation(reservationId, { items: newItems });
    setAllReservations((prev) => prev.map((r) => r.id === reservationId ? { ...r, items: newItems } : r));
    setItemStatusPopover(null);
  };

  // 지금 삭제 중인 예약 — 그 카드·상세의 삭제 버튼에 로딩
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const handleDeleteReservation = async (id: string) => {
    if (deletingId) return;
    const target = allReservations.find((r) => r.id === id);
    if (target && !canDeleteReservation(target)) { alert(DELETE_BLOCKED_MESSAGE); return; }
    if (!confirm("정말 삭제하시겠습니까?")) return;
    setDeletingId(id);
    try {
      const res = await fetch(`/api/reservation/${id}`, { method: "DELETE" });
      if (!res.ok) {
        const data = await res.json().catch(() => ({}));
        alert((data as { error?: string }).error ?? "삭제 중 오류가 발생했습니다.");
        return;
      }
      setAllReservations((prev) => prev.filter((r) => r.id !== id));
      setExpandedId(null);
      setMobileDetailId(null);
    } catch {
      alert("삭제 중 오류가 발생했습니다.");
    } finally {
      setDeletingId(null);
    }
  };

  const mobileDetailReservation = mobileDetailId
    ? allReservations.find((r) => r.id === mobileDetailId) ?? null
    : null;

  // 모바일 상세 제목의 이용 횟수 — 손님 정보 창의 '총 N회 방문'과 같은 기준 (그 손님의 예약 전체, 삭제 제외)
  const mobileProfileId = mobileDetailReservation?.customer_profile_id ?? null;
  const [visitCount, setVisitCount] = useState<{ profileId: string; count: number } | null>(null);
  useEffect(() => {
    if (!mobileProfileId) return;
    let alive = true;
    supabase
      .from("reservations")
      .select("id", { count: "exact", head: true })
      .eq("customer_profile_id", mobileProfileId)
      .is("deleted_at", null)
      .then(({ count }) => { if (alive && count != null) setVisitCount({ profileId: mobileProfileId, count }); });
    return () => { alive = false; };
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [mobileProfileId]);
  const mobileVisitCount = visitCount && visitCount.profileId === mobileProfileId ? visitCount.count : null;

  /** 알림에서 예약을 고르면 — 확인 처리, 그 예약이 보이게(그 달·필터 해제) 옮긴 뒤 상세를 연다 */
  const openFromNotice = (r: Reservation) => {
    setSearchIds(null);
    setStatusFilter(undefined);
    setShowPast(true);
    setSelectedDate(null);
    const [y, mo] = r.desired_date.split("-").map(Number);
    if (y !== viewYear || mo !== viewMonth) {
      setViewYear(y);
      setViewMonth(mo);
    }
    setPendingOpenId(r.id);
  };
  // 위쪽 알림 종에서 고른 예약 (다른 탭에서 눌렀어도 이 탭으로 넘어온 뒤)
  useEffect(() => {
    if (!openRequest) return;
    openFromNotice(openRequest.reservation);
    onOpenRequestDone?.();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [openRequest?.nonce]);
  // 그 달 예약을 불러와 목록에 들어오면 상세를 연다 (휴대폰은 아래 시트, PC는 행 펼치기 + 그 줄로 스크롤)
  useEffect(() => {
    if (!pendingOpenId || !allReservations.some((r) => r.id === pendingOpenId)) return;
    const id = pendingOpenId;
    setPendingOpenId(null);
    if (window.innerWidth < 768) {
      setMobileDetailId(id);
    } else {
      setExpandedId(id);
      setTimeout(() => document.getElementById(`rv-${id}`)?.scrollIntoView({ behavior: "smooth", block: "center" }), 100);
    }
  }, [pendingOpenId, allReservations]);

  const STATUS_DOT: Record<string, string> = {
    미확인: "bg-red-400",
    준비중: "bg-gray-400",
    제작완료: "bg-yellow-400",
    "픽업/배송완료": "bg-blue-400",
    취소: "bg-gray-300",
  };

  // 클라이언트 사이드 정렬 / 페이지네이션
  const nowYear = new Date().getFullYear();
  const nowMonth = new Date().getMonth() + 1;
  const isCurrentMonth = viewYear === nowYear && viewMonth === nowMonth;

  const monthPrefix = `${viewYear}-${String(viewMonth).padStart(2, "0")}`;
  const searchActive = searchIds !== null;
  const searchIdSet = new Set(searchIds ?? []);
  const todayLocal = localToday();
  const filtered = allReservations.filter((r) => {
    if (searchActive) return searchIdSet.has(r.id) && matchesStatusFilter(r);
    // 미확인·준비중 필터 — 달과 관계없이 오늘 이후 (다른 달 예약은 loadUpcoming이 목록에 합쳐 둔다)
    if (receiptMode) return needsCashReceipt(r);
    if (upcomingMode) return r.status === statusFilter && r.desired_date >= todayLocal;
    // 날짜 줄에서 고른 날 — 그날 예약은 다 보여 준다
    if (selectedDate) return r.desired_date === selectedDate && matchesStatusFilter(r);
    if (!r.desired_date.startsWith(monthPrefix)) return false;
    if (isCurrentMonth && !showPast && r.desired_date < todayLocal) return false; // 한국 날짜 기준 (toISOString 은 UTC라 새벽 0~9시에 어제가 된다)
    if (statusFilter && r.status !== statusFilter) return false;
    return true;
  });

  const sorted = [...filtered].sort((a, b) => {
    // 검색 결과는 최근 수령일 순 (가장 최근 방문이 위로)
    if (searchActive) return `${b.desired_date} ${b.desired_time ?? ""}`.localeCompare(`${a.desired_date} ${a.desired_time ?? ""}`);
    if (a.status === "취소" && b.status !== "취소") return 1;
    if (a.status !== "취소" && b.status === "취소") return -1;
    if (a.status === "미확인" && b.status !== "미확인") return -1;
    if (a.status !== "미확인" && b.status === "미확인") return 1;
    if (sortKey === "desired_date") {
      const aVal = `${a.desired_date} ${a.desired_time ?? ""}`;
      const bVal = `${b.desired_date} ${b.desired_time ?? ""}`;
      return aVal.localeCompare(bVal);
    }
    return 0;
  });

  const total = filtered.length;
  const filteredCountLabel = `${total}건`;
  const totalPages = Math.ceil(total / PAGE_SIZE);
  const paginated = sorted.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE);

  return (
    <>
      {/* 라이트박스 */}
      {lightboxUrl && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80" onClick={() => setLightboxUrl(null)}>
          <div className="relative" onClick={(e) => e.stopPropagation()}>
            <button
              onClick={() => setLightboxUrl(null)}
              className="absolute -top-3 -right-3 bg-white rounded-full w-7 h-7 flex items-center justify-center shadow-md text-gray-600 hover:text-gray-900 transition-colors z-10"
            >
              <svg xmlns="http://www.w3.org/2000/svg" className="w-4 h-4" fill="none" viewBox="0 0 24 24" strokeWidth={2} stroke="currentColor">
                <path strokeLinecap="round" strokeLinejoin="round" d="M6 18 18 6M6 6l12 12" />
              </svg>
            </button>
            <img src={lightboxUrl} alt="" className="max-w-[90vw] max-h-[90vh] object-contain rounded-xl" />
          </div>
        </div>
      )}

      {/* 상품 상태 모달 */}
      {itemStatusPopover && (() => {
        const r = allReservations.find((r) => r.id === itemStatusPopover.reservationId);
        const item = r?.items[itemStatusPopover.itemIdx];
        if (!item) return null;
        return (
          <div className="fixed inset-0 z-50" onClick={() => setItemStatusPopover(null)}>
            <div
              className="absolute bg-white rounded-xl shadow-lg border border-gray-100 py-1 min-w-[120px]"
              style={{ top: itemStatusPopover.y, left: itemStatusPopover.x }}
              onClick={(e) => e.stopPropagation()}
            >
              {["준비중", "제작완료"].map((s) => (
                <button
                  key={s}
                  type="button"
                  onClick={() => updateItemStatus(itemStatusPopover.reservationId, itemStatusPopover.itemIdx, s)}
                  className={`w-full flex items-center gap-2 px-3 py-1.5 text-xs transition-colors hover:bg-gray-50 ${item.status === s ? "font-semibold text-gray-900" : "text-gray-600"}`}
                >
                  <span className={`w-1.5 h-1.5 rounded-full shrink-0 ${s === "제작완료" ? "bg-yellow-400" : "bg-gray-300"}`} />
                  {s}
                </button>
              ))}
            </div>
          </div>
        );
      })()}

      {/* 고객 프로필 모달 */}
      {profileModal && (
        <CustomerProfileModal
          profileId={profileModal.profileId}
          ordererName={profileModal.name}
          ordererPhone={profileModal.phone}
          onClose={() => setProfileModal(null)}
        />
      )}

      {/* 예약 추가 모달 */}
      {showAddModal && (
        <AddReservationModal
          companyId={companyId}
          onClose={() => setShowAddModal(false)}
          onSaved={() => { setShowAddModal(false); onRefresh(); }}
          messageCardEnabled={messageCardEnabled}
          messageCardPrice={messageCardPrice}
          shoppingBagEnabled={shoppingBagEnabled}
          shoppingBagPrice={shoppingBagPrice}
          preservativeEnabled={preservativeEnabled}
          preservativePrice={preservativePrice}
          customProductTypes={customProductTypes}
          businessHours={businessHours}
          closedDates={closedDates}
          dateOverrides={dateOverrides}
        />
      )}

      {/* 모바일 상세 모달 */}
      {mobileDetailReservation && (
        <div className="fixed inset-0 z-50 flex flex-col md:hidden" style={{ backgroundColor: "rgba(0,0,0,0.4)" }}>
          <div className="flex-1" onClick={() => setMobileDetailId(null)} />
          <div className="bg-white rounded-t-2xl max-h-[85vh] flex flex-col">
            <div className="flex items-center justify-between px-4 py-3 border-b border-gray-100 shrink-0">
              {/* 창 제목 — 상태 색 점 + 이름 (날짜·수령 방법은 본문 상품 사진 아래에 크게) */}
              <div className="flex items-center gap-2">
                <span className={`w-2.5 h-2.5 rounded-full ${STATUS_DOT[mobileDetailReservation.status] ?? "bg-gray-300"}`} />
                {/* 예약자 이름 — 손님 정보가 있으면 눌러서 손님 정보(주문 횟수·메모)를 연다 */}
                {mobileDetailReservation.customer_profile_id ? (
                  <button
                    type="button"
                    onClick={() => setProfileModal({ profileId: mobileDetailReservation.customer_profile_id!, name: mobileDetailReservation.orderer_name, phone: mobileDetailReservation.orderer_phone })}
                    // 이름 + › — 누르면 손님 정보가 열린다는 표시
                    className="inline-flex items-center gap-0.5 -mx-1 px-1 py-0.5 rounded-lg text-base font-semibold text-gray-900 active:bg-gray-100 transition-colors"
                  >
                    {mobileDetailReservation.orderer_name}
                    {mobileVisitCount != null && <span className="ml-1 text-sm font-medium text-gray-400">{mobileVisitCount}회</span>}
                    <svg className="w-4 h-4 text-gray-400 shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2.5} aria-hidden="true"><path strokeLinecap="round" strokeLinejoin="round" d="m9 5 7 7-7 7" /></svg>
                  </button>
                ) : (
                  <span className="text-base font-semibold text-gray-900">{mobileDetailReservation.orderer_name}</span>
                )}
              </div>
              <button onClick={() => setMobileDetailId(null)} className="text-gray-400 hover:text-gray-600 transition-colors p-1">
                <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                  <path strokeLinecap="round" strokeLinejoin="round" d="M6 18 18 6M6 6l12 12" />
                </svg>
              </button>
            </div>
            <div className="overflow-y-auto px-4 pt-4">
              <ReservationDetail
                key={mobileDetailReservation.id}
                r={mobileDetailReservation}
                onUpdateStatus={updateStatus}
                onOpenLightbox={setLightboxUrl}
                onSaveDeliveryFee={saveDeliveryFee}
                onEdit={(r) => { setMobileDetailId(null); setEditingReservation(r); }}
                onDelete={handleDeleteReservation}
                deleting={deletingId === mobileDetailReservation.id}
                onMarkPaid={markPaid}
                onSetCashReceiptIssued={setCashReceiptIssued}
                messageCardPrice={messageCardPrice}
                shoppingBagPrice={shoppingBagPrice}
                preservativePrice={preservativePrice}
                payLinkEnabled={settings.consult_apply_status === "approved"}
                companyId={companyId}
                mobileSummary
              />
            </div>
          </div>
        </div>
      )}

      {/* 예약 수정 모달 */}
      {editingReservation && (
        <AddReservationModal
          companyId={companyId}
          initialData={editingReservation}
          reservationId={editingReservation.id}
          onClose={() => setEditingReservation(null)}
          onSaved={() => { setEditingReservation(null); onRefresh(); }}
          messageCardEnabled={messageCardEnabled}
          messageCardPrice={messageCardPrice}
          shoppingBagEnabled={shoppingBagEnabled}
          shoppingBagPrice={shoppingBagPrice}
          preservativeEnabled={preservativeEnabled}
          preservativePrice={preservativePrice}
          customProductTypes={customProductTypes}
          businessHours={businessHours}
          closedDates={closedDates}
          dateOverrides={dateOverrides}
        />
      )}

      <div className="space-y-4">
        {/* 헤더 */}
        <div className="flex items-center justify-between">
          <h2 className="text-xl font-medium text-gray-900">예약 관리</h2>
          <div className="flex items-center gap-2">
            <button
              onClick={onRefresh}
              disabled={loading}
              className="text-gray-400 hover:text-gray-600 transition-colors p-1.5 rounded-lg hover:bg-gray-100 disabled:opacity-40"
              title="새로고침"
            >
              <svg xmlns="http://www.w3.org/2000/svg" className={`w-4 h-4 ${loading ? "animate-spin" : ""}`} fill="none" viewBox="0 0 24 24" strokeWidth={2} stroke="currentColor">
                <path strokeLinecap="round" strokeLinejoin="round" d="M16.023 9.348h4.992v-.001M2.985 19.644v-4.992m0 0h4.992m-4.993 0 3.181 3.183a8.25 8.25 0 0 0 13.803-3.7M4.031 9.865a8.25 8.25 0 0 1 13.803-3.7l3.181 3.182m0-4.991v4.99" />
              </svg>
            </button>
            <button
              onClick={() => setShowAddModal(true)}
              className="bg-gold-500 text-white px-4 py-2 rounded-lg text-sm font-medium hover:bg-gold-600 transition-colors whitespace-nowrap"
            >
              + 예약 추가
            </button>
          </div>
        </div>



        <div className="bg-white -mx-4 md:mx-0 py-4 px-4 md:rounded-2xl md:px-5 space-y-4">
        {/* 오늘부터 7일 — 날짜를 누르면 아래 목록이 그날만. 검색·'오늘 이후 전체' 필터 중에는 숨김 */}
        {!searchActive && !upcomingMode && (
          <WeekStrip today={localToday()} rows={weekRows} selected={selectedDate} onSelect={selectCalendarDate} />
        )}
        {/* 상태 필터 배지 */}
        {statusFilter && (
          <div className="flex items-center gap-2">
            <span className="text-xs text-gray-500">필터:</span>
            <span className="inline-flex items-center gap-1.5 text-xs px-2.5 py-1 rounded-full bg-gold-50 text-gold-600 border border-gold-200 font-medium">
              {statusFilter === "픽업/배송완료" ? "완료" : receiptMode ? "현금영수증 발행 필요" : statusFilter}
              <button
                onClick={() => {
                  setStatusFilter(undefined);
                  setShowPast(false);
                  onClearStatusFilter?.();
                }}
                className="hover:text-gold-800 transition-colors"
              >
                ✕
              </button>
            </span>
          </div>
        )}

        {/* 월 네비게이션 + 상태 범례 */}
        <div className="flex flex-col gap-2">
          <div className="flex items-center gap-1 h-9">
            {/* 월 이동 — 검색 결과를 보는 중이거나, 모바일에서 검색창을 펼쳤을 땐 숨김 */}
            {/* 미확인·준비중 필터 — 달 대신 '오늘 이후 전체' */}
            {!searchActive && upcomingMode && (
              <span className={`text-sm font-medium text-gray-700 whitespace-nowrap ${searchOpen ? "hidden md:inline" : ""}`}>
                {receiptMode ? "발행할 현금영수증" : "오늘 이후 전체"} <span className="text-gray-400 font-normal">{filteredCountLabel}</span>
              </span>
            )}
            {!searchActive && !upcomingMode && (
              <div className={`items-center gap-1 min-w-0 ${searchOpen ? "hidden md:flex" : "flex"}`}>
                <button
                  type="button"
                  onClick={() => {
                    const d = new Date(viewYear, viewMonth - 2);
                    setViewYear(d.getFullYear()); setViewMonth(d.getMonth() + 1);
                    setShowPast(false); setPage(1);
                    setSelectedDate(null);
                  }}
                  className="w-7 h-7 flex items-center justify-center rounded-lg hover:bg-gray-100 text-gray-500 transition-colors text-base"
                >‹</button>
                <span className="text-sm font-medium text-gray-700 w-20 text-center whitespace-nowrap">
                  {viewYear}년 {viewMonth}월
                </span>
                <button
                  type="button"
                  onClick={() => {
                    const d = new Date(viewYear, viewMonth);
                    setViewYear(d.getFullYear()); setViewMonth(d.getMonth() + 1);
                    setShowPast(false); setPage(1);
                    setSelectedDate(null);
                  }}
                  className="w-7 h-7 flex items-center justify-center rounded-lg hover:bg-gray-100 text-gray-500 transition-colors text-base"
                >›</button>
                {/* 건수 + 지난 예약 보기 */}
                <div className="flex items-center gap-2 ml-2">
                  <span className="text-xs text-gray-400">({total}건)</span>
                  {!isCurrentMonth && (
                    <button
                      onClick={goCalendarToday}
                      className="text-xs px-3 py-1.5 rounded-lg border border-gray-200 text-gray-500 hover:border-gray-400 hover:text-gray-700 transition-colors whitespace-nowrap"
                    >
                      오늘
                    </button>
                  )}
                  {isCurrentMonth && !selectedDate && (
                    <button
                      onClick={() => { setShowPast((p) => !p); setPage(1); }}
                      className={`text-xs px-3 py-1.5 rounded-lg border transition-colors whitespace-nowrap ${showPast ? "border-gray-400 text-gray-600 bg-gray-50" : "border-gray-200 text-gray-400 hover:border-gray-400 hover:text-gray-600"}`}
                    >
                      {showPast ? "지난 예약 숨기기" : "지난 예약 보기"}
                    </button>
                  )}
                </div>
              </div>
            )}
            {searchActive && (
              <p className={`text-xs text-gray-500 whitespace-nowrap ${searchOpen ? "hidden md:block" : ""}`}>
                검색 결과 <span className="font-semibold text-gray-800">{total}건</span> · 전체 기간
              </p>
            )}

            {/* 예약자 검색 — 평소엔 돋보기만, 누르면 입력칸이 펼쳐짐 (모바일은 이 줄 전체를 차지) */}
            <div
              className={`ml-auto flex items-center h-9 rounded-lg border transition-all duration-200 ease-out overflow-hidden ${
                searchOpen
                  ? "flex-1 md:flex-none md:w-72 border-gray-300 bg-white"
                  : "w-9 border-transparent"
              }`}
            >
              <button
                type="button"
                onClick={() => (searchOpen ? searchInputRef.current?.focus() : openSearch())}
                className={`w-9 h-9 shrink-0 flex items-center justify-center rounded-lg transition-colors ${searchOpen ? "text-gray-400" : "text-gray-500 hover:bg-gray-100"}`}
                title="예약자 이름·전화번호 검색"
                aria-label="예약자 검색"
              >
                <svg xmlns="http://www.w3.org/2000/svg" className="w-[18px] h-[18px]" fill="none" viewBox="0 0 24 24" strokeWidth={2} stroke="currentColor">
                  <path strokeLinecap="round" strokeLinejoin="round" d="m21 21-4.35-4.35m0 0A7.5 7.5 0 1 0 6.05 6.05a7.5 7.5 0 0 0 10.6 10.6Z" />
                </svg>
              </button>
              {searchOpen && (
                <>
                  <input
                    ref={searchInputRef}
                    type="search"
                    inputMode="search"
                    enterKeyHint="search"
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    onKeyDown={(e) => { if (e.key === "Escape") closeSearch(); }}
                    // 비어 있을 때만 바깥을 누르면 접힘 (결과를 보다가 실수로 닫히지 않게)
                    onBlur={() => { if (!searchQuery.trim()) setTimeout(() => setSearchOpen((open) => (searchInputRef.current === document.activeElement ? open : false)), 150); }}
                    placeholder="예약자 이름 또는 전화번호"
                    // 모바일 사파리는 16px 미만 입력칸에 포커스하면 화면을 확대하므로 모바일은 text-base
                    className="flex-1 min-w-0 h-full bg-transparent text-base md:text-sm text-gray-800 placeholder:text-gray-300 outline-none [&::-webkit-search-cancel-button]:hidden"
                  />
                  {searching && (
                    <span className="w-4 h-4 mr-1 shrink-0 rounded-full border-2 border-gray-200 border-t-gold-500 animate-spin" />
                  )}
                  <button
                    type="button"
                    onMouseDown={(e) => e.preventDefault()}
                    onClick={closeSearch}
                    className="w-9 h-9 shrink-0 flex items-center justify-center text-gray-400 hover:text-gray-600 transition-colors"
                    aria-label="검색 닫기"
                  >
                    <svg xmlns="http://www.w3.org/2000/svg" className="w-4 h-4" fill="none" viewBox="0 0 24 24" strokeWidth={2} stroke="currentColor">
                      <path strokeLinecap="round" strokeLinejoin="round" d="M6 18 18 6M6 6l12 12" />
                    </svg>
                  </button>
                </>
              )}
            </div>
          </div>

          {/* 검색 안내 / 모바일에서 검색창을 펼친 동안의 결과 건수 */}
          {searchOpen && searchActive && (
            <p className="md:hidden text-xs text-gray-500 -mt-1">
              검색 결과 <span className="font-semibold text-gray-800">{total}건</span> · 전체 기간
            </p>
          )}
          {searchOpen && !searchActive && searchQuery.trim() && !searching && (
            <p className="text-xs text-gray-400 -mt-1 md:text-right">이름은 2글자, 전화번호는 숫자 4자리 이상 입력해주세요</p>
          )}
          <div className="flex items-center flex-nowrap gap-2 sm:gap-3 justify-center sm:justify-end overflow-x-auto no-scrollbar">
            {STATUS_LEGEND.map(({ label, color }) => (
              <div key={label} className="flex items-center gap-1.5 shrink-0">
                <span className={`w-2.5 h-2.5 rounded-full shrink-0 ${color}`} />
                <span className="text-xs text-gray-500 whitespace-nowrap">{label}</span>
              </div>
            ))}
          </div>
        </div>

        {/* 날짜 줄에서 고른 날 — 목록이 그날만 */}
        {!searchActive && !upcomingMode && (
          <div className="space-y-2">
            {selectedDate && (
              <div className="flex items-center gap-2 text-xs">
                <span className="font-medium text-gray-700">
                  {Number(selectedDate.slice(5, 7))}월 {Number(selectedDate.slice(8, 10))}일 ({WEEKDAY_NAMES[new Date(`${selectedDate}T00:00:00`).getDay()]}) 예약만 보는 중
                </span>
                <button
                  type="button"
                  onClick={() => selectCalendarDate(null)}
                  className="px-2.5 py-1 rounded-lg border border-gray-200 text-gray-500 hover:border-gray-400 hover:text-gray-700 transition-colors"
                >
                  {viewMonth}월 전체 보기
                </button>
              </div>
            )}
          </div>
        )}

        {loading ? (
          <div className="py-16 text-center text-gray-400 text-sm">불러오는 중...</div>
        ) : total === 0 ? (
          <div className="py-16 text-center text-gray-400 text-sm">
            {searchActive ? "검색된 예약이 없습니다." : selectedDate ? "이날 예약이 없습니다." : "접수된 예약이 없습니다."}
          </div>
        ) : (
          <>
          {/* 모바일 카드 목록 */}
          <div className="flex flex-col md:hidden">
            {paginated.map((r) => {
              const isCancelled = r.status === "취소";
              const productSummary = r.items?.length > 1
                ? `${r.items[0]?.name || r.items[0]?.type || "상품"} 외 ${r.items.length - 1}건`
                : itemLabel(r.items?.[0]);
              return (
                <SwipeableReservationCard
                  key={r.id}
                  onEdit={() => setEditingReservation(r)}
                  onDelete={() => handleDeleteReservation(r.id)}
                  deleting={deletingId === r.id}
                >
                  <div
                    onClick={() => { setMobileDetailId(r.id); openedCheck(r); }}
                    className={`border-b border-gray-200 p-3.5 cursor-pointer active:brightness-95 transition-all ${isCancelled ? "bg-gray-100" : (STATUS_ROW_BG[r.status] ?? "bg-white")}`}
                  >
                    <div className="flex items-center justify-between mb-2">
                      <div className="flex items-center gap-1.5">
                        <span className={`text-xs font-medium ${isCancelled ? "text-gray-400" : "text-gray-700"}`}>{formatDateHeader(r.desired_date)}</span>
                        {r.desired_time && <span className="text-xs text-gray-400">{formatTimeOnly(r.desired_time)}</span>}
                        {/* 영업시간 밖 수령 — 점선 뱃지 (손님 주문 화면의 점선 시간과 같은 표시) */}
                        {r.after_hours_pickup && <span className="text-[10px] font-medium px-1.5 py-0.5 rounded-full border border-dashed border-gold-400 text-gold-600">영업시간 외</span>}
                        {r.unattended_pickup && <span className="text-[10px] font-medium px-1.5 py-0.5 rounded-full border border-dashed border-gold-400 text-gold-600">무인 픽업</span>}
                      </div>
                      <span className={`text-xs font-medium px-2 py-0.5 rounded-full ${isCancelled ? "border border-gray-300 text-gray-400" : r.delivery_type === "배송" ? "border border-blue-400 text-blue-500" : "border border-gray-400 text-gray-500"}`}>
                        {r.delivery_type}
                      </span>
                    </div>
                    <div className="flex items-center justify-between">
                      <span className={`text-sm font-semibold ${isCancelled ? "text-gray-400" : "text-gray-900"}`}>
                        {/* 확인하지 않은 네이버 예약·취소 — 이름 앞 빨간 점 */}
                        {(r.naver_unchecked || r.pay_unchecked) && <span title={r.naver_unchecked ? (r.status === "취소" ? "확인하지 않은 네이버 취소" : "확인하지 않은 네이버 예약") : "확인하지 않은 링크결제 완료"} aria-label={r.naver_unchecked ? "확인하지 않은 네이버 예약" : "확인하지 않은 링크결제 완료"} className="inline-block w-2 h-2 rounded-full bg-red-500 mr-1.5 align-middle shrink-0" />}
                        {/* 어디서 주문했는지 — 채널 로고 */}
                        <ChannelLogo channel={r.channel} muted={r.status === "취소"} className="mr-1.5" />
                        {r.orderer_name}
                      </span>
                      <span className="text-xs text-gray-400 truncate max-w-[150px]">{productSummary}</span>
                    </div>
                    <div className="flex items-center justify-between mt-1.5">
                      <span className={`text-sm font-medium ${isCancelled ? "text-gray-400" : "text-gray-800"}`}>
                        {r.final_price ? `${r.final_price.toLocaleString()}원` : "—"}
                      </span>
                      <div className="flex items-center gap-2">
                        {!isCancelled && r.items?.some((item) => optionBadge(item.shopping_bag) !== "없음") && (
                          <span style={{ color: "#22c55e" }}>
                            <svg xmlns="http://www.w3.org/2000/svg" className="w-4 h-4" fill="none" viewBox="0 0 24 24" strokeWidth={1.8} stroke="currentColor">
                              <path strokeLinecap="round" strokeLinejoin="round" d="M15.75 10.5V6a3.75 3.75 0 1 0-7.5 0v4.5m11.356-1.993 1.263 12c.07.665-.45 1.243-1.119 1.243H4.25a1.125 1.125 0 0 1-1.12-1.243l1.264-12A1.125 1.125 0 0 1 5.513 7.5h12.974c.576 0 1.059.435 1.119 1.007Z" />
                            </svg>
                          </span>
                        )}
                        {!isCancelled && r.items?.some((item) => optionBadge(item.message_card) !== "없음") && (
                          <span style={{ color: "#22c55e" }}>
                            <svg xmlns="http://www.w3.org/2000/svg" className="w-4 h-4" fill="none" viewBox="0 0 24 24" strokeWidth={1.8} stroke="currentColor">
                              <path strokeLinecap="round" strokeLinejoin="round" d="M21.75 6.75v10.5a2.25 2.25 0 0 1-2.25 2.25h-15a2.25 2.25 0 0 1-2.25-2.25V6.75m19.5 0A2.25 2.25 0 0 0 19.5 4.5h-15a2.25 2.25 0 0 0-2.25 2.25m19.5 0v.243a2.25 2.25 0 0 1-1.07 1.916l-7.5 4.615a2.25 2.25 0 0 1-2.36 0L3.32 8.91a2.25 2.25 0 0 1-1.07-1.916V6.75" />
                            </svg>
                          </span>
                        )}
                        {/* 수명연장제 — 판매 설정에서 활성화했을 때만 (비커 아이콘) */}
                        {!isCancelled && preservativeEnabled && r.items?.some((item) => optionBadge(item.preservative) !== "없음") && (
                          <span style={{ color: "#22c55e" }} title="수명연장제">
                            <svg xmlns="http://www.w3.org/2000/svg" className="w-4 h-4" fill="none" viewBox="0 0 24 24" strokeWidth={1.8} stroke="currentColor">
                              <path strokeLinecap="round" strokeLinejoin="round" d="M9.75 3.104v5.714a2.25 2.25 0 0 1-.659 1.591L5 14.5M9.75 3.104c-.251.023-.501.05-.75.082m.75-.082a24.301 24.301 0 0 1 4.5 0m0 0v5.714c0 .597.237 1.17.659 1.591L19.8 15.3M14.25 3.104c.251.023.501.05.75.082M19.8 15.3l-1.57.393A9.065 9.065 0 0 1 12 15a9.065 9.065 0 0 0-6.23-.693L5 14.5m14.8.8 1.402 1.402c1.232 1.232.65 3.318-1.067 3.611A48.309 48.309 0 0 1 12 21c-2.773 0-5.491-.235-8.135-.687-1.718-.293-2.3-2.379-1.067-3.61L5 14.5" />
                            </svg>
                          </span>
                        )}
                      </div>
                    </div>
                  </div>
                </SwipeableReservationCard>
              );
            })}
          </div>

          {/* 데스크톱 테이블 */}
          <div className="hidden md:block overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-gray-200 text-center">
                  <th className="pb-2 font-medium text-gray-400 whitespace-nowrap w-[80px]"></th>
                  <th className="pb-2 pr-3 font-medium text-gray-400 whitespace-nowrap w-[96px]">픽업/배송 희망</th>
                  <th className="pb-2 pr-3 font-medium text-gray-400 whitespace-nowrap w-[128px]">예약자</th>
                  <th className="pb-2 pr-3 font-medium text-gray-400 whitespace-nowrap w-[76px]">수령방법</th>
                  {/* 상품명 — 너비를 정하지 않아 남는 공간을 이 칸이 가져간다 (나머지 칸은 내용 크기에 맞춘 고정 너비) */}
                  <th className="pb-2 pr-3 font-medium text-gray-400">상품명</th>
                  {/* 추가 옵션 — 판매 설정에서 활성화한 것만 칸으로 */}
                  {optionCols.map((c) => (
                    <th key={c.key} className="pb-2 pr-3 font-medium text-gray-400 whitespace-nowrap w-[80px]">{c.label}</th>
                  ))}
                  <th className="pb-2 font-medium text-gray-400 w-6" />
                </tr>
              </thead>
              <tbody>
                {paginated.map((r, idx) => {
                  const expanded = expandedId === r.id;
                  const rowBg = STATUS_ROW_BG[r.status] ?? "bg-white";
                  const prevDate = idx > 0 ? paginated[idx - 1].desired_date : null;
                  const nextDate = idx < paginated.length - 1 ? paginated[idx + 1].desired_date : null;
                  const isNewDate = r.desired_date !== prevDate;
                  const isLastOfDate = r.desired_date !== nextDate;
                  const time = formatTimeOnly(r.desired_time);
                  const isMultiItem = (r.items?.length ?? 0) > 1;
                  const groupBorder = !expanded && isLastOfDate && nextDate ? "border-b border-gray-300" : "border-b border-gray-100";
                  // 취소된 예약 — 줄 안의 글씨·배지를 모두 연한 회색으로 (칸마다 색을 따로 정해 둬서 안쪽까지 덮는다)
                  const cancelCls = r.status === "취소" ? "line-through text-gray-400 [&_*]:!text-gray-400 [&_*]:!border-gray-300" : "";

                  return (
                    <React.Fragment key={r.id}>
                      {/* 예약 헤더 행 */}
                      <tr
                        id={`rv-${r.id}`}
                        onClick={() => { setExpandedId(expanded ? null : r.id); openedCheck(r); }}
                        className={`${rowBg} ${isMultiItem ? "border-b border-gray-50" : expanded ? "" : groupBorder} cursor-pointer hover:brightness-95 transition-all ${cancelCls}`}
                      >
                        <td className="py-3 pl-2 md:pl-0 text-xs whitespace-nowrap text-center font-medium text-gray-700">
                          {isNewDate ? formatDateHeader(r.desired_date) : ""}
                        </td>
                        <td className="py-3 pr-3 text-xs whitespace-nowrap text-center text-gray-800">
                          {time || "—"}
                          {/* 영업시간 밖 수령 */}
                          {r.after_hours_pickup && <span className="block mt-0.5 text-[10px] font-medium text-gold-600">영업시간 외</span>}
                          {r.unattended_pickup && <span className="block mt-0.5 text-[10px] font-medium text-gold-600">무인 픽업</span>}
                        </td>
                        <td className="py-3 pr-3 whitespace-nowrap text-center">
                          {/* 확인하지 않은 네이버 예약·취소 — 이름 앞 빨간 점 */}
                          {(r.naver_unchecked || r.pay_unchecked) && <span title={r.naver_unchecked ? (r.status === "취소" ? "확인하지 않은 네이버 취소" : "확인하지 않은 네이버 예약") : "확인하지 않은 링크결제 완료"} aria-label={r.naver_unchecked ? "확인하지 않은 네이버 예약" : "확인하지 않은 링크결제 완료"} className="inline-block w-2 h-2 rounded-full bg-red-500 mr-1.5 align-middle" />}
                          {/* 어디서 주문했는지 — 채널 로고 */}
                          <ChannelLogo channel={r.channel} muted={r.status === "취소"} className="mr-1.5" />
                          {r.customer_profile_id ? (
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                setProfileModal({ profileId: r.customer_profile_id!, name: r.orderer_name, phone: r.orderer_phone });
                              }}
                              className="font-medium text-gray-800 hover:text-gold-600 hover:underline transition-colors"
                            >
                              {r.orderer_name}
                            </button>
                          ) : (
                            <span className="font-medium text-gray-800">{r.orderer_name}</span>
                          )}
                        </td>
                        <td className="py-3 pr-3 whitespace-nowrap text-center">
                          <span className={`text-xs font-medium px-2 py-0.5 rounded-full ${r.delivery_type === "배송" ? "border border-blue-400 text-blue-500" : "border border-gray-500 text-gray-500"}`}>
                            {r.delivery_type}
                          </span>
                        </td>
                        {/* 단일 상품: 상품명·옵션 표시 / 복수 상품: 헤더는 비움 */}
                        {isMultiItem ? (
                          <>
                            <td className="py-3 pr-3 text-center">
                              <span className="text-xs text-gray-400">{r.items.length}개 상품</span>
                            </td>
                            {optionCols.map((c) => <td key={c.key} className="py-3 pr-3 text-center" />)}
                          </>
                        ) : (
                          <>
                            <td className="py-3 pr-3 text-gray-600 max-w-40 truncate text-center text-sm">
                              {itemLabel(r.items?.[0])}
                            </td>
                            {optionCols.map((c) => (
                              <td key={c.key} className="py-3 pr-3 text-center">
                                <OptionBadge v={r.items?.[0]?.[c.key]} qty={r.items?.[0]?.quantity} />
                              </td>
                            ))}
                          </>
                        )}
                        <td className="py-3 text-center">
                          <svg xmlns="http://www.w3.org/2000/svg" className={`w-4 h-4 text-gray-400 inline-block transition-transform ${expanded ? "rotate-180" : ""}`} fill="none" viewBox="0 0 24 24" strokeWidth={1.5} stroke="currentColor">
                            <path strokeLinecap="round" strokeLinejoin="round" d="m19.5 8.25-7.5 7.5-7.5-7.5" />
                          </svg>
                        </td>
                      </tr>

                      {/* 복수 상품 아이템 행 */}
                      {isMultiItem && r.items.map((item, itemIdx) => {
                        const isLastItem = itemIdx === r.items.length - 1;
                        const itemDone = item.status === "제작완료";
                        const itemBg = itemDone ? "bg-yellow-50" : item.status === "준비중" ? "bg-white" : rowBg;
                        return (
                          <tr
                            key={`${r.id}-item-${itemIdx}`}
                            onClick={(e) => { e.stopPropagation(); setItemStatusPopover({ reservationId: r.id, itemIdx, x: e.clientX, y: e.clientY }); }}
                            className={`${itemBg} brightness-[0.98] cursor-pointer hover:brightness-95 transition-all ${cancelCls} ${
                              isLastItem ? (expanded ? "" : groupBorder) : "border-b border-gray-100"
                            }`}
                          >
                            <td className="py-2" />
                            <td className="py-2" />
                            <td className="py-2" />
                            <td className="py-2" />
                            <td className="py-2 pr-3 text-center">
                              <span className="text-xs text-gray-500 flex items-center justify-center gap-1.5">
                                <span className={`w-1 h-1 rounded-full shrink-0 inline-block ${itemDone ? "bg-yellow-400" : "bg-gray-300"}`} />
                                {itemLabel(item)}
                              </span>
                            </td>
                            {optionCols.map((c) => (
                              <td key={c.key} className="py-2 pr-3 text-center">
                                <OptionBadge v={item[c.key]} qty={item.quantity} />
                              </td>
                            ))}
                            <td className="py-2" />
                          </tr>
                        );
                      })}

                      {expanded && (
                        <tr className="bg-gray-50/80">
                          <td colSpan={6 + optionCols.length} className="px-4 pb-4 pt-3 border-b border-gray-100">
                            <ReservationDetail
                              key={r.id}
                              r={r}
                              onUpdateStatus={updateStatus}
                              onOpenLightbox={setLightboxUrl}
                              onSaveDeliveryFee={saveDeliveryFee}
                              onEdit={setEditingReservation}
                              onDelete={handleDeleteReservation}
                              deleting={deletingId === r.id}
                              onMarkPaid={markPaid}
                onSetCashReceiptIssued={setCashReceiptIssued}
                              messageCardPrice={messageCardPrice}
                              shoppingBagPrice={shoppingBagPrice}
                              preservativePrice={preservativePrice}
                payLinkEnabled={settings.consult_apply_status === "approved"}
                companyId={companyId}
                            />
                          </td>
                        </tr>
                      )}
                    </React.Fragment>
                  );
                })}
              </tbody>
            </table>
          </div>
          </>
        )}

        {/* 페이지네이션 */}
        <Pagination page={page} totalPages={totalPages} onChange={setPage} className="pt-2" />
        </div>
      </div>
    </>
  );
}
