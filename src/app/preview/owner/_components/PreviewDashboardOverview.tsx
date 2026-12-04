"use client";

import { useState } from "react";
import PickListModal, { type PickItem } from "@/components/admin/PickListModal";
import { makeMockProductList } from "../_mockReservations";
import QRCode from "qrcode";
import type { Reservation } from "@/app/[slug]/admin/dashboard/reservations/types";
import { MOCK_SETTINGS } from "../_mock";
import { PREVIEW_TODAY_STR } from "../_mockReservations";
import InfoTip from "@/components/InfoTip";
import { CASH_RECEIPT_FILTER, needsCashReceipt } from "@/lib/payment";

interface Props {
  /** 목업 예약 (예약 관리 탭과 같은 데이터) */
  reservations: Reservation[];
  onNavigate: (tab: string, statusFilter?: string) => void;
}

interface Settings {
  consult_enabled: boolean;
  consult_apply_status: "pending" | "approved" | "rejected" | null;
  business_verified_at: string | null;
  bank_account_image_url: string | null;
  bank_name: string | null;
  bank_account: string | null;
  bank_holder: string | null;
  address: string | null;
  delivery_enabled: boolean;
  message_card_enabled: boolean;
  shopping_bag_enabled: boolean;
  preservative_enabled: boolean;
  mail_order_number: string | null;
  sold_count: number | null;
}

interface ReservationCounts {
  미확인: number;
  준비중: number;
  완료: number;
  취소: number;
  total: number;
}

interface TodayItem {
  id: string;
  orderer_name: string;
  desired_time: string | null;
  status: string;
  delivery_type: string;
}

const consultApplyLabels: Record<string, { label: string; color: string }> = {
  pending:  { label: "검토 중", color: "text-yellow-600 bg-yellow-50 border-yellow-200" },
  approved: { label: "승인됨", color: "text-green-600 bg-green-50 border-green-200" },
  rejected: { label: "반려됨", color: "text-red-500 bg-red-50 border-red-200" },
};

function StatusBadge({ on, label }: { on: boolean; label: string }) {
  return (
    <div className="flex items-center justify-between py-2.5 border-b border-gray-50 last:border-0">
      <span className="text-sm text-gray-600">{label}</span>
      <span className={`text-xs font-medium px-2 py-0.5 rounded-full ${on ? "bg-green-50 text-green-600" : "bg-gray-100 text-gray-400"}`}>
        {on ? "ON" : "OFF"}
      </span>
    </div>
  );
}

function CheckItem({ ok, label, tab, onNavigate }: { ok: boolean; label: string; tab: string; onNavigate: (t: string) => void }) {
  return (
    <button
      onClick={() => onNavigate(tab)}
      className="flex items-center gap-2.5 w-full text-left hover:opacity-70 transition-opacity"
    >
      {ok ? (
        <svg className="w-4 h-4 text-green-500 shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2.5}>
          <path strokeLinecap="round" strokeLinejoin="round" d="M5 13l4 4L19 7" />
        </svg>
      ) : (
        <svg className="w-4 h-4 text-gray-300 shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
          <circle cx="12" cy="12" r="9" />
        </svg>
      )}
      <span className={`text-sm ${ok ? "text-gray-500 line-through" : "text-gray-700"}`}>{label}</span>
      {!ok && (
        <svg className="w-3.5 h-3.5 text-gray-300 ml-auto shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
          <path strokeLinecap="round" strokeLinejoin="round" d="m9 18 6-6-6-6" />
        </svg>
      )}
    </button>
  );
}

