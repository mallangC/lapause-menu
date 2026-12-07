"use client";

import { Fragment, useState, useCallback, useEffect } from "react";
import * as XLSX from "xlsx";
import { PLATFORM_FEE_CHARGED_LABEL, PG_FEE_PERCENT_LABEL } from "@/lib/constants";

/** 한국 날짜 YYYY-MM-DD (toISOString 은 UTC라 새벽 0~9시에 어제가 된다) */
const kstDate = (d: Date) => new Date(d.getTime() + 9 * 60 * 60 * 1000).toISOString().slice(0, 10);

interface Company {
  id: string;
  name: string;
}

interface PendingItem {
  company_id: string;
  company_name: string;
  bank_name: string | null;
  bank_account: string | null;
  bank_holder: string | null;
  business_number: string | null;
  reservation_count: number;
  total_amount: number;
  net_amount: number;
  reservation_ids: string[];
  /** 예약별 결제 금액 (결제일 순) — 예약 수를 누르면 더하기 식으로 보여 준다 */
  amounts?: { amount: number; paid_at: string }[];
  /** 판매 신청이 승인된 정산 계좌가 없음 — 정산에서 뺀다 */
  bank_unapproved?: boolean;
  /** 승인 뒤 사장님이 계좌를 바꿈 — 승인된 계좌(위 bank_*)로 이체, 바꾼 계좌는 다시 승인받아야 쓴다 */
  bank_changed?: boolean;
}

interface Settlement {
  id: string;
  company_id: string;
  company_name: string;
  bank_name: string | null;
  bank_account: string | null;
  bank_holder: string | null;
  business_number: string | null;
  period_start: string;
  period_end: string;
  year_month: string;
  total_amount: number;
  gross_amount: number;
  fee_amount: number;
  margin_amount: number;
  status: "pending" | "completed" | "cancelled";
  transferred_at: string | null;
  transfer_memo: string | null;
  tax_invoice_number: string | null;
  tax_invoice_issued_at: string | null;
  reservation_count: number;
}

interface Props {
  companies: Company[];
}

type InnerTab = "target" | "history";

// "2026-02-22" -> "26-0222"
const shortDate = (dateStr: string) => {
  if (!dateStr || dateStr.length < 10) return dateStr;
  return `${dateStr.slice(2, 4)}-${dateStr.slice(5, 7)}${dateStr.slice(8, 10)}`;
};