// 미리보기 대시보드 요약 — 실제 DashboardOverviewTab 복사본. 예약 집계·매장 설정은 목업 데이터를 쓴다 (DB 조회 없음)
export default function PreviewDashboardOverview({ reservations, onNavigate }: Props) {
  const settings: Settings = MOCK_SETTINGS;
  const companyPhone: string | null = MOCK_SETTINGS.company_phone;
  // 예약 집계는 목업 예약에서 계산 — 실제 화면의 DB 집계와 같은 규칙
  // 미확인·준비중은 오늘(11/10) 이후 전체, 완료·취소는 이번 달(11월)
  const monthPrefix = PREVIEW_TODAY_STR.slice(0, 7);
  const monthRows = reservations.filter((r) => r.desired_date.startsWith(monthPrefix));
  const upcomingRows = reservations.filter((r) => r.desired_date >= PREVIEW_TODAY_STR);
  const reservationCounts: ReservationCounts = {
    미확인: upcomingRows.filter((r) => r.status === "미확인").length,
    준비중: upcomingRows.filter((r) => r.status === "준비중").length,
    완료: monthRows.filter((r) => r.status === "픽업/배송완료").length,
    취소: monthRows.filter((r) => r.status === "취소").length,
    total: monthRows.length,
  };
  // 발행할 현금영수증 — 실제 화면과 같은 기준 (무통장 입금 · 결제완료 · 신청함 · 발행 완료 표시 안 함)
  const receiptTodo = reservations.filter(needsCashReceipt).sort((a, b) => a.desired_date.localeCompare(b.desired_date));
  const todayItems: TodayItem[] = reservations
    .filter((r) => r.desired_date === PREVIEW_TODAY_STR)
    .sort((a, b) => (a.desired_time ?? "").localeCompare(b.desired_time ?? ""));
  const [copied, setCopied] = useState(false);
  // URL 복사 → 올릴 곳(채널) 선택 창
  const [showCopyModal, setShowCopyModal] = useState(false);
  const [customChannel, setCustomChannel] = useState("");
  const [showCustomInput, setShowCustomInput] = useState(false);
  // 창 안에서 방금 복사한 항목 — 창을 닫지 않고 그 버튼에 '복사됨 ✓'를 보여준다 (다른 채널 링크도 이어서 복사할 수 있게)
  const [copiedKey, setCopiedKey] = useState<string | null>(null);
  // 링크 만들기 2단계 — 실제와 같게 (올릴 곳 → 공유할 페이지)
  const [linkSource, setLinkSource] = useState<string | null>(null);
  const [pickType, setPickType] = useState("");
  const [pickSeason, setPickSeason] = useState("");
  const [pickProduct, setPickProduct] = useState("");
  // 목록 창 (상품 종류·시즌·상품 고르기)
  const [picker, setPicker] = useState<{ title: string; items: PickItem[]; selected: string; onPick: (v: string) => void } | null>(null);
  const [showQrModal, setShowQrModal] = useState(false);
  const [qrDataUrl, setQrDataUrl] = useState<string | null>(null);
  // 미리보기는 매장 링크 대신 Flo.Aide 미리보기 주소로 고정한다 (복사·QR로 바로 열어볼 수 있게)
  const menuUrl = "https://www.flo-aide.com/preview";

  // 채널별 링크 — ?utm_source= 를 붙여 두면 어느 채널에서 들어와 주문했는지 통계 탭에 잡힌다
  const channelUrl = (source: string) => `${menuUrl}?utm_source=${source}`;

  const openCopyModal = () => {
    setLinkSource(null);
    setCustomChannel("");
    setShowCustomInput(false);
    setCopiedKey(null);
    setShowCopyModal(true);
  };

  // 복사해도 창은 열어 둔다 — 누른 버튼이 '복사됨 ✓'로 바뀌고, 닫으면 바깥 버튼도 잠깐 '복사됨 ✓'
  const copyLink = (url: string, key: string) => {
    navigator.clipboard.writeText(url);
    setCopiedKey(key);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  const withSource = (url: string) => (linkSource ? `${url}${url.includes("?") ? "&" : "?"}utm_source=${linkSource}` : url);
  const orderable = makeMockProductList().filter((p) => p.status !== "inactive");
  const typeOptions = [...new Set(orderable.map((p) => p.product_type).filter(Boolean))];
  const seasonOptions = [...new Set(orderable.flatMap((p) => p.seasons ?? []))];
  const hasInstant = orderable.some((p) => p.instant);
  const instantLabel = "바로 구매";
  const pickSource = (source: string) => { setLinkSource(source); setCopiedKey(null); };

  // 채널 버튼 모양 — 방금 복사한 버튼은 초록 테두리
  const channelBtnCls = (key: string) =>
    `py-2.5 rounded-xl border text-sm transition-colors ${
      copiedKey === key ? "border-green-400 bg-green-50 text-green-700 font-medium" : "border-gray-200 text-gray-700 hover:border-gold-400 hover:bg-gold-50"
    }`;

  // 기타 채널 이름은 영문 소문자·숫자·-·_ 만 (통계에서 같은 채널끼리 묶이도록)
  const customValid = /^[a-z0-9_-]{1,30}$/.test(customChannel);

  const handleShowQr = async () => {
    // 매장에 붙이는 QR은 오프라인 유입으로 따로 집계
    const url = await QRCode.toDataURL(channelUrl("qr"), { width: 512, margin: 2 });
    setQrDataUrl(url);
    setShowQrModal(true);
  };

  const hasPhone = !!companyPhone;
  const hasAddress = !!settings?.address;
  const hasBank = !!settings?.bank_name && !!settings?.bank_account && !!settings?.bank_holder;
  const hasBankDoc = !!settings?.bank_account_image_url;
  const hasBusinessVerified = !!settings?.business_verified_at;

  const consultStatus = settings?.consult_apply_status ?? null;
  const consultEnabled = settings?.consult_enabled ?? false;

  const applyBadge = consultStatus ? consultApplyLabels[consultStatus] : null;
  const mailOrderNumber = settings?.mail_order_number ?? null;
  const soldCount = settings?.sold_count ?? 0;

  return (
    <div className="space-y-3">
      <h2 className="text-xl font-bold text-gray-900">대시보드</h2>

      {/* 통신판매업 미신고 경고 */}
      {!mailOrderNumber && (
        <div className={`rounded-2xl py-4 px-4 -mx-4 flex items-center justify-between gap-3 md:mx-0 border ${
          soldCount >= 31 ? "bg-red-50 border-red-200" : "bg-yellow-50 border-yellow-200"
        }`}>
          <div>
            <p className={`text-sm font-semibold ${soldCount >= 31 ? "text-red-700" : "text-yellow-700"}`}>현재 통신판매업 신고가 되어있지 않습니다</p>
            <p className={`text-xs mt-0.5 ${soldCount >= 31 ? "text-red-500" : "text-yellow-600"}`}>
              {soldCount >= 50
                ? "판매 수량이 50개를 초과해 판매가 정지되었습니다. 통신판매업 신고번호를 등록해주세요."
                : soldCount >= 31
                ? "판매 수량이 31개를 넘었습니다. 50개 판매 시 자동으로 판매가 정지됩니다. 통신판매업 신고번호를 등록해주세요."
                : "신고번호를 등록하지 않으면 50개 판매 시 판매가 자동으로 정지됩니다."}
            </p>
          </div>
          <button
            onClick={() => onNavigate("ordersettings")}
            className={`shrink-0 text-sm font-bold transition-colors ${
              soldCount >= 31 ? "text-red-600 hover:text-red-700" : "text-yellow-700 hover:text-yellow-800"
            }`}
          >
            {Math.min(soldCount, 50)}/50 →
          </button>
        </div>
      )}

      {/* 메뉴 URL */}
      <div data-coach="own-link" className="bg-white py-4 px-4 -mx-4 flex items-center gap-3 md:mx-0 md:rounded-2xl md:px-5">
        <div className="flex-1 min-w-0">
          <p className="text-xs text-gray-400 mb-0.5">링크 공유</p>
          <p className="text-sm text-gray-700 truncate font-mono">{menuUrl}</p>
        </div>
        <div className="flex items-center gap-2 shrink-0">
          <button
            onClick={handleShowQr}
            className="px-3 py-1.5 rounded-lg border border-gray-200 text-xs text-gray-600 hover:bg-gray-50 transition-colors"
          >
            QR 코드
          </button>
          <button
            onClick={openCopyModal}
            className="px-3 py-1.5 rounded-lg border border-gray-200 text-xs text-gray-600 hover:bg-gray-50 transition-colors"
          >
            {copied ? "복사됨 ✓" : "URL 복사"}
          </button>
        </div>
      </div>

      {/* URL 복사 — 링크를 올릴 곳을 고르면 출처(?utm_source=)가 붙은 주소를 복사 */}
      {showCopyModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4" onClick={() => setShowCopyModal(false)}>
          <div className="relative bg-white rounded-2xl shadow-xl w-full max-w-sm p-6 space-y-4" onClick={(e) => e.stopPropagation()}>
            {/* 닫기 — 복사해도 창이 닫히지 않아 직접 닫는다 (바깥을 눌러도 닫힘) */}
            <button
              type="button"
              onClick={() => setShowCopyModal(false)}
              aria-label="닫기"
              className="absolute top-3 right-3 w-7 h-7 flex items-center justify-center rounded-full text-gray-300 hover:text-gray-600 hover:bg-gray-100 transition-colors"
            >
              <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                <path strokeLinecap="round" strokeLinejoin="round" d="M6 18 18 6M6 6l12 12" />
              </svg>
            </button>
            {linkSource === null ? (
            <>
            <div className="pr-6">
              <h3 className="text-sm font-semibold text-gray-900">링크를 올릴 곳을 선택해주세요</h3>
              <p className="text-xs text-gray-600 mt-1 leading-relaxed">
                이 주소로 방문한 손님만 통계 탭 &lsquo;유입 분석&rsquo;에 채널별 방문·주문으로 집계돼요. 기본 주소로 방문하면 &lsquo;직접 유입&rsquo;으로만 잡혀요.
              </p>
            </div>

            <div className="grid grid-cols-2 gap-2">
              {([
                ["kakao", "카카오톡"],
                ["instagram", "인스타그램"],
                ["blog", "블로그"],
                ["naver", "네이버"],
              ] as const).map(([source, label]) => (
                <button
                  key={source}
                  type="button"
                  onClick={() => pickSource(source)}
                  className={channelBtnCls(source)}
                >
                  {label}
                </button>
              ))}
              <button
                type="button"
                onClick={() => pickSource("")}
                className={channelBtnCls("base")}
              >
                기본 주소
              </button>
              <button
                type="button"
                onClick={() => setShowCustomInput((v) => !v)}
                className={`py-2.5 rounded-xl border text-sm transition-colors ${showCustomInput ? "border-gold-400 bg-gold-50 text-gold-700" : "border-gray-200 text-gray-700 hover:border-gold-400 hover:bg-gold-50"}`}
              >
                기타 (직접 입력)
              </button>
            </div>

            {showCustomInput && (
              <div className="space-y-1.5">
                <div className="flex gap-2">
                  <input
                    type="text"
                    value={customChannel}
                    onChange={(e) => setCustomChannel(e.target.value.toLowerCase().replace(/[^a-z0-9_-]/g, ""))}
                    onKeyDown={(e) => { if (e.key === "Enter" && customValid) pickSource(customChannel); }}
                    placeholder="예) youtube, band"
                    maxLength={30}
                    autoFocus
                    className="flex-1 min-w-0 px-3 py-2 border border-gray-200 rounded-lg text-sm font-mono focus:outline-none focus:border-gold-400"
                  />
                  <button
                    type="button"
                    onClick={() => pickSource(customChannel)}
                    disabled={!customValid}
                    className="px-3 py-2 rounded-lg text-white text-sm font-medium transition-colors disabled:opacity-40 whitespace-nowrap bg-gold-500 hover:bg-gold-600"
                  >
                    다음
                  </button>
                </div>
                <p className="text-[11px] text-gray-400">영어 소문자·숫자로 입력해주세요. (한글·띄어쓰기는 입력되지 않아요)</p>
              </div>
            )}
            </>
            ) : (
            <>
            {/* 2단계 — 어떤 페이지 링크를 공유할지 */}
            <div className="pr-6">
              <button type="button" onClick={() => setLinkSource(null)} className="text-xs text-gray-400 hover:text-gray-600 mb-1">← 올릴 곳 다시 고르기</button>
              <h3 className="text-sm font-semibold text-gray-900">어떤 링크를 공유할까요?</h3>
            </div>
            <div className="space-y-2">
              {(() => {
                const row = (key: string, label: string, url: string | null, extra?: React.ReactNode) => (
                  <div key={key} className="flex items-center gap-2">
                    <span className="w-[104px] shrink-0 text-sm text-gray-700 whitespace-nowrap">{label}</span>
                    <div className="flex-1 min-w-0">{extra}</div>
                    <button
                      type="button"
                      disabled={!url}
                      onClick={() => url && copyLink(withSource(url), key)}
                      className={`shrink-0 px-3 py-2 rounded-lg text-xs font-medium whitespace-nowrap transition-colors ${!url ? "bg-gray-100 text-gray-300 cursor-not-allowed" : copiedKey === key ? "bg-green-500 text-white" : "bg-gold-500 text-white hover:bg-gold-600"}`}
                    >
                      {copiedKey === key ? "복사됨 ✓" : "복사"}
                    </button>
                  </div>
                );
                // 고르기 — 기본 선택 상자 대신 누르면 목록 창 (상품은 사진·이름·가격)
                const select = (value: string, onChange: (v: string) => void, options: PickItem[], placeholder: string, title: string) => {
                  const cur = options.find((o) => o.value === value);
                  return (
                    <button
                      type="button"
                      onClick={() => setPicker({ title, items: options, selected: value, onPick: (v) => { onChange(v); setCopiedKey(null); setPicker(null); } })}
                      className="w-full min-w-0 flex items-center justify-between gap-1 border border-gray-200 rounded-lg px-2.5 py-1.5 text-sm bg-white hover:border-gold-400 text-left"
                    >
                      <span className={`truncate ${cur ? "text-gray-800" : "text-gray-500"}`}>{cur ? cur.label : placeholder}</span>
                      <svg className="w-3.5 h-3.5 shrink-0 text-gray-400" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}><path strokeLinecap="round" strokeLinejoin="round" d="m19.5 8.25-7.5 7.5-7.5-7.5" /></svg>
                    </button>
                  );
                };
                return (
                  <>
                    {row("home", "첫 상담 화면", menuUrl)}
                    {row("menu", "메뉴 소개 화면", `${menuUrl}/menu`)}
                    {typeOptions.length > 0 && row("type", "상품 종류", pickType ? `${menuUrl}/menu?type=${encodeURIComponent(pickType)}` : null, select(pickType, setPickType, typeOptions.map((t) => ({ value: t, label: t })), "고르기", "상품 종류 고르기"))}
                    {seasonOptions.length > 0 && row("season", "시즌 메뉴", pickSeason ? `${menuUrl}/menu?tab=season&season=${encodeURIComponent(pickSeason)}` : null, select(pickSeason, setPickSeason, seasonOptions.map((t) => ({ value: t, label: t })), "고르기", "시즌 고르기"))}
                    {hasInstant && row("instant", instantLabel, `${menuUrl}/menu?tab=instant`)}
                    {orderable.length > 0 && row("product", "상품", pickProduct ? `${menuUrl}/products/${pickProduct}` : null, select(pickProduct, setPickProduct, orderable.map((p) => ({ value: p.id, label: p.name, image: p.image_url ?? null, sub: `${(p.price ?? 0).toLocaleString()}원` })), "상품 고르기", "상품 고르기"))}
                  </>
                );
              })()}
            </div>
            </>
            )}

          </div>
        </div>
      )}

      {picker && <PickListModal title={picker.title} items={picker.items} selected={picker.selected} onPick={picker.onPick} onClose={() => setPicker(null)} />}

      {showQrModal && qrDataUrl && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4" onClick={() => setShowQrModal(false)}>
          <div className="bg-white rounded-2xl shadow-xl w-full max-w-xs p-6 space-y-4 text-center" onClick={(e) => e.stopPropagation()}>
            <div>
              <h3 className="text-sm font-semibold text-gray-900">매장 QR 코드</h3>
              <p className="text-xs text-gray-400 mt-1 break-all font-mono">{channelUrl("qr")}</p>
            </div>
            <img src={qrDataUrl} alt="매장 QR 코드" className="w-full rounded-xl border border-gray-100" />
            <div className="flex gap-2">
              <a
                href={qrDataUrl}
                download="brand-qr.png"
                className="flex-1 bg-gold-500 text-white py-2.5 rounded-xl text-sm font-medium hover:bg-gold-600 transition-colors"
              >
                이미지 저장
              </a>
              <button
                type="button"
                onClick={() => setShowQrModal(false)}
                className="flex-1 border border-gray-200 text-gray-500 py-2.5 rounded-xl text-sm hover:border-gray-400 transition-colors"
              >
                닫기
              </button>
            </div>
          </div>
        </div>
      )}

      <div className="grid grid-cols-1 md:grid-cols-2 gap-3 bg-transparent -mx-4 md:gap-4 md:mx-0">

        {/* 발행할 현금영수증 — 있을 때만 (실제 화면과 같다) */}
        {receiptTodo.length > 0 && (
          <div className="bg-white py-4 px-4 md:rounded-2xl md:px-5 md:col-span-2">
            <div className="flex items-center justify-between mb-3">
              <div className="flex items-center gap-1.5">
                <h3 className="text-sm font-semibold text-gray-700">발행할 현금영수증</h3>
                <span className="text-xs font-semibold text-amber-600 bg-amber-50 rounded-full px-2 py-0.5">{receiptTodo.length}건</span>
                <InfoTip label="발행할 현금영수증 설명">
                  <span className="block">계좌이체로 결제가 완료됐고 손님이 현금영수증을 신청한 예약이에요.</span>
                  <span className="block">홈택스에서 발행한 뒤 예약 상세에서 &lsquo;발행 완료로 표시&rsquo;를 누르면 목록에서 빠져요.</span>
                </InfoTip>
              </div>
              <button
                onClick={() => onNavigate("reservations", CASH_RECEIPT_FILTER)}
                className="text-xs text-gray-400 hover:text-gold-500 transition-colors shrink-0"
              >
                전체보기 →
              </button>
            </div>
            <div className="space-y-1.5">
              {receiptTodo.slice(0, 3).map((item) => (
                <button
                  key={item.id}
                  onClick={() => onNavigate("reservations", CASH_RECEIPT_FILTER)}
                  className="w-full flex items-center gap-2.5 bg-gray-50 rounded-xl py-2.5 px-3 hover:bg-gray-100 transition-colors text-left"
                >
                  <span className="text-xs text-gray-400 w-11 shrink-0 tabular-nums">{Number(item.desired_date.slice(5, 7))}/{Number(item.desired_date.slice(8, 10))}</span>
                  <span className="text-sm text-gray-700 flex-1 min-w-0 truncate">{item.orderer_name}</span>
                  <span className="text-xs text-gray-400 shrink-0">{item.cash_receipt_type}</span>
                  <span className="text-xs font-medium text-gray-700 shrink-0 tabular-nums">{(item.final_price ?? 0).toLocaleString()}원</span>
                </button>
              ))}
              {receiptTodo.length > 3 && (
                <button
                  onClick={() => onNavigate("reservations", CASH_RECEIPT_FILTER)}
                  className="w-full text-center text-xs text-gray-400 hover:text-gold-500 transition-colors py-1.5"
                >
                  +{receiptTodo.length - 3}건 더보기
                </button>
              )}
            </div>
          </div>
        )}

        {/* 오늘 예약 정보 */}
        <div data-coach="own-today" className="bg-white py-4 px-4 md:rounded-2xl md:px-5 md:col-span-2">
          <div className="flex items-center justify-between mb-3">
            <div>
              <h3 className="text-sm font-semibold text-gray-700">오늘 예약 정보</h3>
              <p className="text-xs text-gray-400 mt-0.5">
                {todayItems.length === 0
                  ? "오늘 예정된 예약이 없습니다"
                  : `총 ${todayItems.length}건 · 대기 ${todayItems.filter((i) => i.status === "미확인" || i.status === "준비중").length}건`}
              </p>
            </div>
            <button
              onClick={() => onNavigate("reservations")}
              className="text-xs text-gray-400 hover:text-gold-500 transition-colors shrink-0"
            >
              전체보기 →
            </button>
          </div>
          {todayItems.length > 0 && (
            <div className="space-y-1.5">
              {todayItems.slice(0, 4).map((item) => {
                const statusStyle =
                  item.status === "미확인" ? "bg-red-50 text-red-500"
                  : item.status === "준비중" ? "bg-blue-50 text-blue-500"
                  : item.status === "픽업/배송완료" ? "bg-green-50 text-green-600"
                  : "bg-gray-100 text-gray-400";
                return (
                  <button
                    key={item.id}
                    onClick={() => onNavigate("reservations", item.status)}
                    className="w-full flex items-center gap-2.5 bg-gray-50 rounded-xl py-2.5 px-3 hover:bg-gray-100 transition-colors text-left"
                  >
                    <span className="text-xs text-gray-400 w-11 shrink-0">{item.desired_time?.slice(0, 5) ?? "--:--"}</span>
                    <span className="text-sm text-gray-700 flex-1 min-w-0 truncate">{item.orderer_name}</span>
                    <span className="text-xs text-gray-400 shrink-0">{item.delivery_type}</span>
                    <span className={`text-xs font-medium px-2 py-0.5 rounded-full shrink-0 ${statusStyle}`}>
                      {item.status === "픽업/배송완료" ? "완료" : item.status}
                    </span>
                  </button>
                );
              })}
              {todayItems.length > 4 && (
                <button
                  onClick={() => onNavigate("reservations")}
                  className="w-full text-center text-xs text-gray-400 hover:text-gold-500 transition-colors py-1.5"
                >
                  +{todayItems.length - 4}건 더보기
                </button>
              )}
            </div>
          )}
        </div>

        {/* 예약 현황 — 미확인·준비중은 오늘 이후 전체, 완료·취소는 이번 달 */}
        <div data-coach="own-counts" className="bg-white py-4 px-4 md:rounded-2xl md:px-5">
          <div className="flex items-center justify-between mb-3">
            <div className="flex items-center gap-1.5">
              <h3 className="text-sm font-semibold text-gray-700">예약 현황</h3>
              {/* 칸마다 세는 기간이 달라 (i)로 설명 */}
              <InfoTip label="예약 현황 기준 보기">
                <span className="block"><b className="font-semibold">미확인·준비중</b> — 오늘 이후 전체</span>
                <span className="block"><b className="font-semibold">완료·취소</b> — 이번 달</span>
              </InfoTip>
            </div>
            <button
              onClick={() => onNavigate("reservations")}
              className="text-xs text-gray-400 hover:text-gold-500 transition-colors"
            >
              관리 →
            </button>
          </div>
          <div className="grid grid-cols-4 gap-2 text-center">
            {[
              { label: "미확인", statusKey: "미확인", value: reservationCounts.미확인 },
              { label: "준비중", statusKey: "준비중", value: reservationCounts.준비중 },
              { label: "완료", statusKey: "픽업/배송완료", value: reservationCounts.완료 },
              { label: "취소", statusKey: "취소", value: reservationCounts.취소 },
            ].map(({ label, statusKey, value }) => (
              <button
                key={label}
                onClick={() => onNavigate("reservations", statusKey)}
                className="bg-gray-50 rounded-xl py-3 hover:bg-gray-100 transition-colors cursor-pointer"
              >
                {/* 미확인이 있으면 숫자만 빨간색 (확인할 게 있다는 신호 — 알림 종과 같은 빨강) */}
                <p className={`text-lg font-semibold ${statusKey === "미확인" && value > 0 ? "text-red-500" : "text-gray-900"}`}>{value}</p>
                <p className="text-xs text-gray-400 mt-0.5">{label}</p>
              </button>
            ))}
          </div>
        </div>

        {/* 기능 ON/OFF */}
        <div data-coach="own-features" className="bg-white py-4 px-4 md:rounded-2xl md:px-5">
          <div className="flex items-center justify-between mb-1">
            <h3 className="text-sm font-semibold text-gray-700">기능 현황</h3>
            <button
              onClick={() => onNavigate("reservation")}
              className="text-xs text-gray-400 hover:text-gold-500 transition-colors"
            >
              설정 →
            </button>
          </div>
          <StatusBadge on={consultEnabled} label="맞춤 주문" />
          <StatusBadge on={settings?.delivery_enabled ?? false} label="배송" />
          <StatusBadge on={settings?.message_card_enabled ?? false} label="메시지 카드" />
          <StatusBadge on={settings?.shopping_bag_enabled ?? false} label="쇼핑백" />
          <StatusBadge on={settings?.preservative_enabled ?? false} label="생화 수명연장제" />
        </div>

        {/* 맞춤 주문 신청 상태 */}
        <div className="bg-white py-4 px-4 md:col-span-2 md:rounded-2xl md:px-5">
          <div className="flex items-center justify-between mb-3">
            <div className="flex items-center gap-2">
              <h3 className="text-sm font-semibold text-gray-700">맞춤 주문 신청</h3>
              {applyBadge && (
                <span className={`text-xs font-medium px-2 py-0.5 rounded-full border ${applyBadge.color}`}>
                  {applyBadge.label}
                </span>
              )}
            </div>
            <button
              onClick={() => onNavigate("company")}
              className="text-xs text-gray-400 hover:text-gold-500 transition-colors"
            >
              매장 정보 →
            </button>
          </div>

          {consultStatus === "approved" ? (
            <p className="text-xs text-green-600">승인이 완료되었습니다. 맞춤 주문 탭에서 기능을 활성화할 수 있습니다.</p>
          ) : (
            <div className="space-y-2.5">
              <p className="text-xs text-gray-400 mb-3">
                {consultStatus === "pending"
                  ? "운영자 검토 중입니다. 승인 후 맞춤 주문을 활성화할 수 있습니다."
                  : consultStatus === "rejected"
                  ? "반려되었습니다. 아래 항목을 확인하고 다시 신청해주세요."
                  : "아래 항목을 모두 완료한 뒤 맞춤 주문을 신청할 수 있습니다."}
              </p>
              <CheckItem ok={hasPhone} label="매장 전화번호 입력" tab="company" onNavigate={onNavigate} />
              <CheckItem ok={hasAddress} label="매장 주소 입력" tab="company" onNavigate={onNavigate} />
              <CheckItem ok={hasBank} label="계좌 정보 입력 (은행·계좌번호·예금주)" tab="company" onNavigate={onNavigate} />
              <CheckItem ok={hasBankDoc} label="통장사본 업로드" tab="company" onNavigate={onNavigate} />
              <CheckItem ok={hasBusinessVerified} label="사업자등록번호 인증" tab="company" onNavigate={onNavigate} />
            </div>
          )}
        </div>

      </div>
    </div>
  );
}