export default function SettlementsTab({ companies }: Props) {
  const [innerTab, setInnerTab] = useState<InnerTab>("target");

  // 정산 대상 탭
  const now = new Date();
  const thisMonth = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}`;
  const [periodStart, setPeriodStart] = useState("");
  const [periodEnd, setPeriodEnd] = useState("");
  const [lastSettledDate, setLastSettledDate] = useState<string | null>(null);
  const [recommendedEnd, setRecommendedEnd] = useState<string | null>(null);
  const [initLoading, setInitLoading] = useState(true);
  const [pendingItems, setPendingItems] = useState<PendingItem[] | null>(null);
  const [pendingLoading, setPendingLoading] = useState(false);
  // 예약 수를 눌러 결제 금액 내역을 펼친 매장
  const [openAmounts, setOpenAmounts] = useState<Set<string>>(new Set());
  const toggleAmounts = (companyId: string) =>
    setOpenAmounts((prev) => {
      const next = new Set(prev);
      if (next.has(companyId)) next.delete(companyId); else next.add(companyId);
      return next;
    });

  // 이체 완료 모달
  const today = kstDate(now);
  const [completeModal, setCompleteModal] = useState(false);
  const [transferredAt, setTransferredAt] = useState(today);
  const [transferMemo, setTransferMemo] = useState("");
  const [completeLoading, setCompleteLoading] = useState(false);

  // 정산 내역 탭
  const [history, setHistory] = useState<Settlement[] | null>(null);
  const [historyLoading, setHistoryLoading] = useState(false);
  const [historyMonth, setHistoryMonth] = useState(thisMonth);

  // 세금계산서 모달
  const [taxModal, setTaxModal] = useState<Settlement | null>(null);
  const [taxNumber, setTaxNumber] = useState("");
  const [taxIssuedAt, setTaxIssuedAt] = useState("");
  const [taxLoading, setTaxLoading] = useState(false);

  useEffect(() => {
    (async () => {
      setInitLoading(true);
      const res = await fetch("/api/operator/settlements/pending");
      if (res.ok) {
        const data = await res.json();
        setLastSettledDate(data.lastSettledDate ?? null);
        if (data.autoStart) setPeriodStart(data.autoStart);
        if (data.recommendedEnd) {
          setRecommendedEnd(data.recommendedEnd);
          setPeriodEnd(data.recommendedEnd);
        }
      }
      setInitLoading(false);
    })();
  }, []);

  const fetchPending = useCallback(async () => {
    if (!periodStart || !periodEnd) return;
    setPendingLoading(true);
    const res = await fetch(
      `/api/operator/settlements/pending?period_start=${periodStart}&period_end=${periodEnd}`
    );
    if (res.ok) setPendingItems(await res.json());
    setPendingLoading(false);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [periodStart, periodEnd]);

  const fetchHistory = useCallback(async () => {
    setHistoryLoading(true);
    const res = await fetch("/api/operator/settlements");
    if (res.ok) {
      const data: Settlement[] = await res.json();
      setHistory(data.filter(s => s.year_month === historyMonth));
    }
    setHistoryLoading(false);
  }, [historyMonth]);

  const handleDownloadExcel = () => {
    if (!payableItems.length) return;

    // 승인된 정산 계좌가 있는 매장만 이체 파일에 넣는다
    const rows = payableItems.map((item) => ({
      입금은행: item.bank_name ?? "",
      입금계좌: item.bank_account ?? "",
      고객관리성명: item.bank_holder ?? "",
      이체금액: item.net_amount,
      // 운영자(보내는) 통장에 찍히는 글자 — 어느 매장에 보냈는지 알 수 있게 한글 매장 이름만 (띄어쓰기 없이, 길면 앞 7자)
      출금통장표시내용: (item.company_name ?? "").replace(/\s+/g, "").slice(0, 7),
      // 매장(받는) 통장에 찍히는 글자 — 누가 보낸 돈인지 알 수 있게
      입금통장표시내용: "Flo.Aide정산",
      입금인코드: "",
      비고: `${shortDate(periodStart)}~${shortDate(periodEnd)} 정산`,
      업체사용key: item.company_id,
    }));

    const ws = XLSX.utils.json_to_sheet(rows);

    // 입금계좌 컬럼을 텍스트 형식으로 (앞자리 0 보존)
    const range = XLSX.utils.decode_range(ws["!ref"] ?? "A1");
    for (let R = range.s.r + 1; R <= range.e.r; R++) {
      const cell = ws[XLSX.utils.encode_cell({ r: R, c: 1 })];
      if (cell) cell.z = "@";
    }

    // 컬럼 너비
    ws["!cols"] = [
      { wch: 12 }, { wch: 18 }, { wch: 14 }, { wch: 14 }, { wch: 16 }, { wch: 16 }, { wch: 12 }, { wch: 20 }, { wch: 24 },
    ];

    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, "대량이체");
    XLSX.writeFile(wb, `신한_대량이체_${periodStart}_${periodEnd}.xlsx`);
  };

  const handleComplete = async () => {
    if (!payableItems.length || !transferredAt) return;
    setCompleteLoading(true);

    const res = await fetch("/api/operator/settlements/batch", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        items: payableItems.map(i => ({
          company_id: i.company_id,
          total_amount: i.net_amount,
          reservation_ids: i.reservation_ids,
        })),
        period_start: periodStart,
        period_end: periodEnd,
        transferred_at: transferredAt,
        transfer_memo: transferMemo || null,
      }),
    });

    if (res.ok) {
      setCompleteModal(false);
      setPendingItems(null);
      alert("정산 완료 처리되었습니다.");
    } else {
      const data = await res.json();
      alert(data.error ?? "오류가 발생했습니다.");
    }
    setCompleteLoading(false);
  };

  const handleTaxInvoice = async () => {
    if (!taxModal) return;
    setTaxLoading(true);
    const res = await fetch(`/api/operator/settlements/${taxModal.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        action: "tax_invoice",
        tax_invoice_number: taxNumber,
        tax_invoice_issued_at: taxIssuedAt || null,
      }),
    });
    if (res.ok) {
      setTaxModal(null);
      fetchHistory();
    } else {
      const data = await res.json();
      alert(data.error ?? "오류가 발생했습니다.");
    }
    setTaxLoading(false);
  };

  const handleDownloadTaxExcel = () => {
    if (!history?.length) return;

    const toSupply = (amountIncludingVat: number) => Math.round(amountIncludingVat / 1.1);

    const rows = history.map((s) => {
      const feeAmount = s.gross_amount - s.total_amount; // 수수료 합계 (1.5% + 부가세 = 1.65%)
      const pgFee = feeAmount - s.margin_amount; // 토스 PG 수수료 (1.65%, 부가세 포함)
      const feeSupply = toSupply(feeAmount);
      const pgSupply = toSupply(pgFee);
      const marginSupply = toSupply(s.margin_amount);
      return {
        매장명: s.company_name,
        사업자번호: s.business_number ?? "",
        정산기간: `${fmt(s.period_start)}~${fmt(s.period_end)}`,
        결제총액: s.gross_amount,
        수수료합계_2퍼센트: feeAmount,
        수수료_공급가액: feeSupply,
        수수료_부가세: feeAmount - feeSupply,
        PG수수료_1_65퍼센트: pgFee,
        PG수수료_공급가액: pgSupply,
        PG수수료_부가세: pgFee - pgSupply,
        순마진_0_35퍼센트: s.margin_amount,
        순마진_공급가액: marginSupply,
        순마진_부가세: s.margin_amount - marginSupply,
        정산액: s.total_amount,
        이체일: fmt(s.transferred_at),
        세금계산서번호: s.tax_invoice_number ?? "",
      };
    });

    const totalRow = {
      매장명: "합계",
      사업자번호: "",
      정산기간: "",
      결제총액: history.reduce((sum, s) => sum + s.gross_amount, 0),
      수수료합계_2퍼센트: history.reduce((sum, s) => sum + (s.gross_amount - s.total_amount), 0),
      수수료_공급가액: rows.reduce((sum, r) => sum + r.수수료_공급가액, 0),
      수수료_부가세: rows.reduce((sum, r) => sum + r.수수료_부가세, 0),
      PG수수료_1_65퍼센트: rows.reduce((sum, r) => sum + r.PG수수료_1_65퍼센트, 0),
      PG수수료_공급가액: rows.reduce((sum, r) => sum + r.PG수수료_공급가액, 0),
      PG수수료_부가세: rows.reduce((sum, r) => sum + r.PG수수료_부가세, 0),
      순마진_0_35퍼센트: history.reduce((sum, s) => sum + s.margin_amount, 0),
      순마진_공급가액: rows.reduce((sum, r) => sum + r.순마진_공급가액, 0),
      순마진_부가세: rows.reduce((sum, r) => sum + r.순마진_부가세, 0),
      정산액: history.reduce((sum, s) => sum + s.total_amount, 0),
      이체일: "",
      세금계산서번호: "",
    };

    const ws = XLSX.utils.json_to_sheet([...rows, totalRow]);
    ws["!cols"] = [
      { wch: 16 }, { wch: 14 }, { wch: 18 }, { wch: 12 }, { wch: 14 }, { wch: 12 }, { wch: 10 },
      { wch: 14 }, { wch: 12 }, { wch: 10 }, { wch: 14 }, { wch: 12 }, { wch: 10 }, { wch: 12 }, { wch: 10 }, { wch: 16 },
    ];

    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, "세금계산");
    XLSX.writeFile(wb, `세금계산_${historyMonth}.xlsx`);
  };

  const fmt = (s: string | null) => s ? s.slice(0, 10) : "—";
  const fmtMoney = (n: number) => n.toLocaleString() + "원";
  // 정산할 매장 — 판매 신청이 승인된 정산 계좌가 있는 곳만 (계좌가 없는 매장은 표에만 보이고 이체·완료 처리에서 빠진다)
  const payableItems = (pendingItems ?? []).filter((i) => !i.bank_unapproved);
  const excludedCount = (pendingItems?.length ?? 0) - payableItems.length;
  const totalAmount = payableItems.reduce((sum, i) => sum + i.net_amount, 0);
  const totalGross = payableItems.reduce((sum, i) => sum + i.total_amount, 0);

  // 월 옵션 (최근 12개월)
  const monthOptions = Array.from({ length: 12 }, (_, i) => {
    const d = new Date(now.getFullYear(), now.getMonth() - i, 1);
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;
  });

  return (
    <div className="space-y-4">
      {/* 이너 탭 */}
      <div className="flex border-b border-gray-200">
        {([
          { key: "target", label: "정산 대상" },
          { key: "history", label: "정산 내역" },
        ] as const).map(tab => (
          <button
            key={tab.key}
            onClick={() => setInnerTab(tab.key)}
            className={`px-4 py-2 text-xs font-medium transition-colors border-b-2 -mb-px ${
              innerTab === tab.key
                ? "border-gray-900 text-gray-900"
                : "border-transparent text-gray-400 hover:text-gray-600"
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {/* ── 정산 대상 탭 ── */}
      {innerTab === "target" && (
        <div className="space-y-4">
          {/* 마지막 정산일 배너 */}
          {!initLoading && (
            <div className="flex items-start gap-2 bg-blue-50 border border-blue-100 rounded-xl px-4 py-3 text-sm">
              <span className="text-blue-400 mt-px">ℹ</span>
              <div className="text-blue-700">
                {lastSettledDate
                  ? <>마지막 정산 완료일: <strong>{lastSettledDate}</strong></>
                  : <>이전 정산 내역이 없습니다.</>
                }
                {" "}· 결제일이 오래된 건이라도 아직 정산하지 않은 건은 종료일 안에 있으면 항상 다시 조회됩니다.
              </div>
            </div>
          )}

          <div className="flex items-end gap-3 flex-wrap">
            <div>
              <label className="block text-xs text-gray-400 mb-1">시작일 (참고용, 조회에 영향 없음)</label>
              <input
                type="date"
                value={periodStart}
                onChange={e => { setPeriodStart(e.target.value); setPendingItems(null); }}
                className="border border-gray-200 rounded-lg px-3 py-2 text-sm bg-gray-50"
              />
            </div>
            <span className="text-gray-400 pb-2">~</span>
            <div>
              <label className="block text-xs text-gray-400 mb-1">
                종료일 <span className="text-orange-400">(토스 정산 기준: 영업일 4일 전까지 권장)</span>
              </label>
              <input
                type="date"
                value={periodEnd}
                max={recommendedEnd ?? undefined}
                onChange={e => { setPeriodEnd(e.target.value); setPendingItems(null); }}
                className="border border-gray-200 rounded-lg px-3 py-2 text-sm"
              />
            </div>
            <button
              onClick={fetchPending}
              disabled={pendingLoading || !periodStart || !periodEnd || initLoading}
              className="px-4 py-2 bg-gray-900 text-white text-sm rounded-lg hover:bg-gray-700 disabled:opacity-50 transition-colors"
            >
              {pendingLoading ? "조회 중..." : "정산 대상 조회"}
            </button>
          </div>

          {pendingItems !== null && (
            <>
              {pendingItems.length === 0 ? (
                <div className="bg-white border border-gray-200 rounded-2xl px-6 py-12 text-center text-gray-300 text-sm">
                  {periodStart} ~ {periodEnd} 기간에 정산할 내역이 없습니다.
                </div>
              ) : (
                <>
                  <div className="bg-white border border-gray-200 rounded-2xl overflow-hidden">
                    <div className="overflow-x-auto">
                      <table className="w-full text-sm">
                        <thead>
                          <tr className="border-b border-gray-100 text-xs text-gray-400">
                            <th className="text-left px-6 py-3 font-medium">매장</th>
                            <th className="text-left px-6 py-3 font-medium">은행</th>
                            <th className="text-left px-6 py-3 font-medium">계좌번호</th>
                            <th className="text-left px-6 py-3 font-medium">예금주</th>
                            <th className="text-right px-6 py-3 font-medium">예약 수</th>
                            <th className="text-right px-6 py-3 font-medium">결제 금액</th>
                            <th className="text-right px-6 py-3 font-medium">정산 금액 <span className="text-gray-300">(수수료 {PLATFORM_FEE_CHARGED_LABEL} 차감)</span></th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-gray-50">
                          {pendingItems.map(item => (
                            <Fragment key={item.company_id}>
                            <tr className={item.bank_unapproved ? "bg-red-50/40 text-gray-400" : "hover:bg-gray-50"}>
                              <td className="px-6 py-3.5">
                                <div className={`font-medium ${item.bank_unapproved ? "text-gray-400 line-through" : "text-gray-900"}`}>{item.company_name}</div>
                                {item.business_number && (
                                  <div className="text-xs text-gray-400">{item.business_number}</div>
                                )}
                                {item.bank_unapproved && (
                                  <div className="mt-1 text-xs text-red-500 font-medium">승인된 정산 계좌 없음 · 이번 정산에서 제외</div>
                                )}
                                {item.bank_changed && (
                                  <div className="mt-1 text-xs text-amber-600 font-medium">사장님이 계좌를 바꿈 · 승인된 계좌로 이체 (새 계좌는 재승인 필요)</div>
                                )}
                              </td>
                              <td className="px-6 py-3.5 text-gray-600">{item.bank_name ?? <span className="text-gray-300">—</span>}</td>
                              <td className="px-6 py-3.5 font-mono text-gray-700">{item.bank_account ?? <span className="text-gray-300">—</span>}</td>
                              <td className="px-6 py-3.5 text-gray-600">{item.bank_holder ?? <span className="text-gray-300">—</span>}</td>
                              <td className="px-6 py-3.5 text-right text-gray-700">
                                {item.reservation_count >= 2 && item.amounts?.length ? (
                                  <button
                                    type="button"
                                    onClick={() => toggleAmounts(item.company_id)}
                                    className="underline decoration-dotted underline-offset-4 hover:text-gray-900"
                                    title="예약별 결제 금액 보기"
                                  >
                                    {item.reservation_count}건 {openAmounts.has(item.company_id) ? "▴" : "▾"}
                                  </button>
                                ) : (
                                  <>{item.reservation_count}건</>
                                )}
                              </td>
                              <td className="px-6 py-3.5 text-right text-gray-400">{fmtMoney(item.total_amount)}</td>
                              <td className="px-6 py-3.5 text-right font-semibold text-gray-900">{fmtMoney(item.net_amount)}</td>
                            </tr>
                            {openAmounts.has(item.company_id) && item.amounts && (
                              <tr className="bg-gray-50/60">
                                <td colSpan={7} className="px-6 py-3 text-right text-sm text-gray-600">
                                  <span className="text-xs text-gray-400 mr-2">결제 금액 (수수료 차감 전)</span>
                                  {item.amounts.map((a, i) => (
                                    <span key={i} className="whitespace-nowrap">
                                      {i > 0 && <span className="text-gray-300 mx-1.5">+</span>}
                                      <span title={shortDate(kstDate(new Date(a.paid_at)))}>{fmtMoney(a.amount)}</span>
                                    </span>
                                  ))}
                                  <span className="text-gray-300 mx-1.5">=</span>
                                  <span className="font-semibold text-gray-900 whitespace-nowrap">{fmtMoney(item.total_amount)}</span>
                                </td>
                              </tr>
                            )}
                            </Fragment>
                          ))}
                        </tbody>
                        <tfoot>
                          <tr className="border-t-2 border-gray-100 bg-gray-50">
                            <td colSpan={5} className="px-6 py-3 text-sm text-gray-500 font-medium">
                              총 {payableItems.length}개 매장{excludedCount > 0 && <span className="text-red-500"> · 정산 계좌 미승인 {excludedCount}곳 제외</span>}
                            </td>
                            <td className="px-6 py-3 text-right text-sm text-gray-400">
                              {fmtMoney(totalGross)}
                            </td>
                            <td className="px-6 py-3 text-right text-base font-bold text-gray-900">
                              {fmtMoney(totalAmount)}
                            </td>
                          </tr>
                        </tfoot>
                      </table>
                    </div>
                  </div>

                  {/* 액션 버튼 */}
                  <div className="flex justify-end gap-3">
                    <button
                      onClick={handleDownloadExcel}
                      className="px-5 py-2.5 border border-gray-200 text-sm text-gray-700 rounded-lg hover:bg-gray-50 transition-colors flex items-center gap-2"
                    >
                      <span>엑셀 다운로드</span>
                      <span className="text-xs text-gray-400">(신한 대량이체)</span>
                    </button>
                    <button
                      onClick={() => {
                        setTransferredAt(kstDate(now));
                        setTransferMemo("");
                        setCompleteModal(true);
                      }}
                      className="px-5 py-2.5 bg-blue-600 text-white text-sm rounded-lg hover:bg-blue-700 transition-colors"
                    >
                      이체 완료 처리
                    </button>
                  </div>
                </>
              )}
            </>
          )}
        </div>
      )}

      {/* ── 정산 내역 탭 ── */}
      {innerTab === "history" && (
        <div className="space-y-4">
          <div className="flex items-end gap-3">
            <div>
              <label className="block text-xs text-gray-400 mb-1">월 선택</label>
              <select
                value={historyMonth}
                onChange={e => { setHistoryMonth(e.target.value); setHistory(null); }}
                className="border border-gray-200 rounded-lg px-3 py-2 text-sm"
              >
                {monthOptions.map(m => <option key={m} value={m}>{m}</option>)}
              </select>
            </div>
            <button
              onClick={fetchHistory}
              disabled={historyLoading}
              className="px-4 py-2 bg-gray-900 text-white text-sm rounded-lg hover:bg-gray-700 disabled:opacity-50 transition-colors"
            >
              {historyLoading ? "조회 중..." : "조회"}
            </button>
          </div>

          {history !== null && (
            history.length === 0 ? (
              <div className="bg-white border border-gray-200 rounded-2xl px-6 py-12 text-center text-gray-300 text-sm">
                {historyMonth}에 정산 내역이 없습니다.
              </div>
            ) : (
              <>
                {/* 요약 */}
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 md:gap-4">
                  <div className="bg-white border border-gray-200 rounded-2xl p-5">
                    <p className="text-xs text-gray-400 mb-1">결제 총액</p>
                    <p className="text-2xl font-semibold text-gray-900">{fmtMoney(history.reduce((s, i) => s + i.gross_amount, 0))}</p>
                    <p className="text-xs text-gray-400 mt-1">{historyMonth} 기준</p>
                  </div>
                  <div className="bg-white border border-gray-200 rounded-2xl p-5">
                    <p className="text-xs text-gray-400 mb-1">매장 정산액</p>
                    <p className="text-2xl font-semibold text-gray-900">{fmtMoney(history.reduce((s, i) => s + i.total_amount, 0))}</p>
                    <p className="text-xs text-gray-400 mt-1">실제 이체된 금액</p>
                  </div>
                  <div className="bg-white border border-gray-200 rounded-2xl p-5">
                    <p className="text-xs text-gray-400 mb-1">Flo.Aide 순마진</p>
                    <p className="text-2xl font-semibold text-gold-600">{fmtMoney(history.reduce((s, i) => s + i.margin_amount, 0))}</p>
                    <p className="text-xs text-gray-400 mt-1">수수료 {PLATFORM_FEE_CHARGED_LABEL} 중 PG({PG_FEE_PERCENT_LABEL}) 제외분</p>
                  </div>
                </div>

                <div className="flex justify-end">
                  <button
                    onClick={handleDownloadTaxExcel}
                    className="px-5 py-2.5 border border-gray-200 text-sm text-gray-700 rounded-lg hover:bg-gray-50 transition-colors flex items-center gap-2"
                  >
                    <span>세금계산 엑셀 다운로드</span>
                    <span className="text-xs text-gray-400">({historyMonth})</span>
                  </button>
                </div>

              <div className="bg-white border border-gray-200 rounded-2xl overflow-hidden">
                <div className="overflow-x-auto">
                  <table className="w-full text-sm">
                    <thead>
                      <tr className="border-b border-gray-100 text-xs text-gray-400">
                        <th className="text-left px-6 py-3 font-medium">매장</th>
                        <th className="text-left px-6 py-3 font-medium">정산 기간</th>
                        <th className="text-right px-6 py-3 font-medium">예약</th>
                        <th className="text-right px-6 py-3 font-medium">결제 총액</th>
                        <th className="text-right px-6 py-3 font-medium">정산액</th>
                        <th className="text-right px-6 py-3 font-medium">순마진</th>
                        <th className="text-left px-6 py-3 font-medium">이체일</th>
                        <th className="text-left px-6 py-3 font-medium">세금계산서</th>
                        <th className="text-left px-6 py-3 font-medium"></th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-gray-50">
                      {history.map(s => (
                        <tr key={s.id} className="hover:bg-gray-50">
                          <td className="px-6 py-3.5">
                            <div className="font-medium text-gray-900">{s.company_name}</div>
                            {s.business_number && <div className="text-xs text-gray-400">{s.business_number}</div>}
                          </td>
                          <td className="px-6 py-3.5 text-xs text-gray-500 whitespace-nowrap">
                            {fmt(s.period_start)} ~ {fmt(s.period_end)}
                          </td>
                          <td className="px-6 py-3.5 text-right text-gray-700">{s.reservation_count}건</td>
                          <td className="px-6 py-3.5 text-right text-gray-400 whitespace-nowrap">{fmtMoney(s.gross_amount)}</td>
                          <td className="px-6 py-3.5 text-right font-semibold text-gray-900 whitespace-nowrap">{fmtMoney(s.total_amount)}</td>
                          <td className="px-6 py-3.5 text-right text-gold-600 whitespace-nowrap">{fmtMoney(s.margin_amount)}</td>
                          <td className="px-6 py-3.5 text-xs text-gray-500">
                            {s.transferred_at ? (
                              <>
                                <div>{fmt(s.transferred_at)}</div>
                                {s.transfer_memo && <div className="text-gray-400">{s.transfer_memo}</div>}
                              </>
                            ) : <span className="text-gray-300">—</span>}
                          </td>
                          <td className="px-6 py-3.5 text-xs">
                            {s.tax_invoice_number ? (
                              <div className="text-gray-700 font-medium">{s.tax_invoice_number}</div>
                            ) : (
                              <span className="text-gray-300">미등록</span>
                            )}
                          </td>
                          <td className="px-6 py-3.5">
                            <button
                              onClick={() => {
                                setTaxModal(s);
                                setTaxNumber(s.tax_invoice_number ?? "");
                                setTaxIssuedAt(s.tax_invoice_issued_at?.slice(0, 10) ?? "");
                              }}
                              className="px-2.5 py-1 text-xs bg-gray-50 text-gray-600 rounded-lg hover:bg-gray-100 transition-colors whitespace-nowrap"
                            >
                              세금계산서
                            </button>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
              </>
            )
          )}
        </div>
      )}

      {/* 이체 완료 모달 */}
      {completeModal && (
        <div className="fixed inset-0 bg-black/40 z-50 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl p-6 w-full max-w-sm shadow-xl">
            <h3 className="text-base font-semibold text-gray-900 mb-1">이체 완료 처리</h3>
            <p className="text-xs text-gray-400 mb-4">
              {payableItems.length}개 매장 · 합계 {fmtMoney(totalAmount)}
            </p>
            <div className="space-y-3">
              <div>
                <label className="block text-xs text-gray-500 mb-1">이체일 *</label>
                <input
                  type="date"
                  value={transferredAt}
                  onChange={e => setTransferredAt(e.target.value)}
                  className="w-full border border-gray-200 rounded-lg px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs text-gray-500 mb-1">메모 (선택)</label>
                <input
                  type="text"
                  value={transferMemo}
                  onChange={e => setTransferMemo(e.target.value)}
                  placeholder={`${shortDate(periodStart)}~${shortDate(periodEnd)} 정산`}
                  className="w-full border border-gray-200 rounded-lg px-3 py-2 text-sm"
                />
              </div>
            </div>
            <div className="flex gap-2 mt-5">
              <button
                onClick={() => setCompleteModal(false)}
                className="flex-1 py-2 border border-gray-200 rounded-lg text-sm text-gray-600 hover:bg-gray-50"
              >
                취소
              </button>
              <button
                onClick={handleComplete}
                disabled={completeLoading || !transferredAt}
                className="flex-1 py-2 bg-blue-600 text-white rounded-lg text-sm hover:bg-blue-700 disabled:opacity-40 transition-colors"
              >
                {completeLoading ? "처리 중..." : "완료 처리"}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* 세금계산서 모달 */}
      {taxModal && (
        <div className="fixed inset-0 bg-black/40 z-50 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl p-6 w-full max-w-sm shadow-xl">
            <h3 className="text-base font-semibold text-gray-900 mb-1">세금계산서 등록</h3>
            <p className="text-xs text-gray-400 mb-4">
              {taxModal.company_name} · {taxModal.year_month}
            </p>
            <div className="space-y-3">
              <div>
                <label className="block text-xs text-gray-500 mb-1">세금계산서 번호 *</label>
                <input
                  type="text"
                  value={taxNumber}
                  onChange={e => setTaxNumber(e.target.value)}
                  placeholder="홈택스 발행 번호"
                  className="w-full border border-gray-200 rounded-lg px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs text-gray-500 mb-1">발행일</label>
                <input
                  type="date"
                  value={taxIssuedAt}
                  onChange={e => setTaxIssuedAt(e.target.value)}
                  className="w-full border border-gray-200 rounded-lg px-3 py-2 text-sm"
                />
              </div>
            </div>
            <div className="flex gap-2 mt-5">
              <button onClick={() => setTaxModal(null)} className="flex-1 py-2 border border-gray-200 rounded-lg text-sm text-gray-600 hover:bg-gray-50">
                취소
              </button>
              <button
                onClick={handleTaxInvoice}
                disabled={taxLoading || !taxNumber}
                className="flex-1 py-2 bg-gray-900 text-white rounded-lg text-sm hover:bg-gray-700 disabled:opacity-40 transition-colors"
              >
                {taxLoading ? "저장 중..." : "저장"}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
