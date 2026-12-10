"use client";

import { useEffect, useRef, useState } from "react";
import { createClient } from "@/lib/supabase/client";
import InfoTip from "@/components/InfoTip";
import { formatMoney, formatPhone, parseMoney, parsePhone } from "@/lib/format";

// 지출 관리 — 꽃시장·농장 등에서 산 내역(지출 내역)과 거래처(거래처 관리)
// 표: expenses · expense_vendors · expense_vendor_stats (supabase/migrations/2026-12/20261210a_expenses.sql)

export const EXPENSE_CATEGORIES = ["꽃&그린", "식물", "화병&화기", "부자재", "공과금", "기타"] as const;
type Category = (typeof EXPENSE_CATEGORIES)[number];

/** 분류 점 색 — 목록에서 한눈에 구분 */
const CAT_DOT: Record<Category, string> = {
  "꽃&그린": "bg-rose-400",
  "식물": "bg-emerald-500",
  "화병&화기": "bg-sky-400",
  "부자재": "bg-amber-400",
  "공과금": "bg-violet-400",
  "기타": "bg-gray-400",
};

interface Vendor { id: string; name: string; phone: string | null; place: string | null }
type VendorExtra = { phone?: string | null; place?: string | null };
/** 상호 이름으로 거래처 찾기 — 없으면 새로 만든다 (extra: 새로 만들 때 같이 넣을 전화번호·구매처) */
type EnsureVendor = (name: string, extra?: VendorExtra) => Promise<string | null>;
interface Expense { id: string; spent_on: string; category: Category; item: string; quantity: number | null; amount: number; vendor_id: string | null }

const WEEK = ["일", "월", "화", "수", "목", "금", "토"];
const won = (n: number) => `${n.toLocaleString("ko-KR")}원`;
/** 오늘 (손님 휴대폰 기준 날짜) YYYY-MM-DD */
const todayKey = () => {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
};
/** "2026-12-09" → "12월 9일 (수)" */
const dayLabel = (k: string) => {
  const [y, m, d] = k.split("-").map(Number);
  return `${m}월 ${d}일 (${WEEK[new Date(y, m - 1, d).getDay()]})`;
};
/** 개당 가격 — 총액 ÷ 갯수 (나눠떨어지지 않으면 원 단위 반올림) */
const unitPrice = (amount: number, qty: number | null) => (qty && qty > 1 ? Math.round(amount / qty) : null);

const inputCls = "w-full h-9 rounded-lg border border-gray-200 bg-white px-2.5 text-sm text-gray-800 placeholder:text-gray-300 focus:outline-none focus:border-gold-400";
/** 필터 줄 선택 칸 — 너비는 자리마다 따로 */
const selectCls = "h-9 rounded-lg border border-gray-200 bg-white px-2.5 text-sm text-gray-700 focus:outline-none focus:border-gold-400";

export default function ExpensesTab({ companyId }: { companyId: string }) {
  const supabase = createClient();
  const [view, setView] = useState<"list" | "vendors">("list");
  const [vendors, setVendors] = useState<Vendor[]>([]);
  // 거래처 쪽에서 고치면 지출 내역의 상호 이름도 바뀌도록 / 지출을 넣으면 거래처 통계도 다시
  const [version, setVersion] = useState(0);

  const loadVendors = async () => {
    const { data } = await supabase.from("expense_vendors").select("id, name, phone, place").eq("company_id", companyId).order("name");
    setVendors((data as Vendor[] | null) ?? []);
  };
  useEffect(() => { loadVendors(); /* eslint-disable-next-line react-hooks/exhaustive-deps */ }, [companyId]);

  /** 상호 이름으로 거래처 찾기 — 없으면 새로 만든다 (전화번호·구매처는 거래처 관리에서) */
  const ensureVendor: EnsureVendor = async (name, extra) => {
    const n = name.trim().slice(0, 50);
    if (!n) return null;
    const found = vendors.find((v) => v.name === n);
    if (found) return found.id;
    const { data, error } = await supabase
      .from("expense_vendors")
      .insert({ company_id: companyId, name: n, phone: extra?.phone || null, place: extra?.place?.trim().slice(0, 50) || null })
      .select("id, name, phone, place")
      .single();
    if (error) {
      // 다른 창에서 같은 이름을 먼저 만든 경우
      const { data: ex } = await supabase.from("expense_vendors").select("id, name, phone, place").eq("company_id", companyId).eq("name", n).maybeSingle();
      if (!ex) throw error;
      setVendors((prev) => (prev.some((v) => v.id === ex.id) ? prev : [...prev, ex as Vendor]));
      return ex.id as string;
    }
    setVendors((prev) => [...prev, data as Vendor].sort((a, b) => a.name.localeCompare(b.name, "ko")));
    return (data as Vendor).id;
  };

  return (
    <div className="space-y-4">
      <div className="flex items-center gap-1.5">
        <h2 className="text-xl font-medium text-gray-900">지출 관리</h2>
        <InfoTip label="지출 관리 설명">
          꽃시장·농장 등에서 산 내역을 적어 두는 곳이에요. 한 줄을 다 적고 Enter를 누르면 저장되고 바로 다음 줄을 적을 수 있어요. 처음 적은 상호는 거래처로 저장돼요. 전화번호와 구매처는 거래처 관리에서 넣을 수 있어요.
        </InfoTip>
      </div>

      {/* 하위 메뉴 */}
      <div className="inline-flex p-1 rounded-xl bg-gray-100">
        {([["list", "지출 내역"], ["vendors", "거래처 관리"]] as const).map(([k, label]) => (
          <button
            key={k}
            type="button"
            onClick={() => setView(k)}
            className={`px-4 py-1.5 rounded-lg text-sm transition-colors ${view === k ? "bg-white text-gray-900 font-medium shadow-sm" : "text-gray-500 hover:text-gray-700"}`}
          >
            {label}
          </button>
        ))}
      </div>

      <div className={view === "list" ? "" : "hidden"}>
        <ExpenseList companyId={companyId} vendors={vendors} ensureVendor={ensureVendor} version={version} onChanged={() => setVersion((v) => v + 1)} />
      </div>
      <div className={view === "vendors" ? "" : "hidden"}>
        <VendorList companyId={companyId} vendors={vendors} reloadVendors={loadVendors} version={version} onChanged={() => setVersion((v) => v + 1)} />
      </div>
    </div>
  );
}

// ───────────────────────────── 지출 내역 ─────────────────────────────

type Draft = { spent_on: string; category: Category; vendor: string; item: string; quantity: string; amount: string };
const emptyDraft = (keep?: Partial<Draft>): Draft => ({ spent_on: todayKey(), category: "꽃&그린", vendor: "", item: "", quantity: "", amount: "", ...keep });

function ExpenseList({ companyId, vendors, ensureVendor, version, onChanged }: {
  companyId: string; vendors: Vendor[]; ensureVendor: EnsureVendor; version: number; onChanged: () => void;
}) {
  const supabase = createClient();
  const now = new Date();
  const [ym, setYm] = useState({ y: now.getFullYear(), m: now.getMonth() + 1 });
  const [rows, setRows] = useState<Expense[] | null>(null);
  const [catFilter, setCatFilter] = useState<Category | null>(null);
  const [vendorFilter, setVendorFilter] = useState("");
  const [q, setQ] = useState("");
  const [editId, setEditId] = useState<string | null>(null);

  const vendorName = (id: string | null) => (id ? vendors.find((v) => v.id === id)?.name ?? "" : "");

  const load = async () => {
    const from = `${ym.y}-${String(ym.m).padStart(2, "0")}-01`;
    const last = new Date(ym.y, ym.m, 0).getDate();
    const to = `${ym.y}-${String(ym.m).padStart(2, "0")}-${last}`;
    const { data } = await supabase
      .from("expenses")
      .select("id, spent_on, category, item, quantity, amount, vendor_id")
      .eq("company_id", companyId)
      .gte("spent_on", from)
      .lte("spent_on", to)
      .order("spent_on", { ascending: false })
      .order("created_at", { ascending: false })
      .limit(3000);
    setRows((data as Expense[] | null) ?? []);
  };
  useEffect(() => { setRows(null); load(); /* eslint-disable-next-line react-hooks/exhaustive-deps */ }, [companyId, ym.y, ym.m, version]);

  const moveMonth = (d: number) => {
    setEditId(null);
    setYm(({ y, m }) => { const t = new Date(y, m - 1 + d, 1); return { y: t.getFullYear(), m: t.getMonth() + 1 }; });
  };
  const isThisMonth = ym.y === now.getFullYear() && ym.m === now.getMonth() + 1;

  const all = rows ?? [];
  const monthTotal = all.reduce((s, r) => s + r.amount, 0);
  const byCat = EXPENSE_CATEGORIES.map((c) => ({ c, sum: all.filter((r) => r.category === c).reduce((s, r) => s + r.amount, 0) }));
  const ql = q.trim().toLowerCase();
  const shown = all.filter((r) =>
    (!catFilter || r.category === catFilter)
    && (!vendorFilter || r.vendor_id === vendorFilter)
    && (!ql || r.item.toLowerCase().includes(ql) || vendorName(r.vendor_id).toLowerCase().includes(ql)));
  const filtered = !!(catFilter || vendorFilter || ql);
  const shownTotal = shown.reduce((s, r) => s + r.amount, 0);
  // 날짜별로 묶기 (그날 합계)
  const days: { day: string; list: Expense[]; sum: number }[] = [];
  for (const r of shown) {
    const g = days[days.length - 1];
    if (g && g.day === r.spent_on) { g.list.push(r); g.sum += r.amount; }
    else days.push({ day: r.spent_on, list: [r], sum: r.amount });
  }

  const remove = async (id: string) => {
    if (!confirm("이 지출을 지울까요?")) return;
    const { error } = await supabase.from("expenses").delete().eq("id", id);
    if (error) { alert("지우지 못했어요. 다시 시도해 주세요."); return; }
    setRows((prev) => (prev ?? []).filter((r) => r.id !== id));
    onChanged();
  };

  return (
    <div className="space-y-4">
      {/* 이번 달 요약 */}
      <div className="bg-white -mx-4 md:mx-0 p-4 md:p-5 md:rounded-2xl">
        <div className="flex items-center justify-between gap-3">
          <div className="flex items-center gap-1">
            <button type="button" onClick={() => moveMonth(-1)} aria-label="이전 달" className="w-8 h-8 rounded-lg flex items-center justify-center text-gray-400 hover:bg-gray-50 hover:text-gray-700">
              <Chevron dir="left" />
            </button>
            <p className="min-w-[96px] text-center text-[15px] font-semibold text-gray-900 tabular-nums">{ym.y}년 {ym.m}월</p>
            <button type="button" onClick={() => moveMonth(1)} disabled={isThisMonth} aria-label="다음 달" className="w-8 h-8 rounded-lg flex items-center justify-center text-gray-400 hover:bg-gray-50 hover:text-gray-700 disabled:opacity-30 disabled:hover:bg-transparent">
              <Chevron dir="right" />
            </button>
          </div>
          {!isThisMonth && (
            <button type="button" onClick={() => setYm({ y: now.getFullYear(), m: now.getMonth() + 1 })} className="text-xs text-gold-600 hover:underline underline-offset-2">이번 달로</button>
          )}
        </div>
        <div className="mt-3 flex items-end justify-between gap-3">
          <div>
            <p className="text-xs text-gray-400">총지출</p>
            <p className="text-2xl font-semibold text-gray-900 tabular-nums">{rows === null ? "—" : won(monthTotal)}</p>
          </div>
          <p className="text-xs text-gray-400 tabular-nums">{all.length}건</p>
        </div>
        {/* 분류별 합계 — 누르면 그 분류만 */}
        <div className="mt-4 grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2">
          {byCat.map(({ c, sum }) => {
            const on = catFilter === c;
            return (
              <button
                key={c}
                type="button"
                onClick={() => setCatFilter(on ? null : c)}
                className={`text-left rounded-xl border px-3 py-2 transition-colors ${on ? "border-gold-400 bg-gold-500/5" : "border-gray-100 hover:border-gray-200"}`}
              >
                <span className="flex items-center gap-1.5 text-xs text-gray-500"><span className={`w-1.5 h-1.5 rounded-full ${CAT_DOT[c]}`} />{c}</span>
                <span className={`block mt-0.5 text-sm font-medium tabular-nums ${sum > 0 ? "text-gray-900" : "text-gray-300"}`}>{won(sum)}</span>
              </button>
            );
          })}
        </div>
      </div>

      {/* 입력 + 목록 */}
      <div className="bg-white -mx-4 md:mx-0 md:rounded-2xl">
        <EntryRow vendors={vendors} ensureVendor={ensureVendor} companyId={companyId} onSaved={(r) => {
          // 보고 있는 달이면 바로 목록에, 다른 달이면 그 달로 이동
          const [y, m] = r.spent_on.split("-").map(Number);
          if (y === ym.y && m === ym.m) setRows((prev) => [r, ...(prev ?? [])].sort((a, b) => b.spent_on.localeCompare(a.spent_on)));
          else setYm({ y, m });
          onChanged();
        }} />

        {/* 필터 */}
        <div className="px-4 md:px-5 py-3 border-t border-gray-100 flex flex-col md:flex-row md:items-center gap-2">
          <div className="relative flex-1 min-w-0">
            <svg className="absolute left-2.5 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-300" fill="none" viewBox="0 0 24 24" strokeWidth={2} stroke="currentColor" aria-hidden><path strokeLinecap="round" strokeLinejoin="round" d="m21 21-4.35-4.35M17 10.5a6.5 6.5 0 1 1-13 0 6.5 6.5 0 0 1 13 0Z" /></svg>
            <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="품목·상호 검색" className={`${inputCls} pl-8`} />
          </div>
          <div className="flex items-center gap-2">
            <select value={vendorFilter} onChange={(e) => setVendorFilter(e.target.value)} className={`${selectCls} flex-1 md:flex-none md:w-44 min-w-0`}>
              <option value="">모든 거래처</option>
              {vendors.map((v) => <option key={v.id} value={v.id}>{v.name}</option>)}
            </select>
            <select value={catFilter ?? ""} onChange={(e) => setCatFilter((e.target.value || null) as Category | null)} className={`${selectCls} flex-1 md:flex-none md:w-36 min-w-0`}>
              <option value="">모든 분류</option>
              {EXPENSE_CATEGORIES.map((c) => <option key={c} value={c}>{c}</option>)}
            </select>
            {filtered && (
              <button type="button" onClick={() => { setCatFilter(null); setVendorFilter(""); setQ(""); }} className="shrink-0 text-xs text-gray-400 hover:text-gray-600 underline underline-offset-2">필터 해제</button>
            )}
          </div>
        </div>
        {filtered && rows !== null && (
          <p className="px-4 md:px-5 pb-2 text-xs text-gray-500">검색 결과 {shown.length}건 · <span className="font-semibold text-gray-800 tabular-nums">{won(shownTotal)}</span></p>
        )}

        {/* 목록 — 날짜별 */}
        {rows === null ? (
          <p className="py-12 text-center text-sm text-gray-400">불러오는 중...</p>
        ) : days.length === 0 ? (
          <p className="py-12 text-center text-sm text-gray-400">{filtered ? "조건에 맞는 지출이 없어요." : "이 달에 적은 지출이 없어요."}</p>
        ) : (
          <div className="pb-2">
            {/* 칸 이름 (PC) */}
            <div className="hidden md:grid grid-cols-[110px_minmax(0,1fr)_minmax(0,1.4fr)_120px_120px_64px] gap-3 px-5 py-2 border-y border-gray-100 bg-gray-50/60 text-[11px] text-gray-400">
              <span>분류</span><span>상호</span><span>품목</span><span className="text-right">갯수</span><span className="text-right">총액</span><span />
            </div>
            {days.map((g) => (
              <section key={g.day}>
                <div className="flex items-center justify-between px-4 md:px-5 pt-4 pb-1.5">
                  <p className="text-xs font-semibold text-gray-700">{dayLabel(g.day)}</p>
                  <p className="text-xs text-gray-500 tabular-nums">합계 <span className="font-semibold text-gray-800">{won(g.sum)}</span></p>
                </div>
                <ul className="divide-y divide-gray-50">
                  {g.list.map((r) =>
                    editId === r.id ? (
                      <li key={r.id} className="px-4 md:px-5 py-2 bg-gold-500/5">
                        <EditRow
                          row={r}
                          vendorName={vendorName(r.vendor_id)}
                          vendors={vendors}
                          ensureVendor={ensureVendor}
                          onCancel={() => setEditId(null)}
                          onSaved={(nr) => {
                            setEditId(null);
                            const [y, m] = nr.spent_on.split("-").map(Number);
                            setRows((prev) => {
                              const rest = (prev ?? []).filter((x) => x.id !== nr.id);
                              return y === ym.y && m === ym.m ? [...rest, nr].sort((a, b) => b.spent_on.localeCompare(a.spent_on)) : rest;
                            });
                            onChanged();
                          }}
                        />
                      </li>
                    ) : (
                      <ExpenseItem key={r.id} r={r} vendor={vendorName(r.vendor_id)} onEdit={() => setEditId(r.id)} onDelete={() => remove(r.id)} />
                    ),
                  )}
                </ul>
              </section>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}

function ExpenseItem({ r, vendor, onEdit, onDelete }: { r: Expense; vendor: string; onEdit: () => void; onDelete: () => void }) {
  const unit = unitPrice(r.amount, r.quantity);
  const actions = (
    <div className="flex items-center justify-end gap-0.5">
      <button type="button" onClick={onEdit} aria-label="수정" className="w-7 h-7 rounded-md flex items-center justify-center text-gray-300 hover:text-gray-600 hover:bg-gray-100">
        <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" strokeWidth={1.8} stroke="currentColor" aria-hidden><path strokeLinecap="round" strokeLinejoin="round" d="m16.862 4.487 1.687-1.688a1.875 1.875 0 1 1 2.652 2.652L10.582 16.07a4.5 4.5 0 0 1-1.897 1.13L6 18l.8-2.685a4.5 4.5 0 0 1 1.13-1.897l8.932-8.931Z" /></svg>
      </button>
      <button type="button" onClick={onDelete} aria-label="삭제" className="w-7 h-7 rounded-md flex items-center justify-center text-gray-300 hover:text-red-500 hover:bg-red-50">
        <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" strokeWidth={1.8} stroke="currentColor" aria-hidden><path strokeLinecap="round" strokeLinejoin="round" d="M6 18 18 6M6 6l12 12" /></svg>
      </button>
    </div>
  );
  return (
    <li className="group px-4 md:px-5 py-2.5 hover:bg-gray-50/60">
      {/* PC — 칸 맞춘 목록 */}
      <div className="hidden md:grid grid-cols-[110px_minmax(0,1fr)_minmax(0,1.4fr)_120px_120px_64px] gap-3 items-center text-sm">
        <span className="flex items-center gap-1.5 text-gray-500 text-xs"><span className={`w-1.5 h-1.5 rounded-full shrink-0 ${CAT_DOT[r.category]}`} />{r.category}</span>
        <span className="truncate text-gray-600">{vendor || <span className="text-gray-300">—</span>}</span>
        <span className="truncate text-gray-900">{r.item}</span>
        <span className="text-right tabular-nums text-gray-600">
          {r.quantity ? `${r.quantity.toLocaleString("ko-KR")}개` : <span className="text-gray-300">—</span>}
          {unit !== null && <span className="block text-[11px] text-gray-400">개당 {won(unit)}</span>}
        </span>
        <span className="text-right tabular-nums font-medium text-gray-900">{won(r.amount)}</span>
        <div className="opacity-0 group-hover:opacity-100 focus-within:opacity-100 transition-opacity">{actions}</div>
      </div>
      {/* 휴대폰 — 두 줄 */}
      <div className="md:hidden flex items-start gap-3">
        <span className={`mt-1.5 w-1.5 h-1.5 rounded-full shrink-0 ${CAT_DOT[r.category]}`} />
        <div className="flex-1 min-w-0">
          <div className="flex items-baseline justify-between gap-3">
            <p className="text-sm text-gray-900 truncate">{r.item}</p>
            <p className="text-sm font-medium text-gray-900 tabular-nums shrink-0">{won(r.amount)}</p>
          </div>
          <p className="mt-0.5 text-xs text-gray-400 truncate">
            {[r.category, vendor, r.quantity ? `${r.quantity.toLocaleString("ko-KR")}개` : "", unit !== null ? `개당 ${won(unit)}` : ""].filter(Boolean).join(" · ")}
          </p>
        </div>
        {actions}
      </div>
    </li>
  );
}

/** 입력 칸 묶음 — 새로 적기·고치기 같이 쓴다. Enter: 빈 칸이 남았으면 그 칸으로, 다 찼으면 저장 */
type EntryApi = { setD: (d: Draft) => void; focusItem: () => void };
// save는 hook이 넘겨주는 api로 칸을 비우고 커서를 옮긴다 (save 안에서 hook 결과를 직접 쓰면 만들기 전에 참조하게 돼 오류)
function useEntryFields(initial: Draft, save: (d: Draft, api: EntryApi) => Promise<boolean>) {
  const [d, setD] = useState<Draft>(initial);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  // ref는 하나씩 따로 만든다 (객체 안에서 useRef를 부르면 React Compiler가 객체째 기억해 두고 다음 그리기에서 훅을 건너뛴다)
  const spentRef = useRef<HTMLInputElement>(null);
  const categoryRef = useRef<HTMLSelectElement>(null);
  const vendorRef = useRef<HTMLInputElement>(null);
  const itemRef = useRef<HTMLInputElement>(null);
  const quantityRef = useRef<HTMLInputElement>(null);
  const amountRef = useRef<HTMLInputElement>(null);
  const refs = { spent_on: spentRef, category: categoryRef, vendor: vendorRef, item: itemRef, quantity: quantityRef, amount: amountRef };
  const order: (keyof Draft)[] = ["spent_on", "category", "vendor", "item", "quantity", "amount"];
  const missing = (x: Draft) => (!x.spent_on ? "spent_on" : !x.item.trim() ? "item" : !x.amount ? "amount" : null);

  const submit = async () => {
    if (busy) return;
    const m = missing(d);
    if (m) { setErr(m === "item" ? "품목을 적어 주세요." : m === "amount" ? "총액을 적어 주세요." : "구매일을 골라 주세요."); refs[m].current?.focus(); return; }
    setBusy(true);
    setErr(null);
    const ok = await save(d, { setD, focusItem: () => setTimeout(() => refs.item.current?.focus(), 0) }).catch(() => false);
    setBusy(false);
    if (!ok) setErr("저장하지 못했어요. 다시 시도해 주세요.");
  };
  const onKeyDown = (field: keyof Draft) => (e: React.KeyboardEvent) => {
    if (e.key !== "Enter" || e.nativeEvent.isComposing) return;
    e.preventDefault();
    // 필수 칸(품목·총액)이 다 찼으면 저장, 아니면 다음 칸으로
    if (!missing(d)) { submit(); return; }
    const next = order[order.indexOf(field) + 1];
    (next ? refs[next] : refs[missing(d)!]).current?.focus();
  };
  return { d, setD, busy, err, setErr, refs, submit, onKeyDown };
}

function Fields({ f, vendors, ensureVendor, submitLabel, onCancel }: {
  f: ReturnType<typeof useEntryFields>; vendors: Vendor[]; ensureVendor: EnsureVendor; submitLabel: string; onCancel?: () => void;
}) {
  const { d, setD, busy, refs, submit, onKeyDown } = f;
  const set = <K extends keyof Draft>(k: K, v: Draft[K]) => { setD((p) => ({ ...p, [k]: v })); f.setErr(null); };
  const unit = unitPrice(parseMoney(d.amount), Number(d.quantity) || null);
  return (
    <div className="grid grid-cols-2 md:grid-cols-[150px_120px_minmax(0,1fr)_minmax(0,1.4fr)_80px_130px_auto] gap-2 items-start">
      <input ref={refs.spent_on} type="date" value={d.spent_on} max={todayKey()} onChange={(e) => set("spent_on", e.target.value)} onKeyDown={onKeyDown("spent_on")} className={`${inputCls} tabular-nums`} aria-label="구매일" />
      <select ref={refs.category} value={d.category} onChange={(e) => set("category", e.target.value as Category)} onKeyDown={onKeyDown("category")} className={inputCls} aria-label="분류">
        {EXPENSE_CATEGORIES.map((c) => <option key={c} value={c}>{c}</option>)}
      </select>
      <VendorCombo
        inputRef={refs.vendor}
        value={d.vendor}
        vendors={vendors}
        ensureVendor={ensureVendor}
        onChange={(v) => set("vendor", v)}
        onEnter={onKeyDown("vendor")}
        onPicked={() => refs.item.current?.focus()}
      />
      <input ref={refs.item} value={d.item} onChange={(e) => set("item", e.target.value.slice(0, 100))} onKeyDown={onKeyDown("item")} placeholder="품목 (예: 장미 레드)" className={`${inputCls} col-span-2 md:col-span-1`} aria-label="품목" />
      <input ref={refs.quantity} inputMode="numeric" value={d.quantity} onChange={(e) => set("quantity", e.target.value.replace(/\D/g, "").slice(0, 6))} onKeyDown={onKeyDown("quantity")} placeholder="갯수" className={`${inputCls} text-right tabular-nums`} aria-label="갯수" />
      <div>
        <input ref={refs.amount} inputMode="numeric" value={d.amount} onChange={(e) => set("amount", formatMoney(e.target.value).slice(0, 13))} onKeyDown={onKeyDown("amount")} placeholder="총액" className={`${inputCls} text-right tabular-nums`} aria-label="총액" />
        {unit !== null && <p className="mt-0.5 text-right text-[11px] text-gray-400 tabular-nums">개당 {won(unit)}</p>}
      </div>
      <div className="col-span-2 md:col-span-1 flex gap-1.5">
        <button type="button" onClick={submit} disabled={busy} className="flex-1 md:flex-none h-9 px-4 rounded-lg bg-gold-500 text-white text-sm font-medium hover:bg-gold-600 disabled:opacity-60 whitespace-nowrap">
          {busy ? "저장 중" : submitLabel}
        </button>
        {onCancel && <button type="button" onClick={onCancel} className="h-9 px-3 rounded-lg border border-gray-200 text-sm text-gray-500 hover:bg-gray-50 whitespace-nowrap">취소</button>}
      </div>
    </div>
  );
}

/** 이름 비교용 — 띄어쓰기·대소문자 무시 */
const norm = (t: string) => t.replace(/\s+/g, "").toLowerCase();

/**
 * 상호 입력 — 글자를 치면 맞는 거래처 추천 (앞글자가 같은 상호 먼저, 그다음 중간에 들어간 상호)
 * ↑↓로 고르고 Enter, 목록에 없는 이름이면 '새 거래처로 추가'로 전화번호·구매처까지 바로 넣을 수 있다
 * (그냥 적고 저장해도 거래처로 저장된다 — 번호·구매처는 나중에 거래처 관리에서)
 */
function VendorCombo({ inputRef, value, vendors, ensureVendor, onChange, onEnter, onPicked }: {
  inputRef: React.RefObject<HTMLInputElement | null>; value: string; vendors: Vendor[]; ensureVendor: EnsureVendor;
  onChange: (v: string) => void; onEnter: (e: React.KeyboardEvent) => void; onPicked: () => void;
}) {
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(-1);
  const [adding, setAdding] = useState(false);
  const [phone, setPhone] = useState("");
  const [place, setPlace] = useState("");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  const qn = norm(value);
  const matches = qn
    ? [
        ...vendors.filter((v) => norm(v.name).startsWith(qn)),
        ...vendors.filter((v) => !norm(v.name).startsWith(qn) && (norm(v.name).includes(qn) || norm(v.place ?? "").includes(qn))),
      ].slice(0, 8)
    : vendors.slice(0, 8);
  const exact = vendors.some((v) => norm(v.name) === qn);
  const canAdd = !!value.trim() && !exact;
  // 목록 칸 수 — 추천 + (새 거래처로 추가)
  const count = matches.length + (canAdd ? 1 : 0);

  const pick = (name: string) => { onChange(name); setOpen(false); setActive(-1); onPicked(); };
  const startAdd = () => { setOpen(false); setActive(-1); setAdding(true); setPhone(""); setPlace(""); setErr(null); };

  const saveNew = async () => {
    if (busy) return;
    setBusy(true);
    setErr(null);
    try {
      await ensureVendor(value, { phone: parsePhone(phone) || null, place });
      setAdding(false);
      onPicked();
    } catch {
      setErr("저장하지 못했어요. 다시 시도해 주세요.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="relative col-span-2 md:col-span-1">
      <input
        ref={inputRef}
        value={value}
        onChange={(e) => { onChange(e.target.value.slice(0, 50)); setOpen(true); setActive(-1); setAdding(false); }}
        onFocus={() => setOpen(true)}
        onBlur={() => setTimeout(() => setOpen(false), 120)}
        onKeyDown={(e) => {
          if (e.nativeEvent.isComposing) return;
          if (open && count > 0 && (e.key === "ArrowDown" || e.key === "ArrowUp")) {
            e.preventDefault();
            setActive((i) => (e.key === "ArrowDown" ? (i + 1) % count : (i - 1 + count) % count));
            return;
          }
          if (e.key === "Escape" && open) { e.stopPropagation(); setOpen(false); return; }
          // Tab — 추천 목록은 건너뛰고 바로 다음 칸(품목)으로 (적은 이름 그대로)
          if (e.key === "Tab") { setOpen(false); setActive(-1); return; }
          if (e.key === "Enter" && open && active >= 0) {
            e.preventDefault();
            if (active < matches.length) pick(matches[active].name); else startAdd();
            return;
          }
          if (e.key === "Enter") setOpen(false);
          onEnter(e);
        }}
        placeholder="상호"
        autoComplete="off"
        className={inputCls}
        aria-label="상호"
        role="combobox"
        aria-expanded={open && count > 0}
      />
      {open && count > 0 && (
        <ul className="absolute z-30 left-0 right-0 md:right-auto md:min-w-[280px] mt-1 py-1 rounded-xl border border-gray-100 bg-white shadow-lg max-h-72 overflow-y-auto" role="listbox">
          {matches.map((v, i) => (
            <li key={v.id} role="option" aria-selected={active === i}>
              <button
                type="button"
                tabIndex={-1}
                onMouseDown={(e) => e.preventDefault()}
                onClick={() => pick(v.name)}
                onMouseEnter={() => setActive(i)}
                className={`w-full text-left px-3 py-2 flex items-baseline justify-between gap-3 ${active === i ? "bg-gold-500/10" : ""}`}
              >
                <span className="text-sm text-gray-900 truncate">{v.name}</span>
                <span className="text-[11px] text-gray-400 truncate shrink-0 max-w-[50%]">{[v.place, v.phone ? formatPhone(v.phone) : ""].filter(Boolean).join(" · ")}</span>
              </button>
            </li>
          ))}
          {canAdd && (
            <li role="option" aria-selected={active === matches.length} className={matches.length > 0 ? "border-t border-gray-100 mt-1 pt-1" : ""}>
              <button
                type="button"
                tabIndex={-1}
                onMouseDown={(e) => e.preventDefault()}
                onClick={startAdd}
                onMouseEnter={() => setActive(matches.length)}
                className={`w-full text-left px-3 py-2 text-sm text-gold-600 ${active === matches.length ? "bg-gold-500/10" : ""}`}
              >
                + &lsquo;{value.trim()}&rsquo; 새 거래처로 추가
              </button>
            </li>
          )}
        </ul>
      )}
      {/* 새 거래처 — 전화번호(선택)·구매처 */}
      {adding && (
        <div
          className="absolute z-30 left-0 md:min-w-[280px] w-full mt-1 p-3 rounded-xl border border-gray-100 bg-white shadow-lg space-y-2"
          onKeyDown={(e) => {
            if (e.nativeEvent.isComposing) return;
            if (e.key === "Enter") { e.preventDefault(); e.stopPropagation(); saveNew(); }
            if (e.key === "Escape") { e.stopPropagation(); setAdding(false); inputRef.current?.focus(); }
          }}
        >
          <p className="text-xs font-medium text-gray-700">새 거래처 · <span className="text-gray-900">{value.trim()}</span></p>
          <input autoFocus value={place} onChange={(e) => setPlace(e.target.value)} placeholder="구매처 (예: 양재 꽃시장)" className={inputCls} aria-label="구매처" />
          <input value={phone} onChange={(e) => setPhone(formatPhone(e.target.value))} inputMode="tel" placeholder="전화번호 (없으면 비워 두세요)" className={`${inputCls} tabular-nums`} aria-label="전화번호" />
          {err && <p className="text-xs text-red-500">{err}</p>}
          <div className="flex gap-1.5">
            <button type="button" onClick={saveNew} disabled={busy} className="flex-1 h-8 rounded-lg bg-gold-500 text-white text-xs font-medium disabled:opacity-60">{busy ? "저장 중" : "거래처 저장"}</button>
            <button type="button" onClick={() => { setAdding(false); inputRef.current?.focus(); }} className="h-8 px-3 rounded-lg border border-gray-200 text-xs text-gray-500">닫기</button>
          </div>
        </div>
      )}
    </div>
  );
}

function EntryRow({ companyId, vendors, ensureVendor, onSaved }: {
  companyId: string; vendors: Vendor[]; ensureVendor: EnsureVendor; onSaved: (r: Expense) => void;
}) {
  const supabase = createClient();
  const f = useEntryFields(emptyDraft(), async (d, api) => {
    const vendor_id = await ensureVendor(d.vendor);
    const { data, error } = await supabase
      .from("expenses")
      .insert({ company_id: companyId, vendor_id, spent_on: d.spent_on, category: d.category, item: d.item.trim(), quantity: Number(d.quantity) || null, amount: parseMoney(d.amount) })
      .select("id, spent_on, category, item, quantity, amount, vendor_id")
      .single();
    if (error) return false;
    onSaved(data as Expense);
    // 구매일·분류·상호는 그대로 두고 (같은 가게에서 여러 개 산 걸 이어서 적기 편하게) 품목부터 다시
    api.setD(emptyDraft({ spent_on: d.spent_on, category: d.category, vendor: d.vendor }));
    api.focusItem();
    return true;
  });
  return (
    <div className="px-4 md:px-5 py-4">
      <p className="mb-2 text-xs font-medium text-gray-500">지출 적기 <span className="font-normal text-gray-400">· Enter로 저장하고 바로 다음 줄</span></p>
      <Fields f={f} vendors={vendors} ensureVendor={ensureVendor} submitLabel="추가" />
      {f.err && <p className="mt-1.5 text-xs text-red-500">{f.err}</p>}
    </div>
  );
}

function EditRow({ row, vendorName, vendors, ensureVendor, onCancel, onSaved }: {
  row: Expense; vendorName: string; vendors: Vendor[]; ensureVendor: EnsureVendor; onCancel: () => void; onSaved: (r: Expense) => void;
}) {
  const supabase = createClient();
  const f = useEntryFields(
    { spent_on: row.spent_on, category: row.category, vendor: vendorName, item: row.item, quantity: row.quantity ? String(row.quantity) : "", amount: formatMoney(String(row.amount)) },
    async (d) => {
      const vendor_id = await ensureVendor(d.vendor);
      const { data, error } = await supabase
        .from("expenses")
        .update({ vendor_id, spent_on: d.spent_on, category: d.category, item: d.item.trim(), quantity: Number(d.quantity) || null, amount: parseMoney(d.amount) })
        .eq("id", row.id)
        .select("id, spent_on, category, item, quantity, amount, vendor_id")
        .single();
      if (error) return false;
      onSaved(data as Expense);
      return true;
    },
  );
  useEffect(() => { f.refs.item.current?.focus(); /* eslint-disable-next-line react-hooks/exhaustive-deps */ }, []);
  return (
    <div onKeyDown={(e) => { if (e.key === "Escape") onCancel(); }}>
      <Fields f={f} vendors={vendors} ensureVendor={ensureVendor} submitLabel="저장" onCancel={onCancel} />
      {f.err && <p className="mt-1.5 text-xs text-red-500">{f.err}</p>}
    </div>
  );
}

// ───────────────────────────── 거래처 관리 ─────────────────────────────

interface VendorStat { vendor_id: string; purchase_days: number; total_amount: number; last_spent_on: string | null }
type Sort = "recent" | "amount" | "name";

function VendorList({ companyId, vendors, reloadVendors, version, onChanged }: {
  companyId: string; vendors: Vendor[]; reloadVendors: () => Promise<void>; version: number; onChanged: () => void;
}) {
  const supabase = createClient();
  const [stats, setStats] = useState<Record<string, VendorStat>>({});
  const [q, setQ] = useState("");
  const [sort, setSort] = useState<Sort>("recent");
  const [openId, setOpenId] = useState<string | null>(null);
  const [adding, setAdding] = useState(false);
  // 지출 적을 때 상호만 적어 생긴 거래처 — 구매처를 아직 안 적은 곳만 모아 보기
  const [onlyEmpty, setOnlyEmpty] = useState(false);
  const emptyCount = vendors.filter((v) => !v.place).length;

  useEffect(() => {
    supabase.from("expense_vendor_stats").select("vendor_id, purchase_days, total_amount, last_spent_on").eq("company_id", companyId).then(({ data }) => {
      setStats(Object.fromEntries(((data as VendorStat[] | null) ?? []).map((s) => [s.vendor_id, s])));
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [companyId, version, vendors.length]);

  const ql = q.trim().toLowerCase();
  const list = vendors
    .filter((v) => !onlyEmpty || !v.place)
    .filter((v) => !ql || v.name.toLowerCase().includes(ql) || (v.place ?? "").toLowerCase().includes(ql) || (v.phone ?? "").includes(ql.replace(/\D/g, "") || "\u0000"))
    .map((v) => ({ v, s: stats[v.id] }))
    .sort((a, b) =>
      sort === "name" ? a.v.name.localeCompare(b.v.name, "ko")
      : sort === "amount" ? (b.s?.total_amount ?? 0) - (a.s?.total_amount ?? 0)
      : (b.s?.last_spent_on ?? "").localeCompare(a.s?.last_spent_on ?? ""));

  return (
    <div className="bg-white -mx-4 md:mx-0 md:rounded-2xl">
      <div className="px-4 md:px-5 py-3 flex flex-col md:flex-row md:items-center gap-2 border-b border-gray-100">
        <div className="relative flex-1 min-w-0">
          <svg className="absolute left-2.5 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-300" fill="none" viewBox="0 0 24 24" strokeWidth={2} stroke="currentColor" aria-hidden><path strokeLinecap="round" strokeLinejoin="round" d="m21 21-4.35-4.35M17 10.5a6.5 6.5 0 1 1-13 0 6.5 6.5 0 0 1 13 0Z" /></svg>
          <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="상호·구매처·전화번호 검색" className={`${inputCls} pl-8`} />
        </div>
        <div className="flex items-center gap-2">
          <select value={sort} onChange={(e) => setSort(e.target.value as Sort)} className={`${selectCls} flex-1 md:flex-none md:w-36`}>
            <option value="recent">최근 구매순</option>
            <option value="amount">구매 금액순</option>
            <option value="name">이름순</option>
          </select>
          <button type="button" onClick={() => { setAdding(true); setOpenId(null); }} className="h-9 px-3.5 rounded-lg border border-gold-400 text-sm text-gold-600 hover:bg-gold-500/5 whitespace-nowrap">+ 거래처 추가</button>
        </div>
      </div>

      {(emptyCount > 0 || onlyEmpty) && (
        <div className="px-4 md:px-5 py-2 border-b border-gray-100">
          <button
            type="button"
            onClick={() => setOnlyEmpty((v) => !v)}
            className={`text-xs px-2.5 py-1 rounded-full border transition-colors ${onlyEmpty ? "border-gold-400 bg-gold-500/10 text-gold-700" : "border-gray-200 text-gray-500 hover:border-gray-300"}`}
          >
            구매처를 안 적은 거래처 <span className="tabular-nums font-medium">{emptyCount}</span>
          </button>
        </div>
      )}

      {adding && (
        <div className="px-4 md:px-5 py-4 border-b border-gray-100 bg-gold-500/5">
          <VendorForm
            companyId={companyId}
            onCancel={() => setAdding(false)}
            onSaved={async () => { setAdding(false); await reloadVendors(); }}
          />
        </div>
      )}

      {/* 칸 이름 (PC) */}
      {list.length > 0 && (
        <div className="hidden md:grid grid-cols-[minmax(0,1.2fr)_minmax(0,1fr)_130px_80px_120px_100px_20px] gap-3 px-5 py-2 bg-gray-50/60 border-b border-gray-100 text-[11px] text-gray-400">
          <span>상호</span><span>구매처</span><span>전화번호</span><span className="text-right">구매 횟수</span><span className="text-right">총 구매 금액</span><span className="text-right">마지막 구매</span><span />
        </div>
      )}
      {vendors.length === 0 ? (
        <p className="py-12 text-center text-sm text-gray-400 break-keep">아직 거래처가 없어요.<br />지출을 적을 때 상호를 적으면 자동으로 추가돼요.</p>
      ) : list.length === 0 ? (
        <p className="py-12 text-center text-sm text-gray-400">검색 결과가 없어요.</p>
      ) : (
        <ul className="divide-y divide-gray-100">
          {list.map(({ v, s }) => (
            <VendorRow
              key={v.id}
              v={v}
              s={s}
              open={openId === v.id}
              onToggle={() => setOpenId((cur) => (cur === v.id ? null : v.id))}
              companyId={companyId}
              version={version}
              onChanged={async () => { await reloadVendors(); onChanged(); }}
            />
          ))}
        </ul>
      )}
    </div>
  );
}

function VendorRow({ v, s, open, onToggle, companyId, version, onChanged }: {
  v: Vendor; s: VendorStat | undefined; open: boolean; onToggle: () => void; companyId: string; version: number; onChanged: () => Promise<void>;
}) {
  const supabase = createClient();
  const [history, setHistory] = useState<Expense[] | null>(null);
  const [editing, setEditing] = useState(false);

  useEffect(() => {
    if (!open) return;
    supabase
      .from("expenses")
      .select("id, spent_on, category, item, quantity, amount, vendor_id")
      .eq("vendor_id", v.id)
      .order("spent_on", { ascending: false })
      .order("created_at", { ascending: false })
      .limit(500)
      .then(({ data }) => setHistory((data as Expense[] | null) ?? []));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, v.id, version]);

  const remove = async () => {
    if (!confirm(`'${v.name}' 거래처를 지울까요?\n적어 둔 지출 내역은 지워지지 않고 상호만 비어요.`)) return;
    const { error } = await supabase.from("expense_vendors").delete().eq("id", v.id);
    if (error) { alert("지우지 못했어요. 다시 시도해 주세요."); return; }
    await onChanged();
  };

  // 산 내역 — 달별로 묶기
  const months: { ym: string; list: Expense[]; sum: number }[] = [];
  for (const r of history ?? []) {
    const k = r.spent_on.slice(0, 7);
    const g = months[months.length - 1];
    if (g && g.ym === k) { g.list.push(r); g.sum += r.amount; } else months.push({ ym: k, list: [r], sum: r.amount });
  }
  const last = s?.last_spent_on ? s.last_spent_on.slice(2).replace(/-/g, ".") : "—";

  return (
    <li>
      <button type="button" onClick={onToggle} aria-expanded={open} className="w-full text-left px-4 md:px-5 py-3 hover:bg-gray-50/60">
        <div className="hidden md:grid grid-cols-[minmax(0,1.2fr)_minmax(0,1fr)_130px_80px_120px_100px_20px] gap-3 items-center text-sm">
          <span className="truncate font-medium text-gray-900">{v.name}</span>
          <span className="truncate text-gray-500">{v.place || <span className="text-gray-300">—</span>}</span>
          <span className="tabular-nums text-gray-500">{v.phone ? formatPhone(v.phone) : <span className="text-gray-300">—</span>}</span>
          <span className="text-right tabular-nums text-gray-600">{s?.purchase_days ?? 0}회</span>
          <span className="text-right tabular-nums font-medium text-gray-900">{won(Number(s?.total_amount ?? 0))}</span>
          <span className="text-right tabular-nums text-gray-500">{last}</span>
          <Chevron dir={open ? "up" : "down"} />
        </div>
        <div className="md:hidden flex items-start justify-between gap-3">
          <div className="min-w-0">
            <p className="text-sm font-medium text-gray-900 truncate">{v.name}{v.place && <span className="ml-1.5 text-xs font-normal text-gray-400">{v.place}</span>}</p>
            <p className="mt-0.5 text-xs text-gray-400 tabular-nums">{s?.purchase_days ?? 0}회 · 마지막 {last}{v.phone ? ` · ${formatPhone(v.phone)}` : ""}</p>
          </div>
          <p className="text-sm font-medium text-gray-900 tabular-nums shrink-0">{won(Number(s?.total_amount ?? 0))}</p>
        </div>
      </button>

      {open && (
        <div className="px-4 md:px-5 pb-5 pt-1 bg-gray-50/40 border-t border-gray-100">
          {editing ? (
            <div className="py-3">
              <VendorForm companyId={companyId} vendor={v} onCancel={() => setEditing(false)} onSaved={async () => { setEditing(false); await onChanged(); }} />
            </div>
          ) : (
            <div className="py-3 flex flex-wrap items-center gap-x-5 gap-y-1.5 text-sm">
              <span className="text-gray-500">전화번호 {v.phone ? <a href={`tel:${v.phone}`} className="ml-1 text-gray-900 underline underline-offset-2 tabular-nums">{formatPhone(v.phone)}</a> : <span className="ml-1 text-gray-300">없음</span>}</span>
              <span className="text-gray-500">구매처 <span className={`ml-1 ${v.place ? "text-gray-900" : "text-gray-300"}`}>{v.place || "없음"}</span></span>
              <span className="ml-auto flex gap-3">
                <button type="button" onClick={() => setEditing(true)} className="text-xs text-gold-600 underline underline-offset-2">정보 수정</button>
                <button type="button" onClick={remove} className="text-xs text-gray-400 hover:text-red-500 underline underline-offset-2">삭제</button>
              </span>
            </div>
          )}

          {history === null ? (
            <p className="py-4 text-center text-xs text-gray-400">불러오는 중...</p>
          ) : months.length === 0 ? (
            <p className="py-4 text-center text-xs text-gray-400">이 거래처에서 산 내역이 없어요.</p>
          ) : (
            <div className="rounded-xl bg-white border border-gray-100 divide-y divide-gray-100">
              {months.map((g) => {
                const [y, m] = g.ym.split("-").map(Number);
                return (
                  <div key={g.ym} className="px-3.5 py-3">
                    <div className="flex items-center justify-between">
                      <p className="text-xs font-semibold text-gray-700">{y}년 {m}월</p>
                      <p className="text-xs text-gray-500 tabular-nums">{g.list.length}건 · <span className="font-semibold text-gray-800">{won(g.sum)}</span></p>
                    </div>
                    <ul className="mt-1.5 space-y-1">
                      {g.list.map((r) => {
                        const unit = unitPrice(r.amount, r.quantity);
                        return (
                          <li key={r.id} className="grid grid-cols-[52px_minmax(0,1fr)_auto] gap-2 text-sm">
                            <span className="text-xs text-gray-400 tabular-nums pt-0.5">{Number(r.spent_on.slice(5, 7))}.{Number(r.spent_on.slice(8))}</span>
                            <span className="truncate text-gray-800">
                              {r.item}
                              {r.quantity ? <span className="ml-1.5 text-xs text-gray-400">{r.quantity.toLocaleString("ko-KR")}개{unit !== null ? ` · 개당 ${won(unit)}` : ""}</span> : null}
                            </span>
                            <span className="tabular-nums text-gray-900">{won(r.amount)}</span>
                          </li>
                        );
                      })}
                    </ul>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}
    </li>
  );
}

function VendorForm({ companyId, vendor, onCancel, onSaved }: { companyId: string; vendor?: Vendor; onCancel: () => void; onSaved: () => Promise<void> }) {
  const supabase = createClient();
  const [name, setName] = useState(vendor?.name ?? "");
  const [phone, setPhone] = useState(vendor?.phone ? formatPhone(vendor.phone) : "");
  const [place, setPlace] = useState(vendor?.place ?? "");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  const save = async () => {
    if (busy) return;
    if (!name.trim()) { setErr("상호를 적어 주세요."); return; }
    setBusy(true);
    setErr(null);
    const payload = { name: name.trim().slice(0, 50), phone: parsePhone(phone) || null, place: place.trim().slice(0, 50) || null };
    const { error } = vendor
      ? await supabase.from("expense_vendors").update(payload).eq("id", vendor.id)
      : await supabase.from("expense_vendors").insert({ company_id: companyId, ...payload });
    setBusy(false);
    if (error) { setErr(error.code === "23505" ? "같은 이름의 거래처가 이미 있어요." : "저장하지 못했어요. 다시 시도해 주세요."); return; }
    await onSaved();
  };
  const onKey = (e: React.KeyboardEvent) => { if (e.key === "Enter" && !e.nativeEvent.isComposing) { e.preventDefault(); save(); } if (e.key === "Escape") onCancel(); };

  return (
    <div onKeyDown={onKey}>
      <div className="grid grid-cols-1 md:grid-cols-[minmax(0,1.2fr)_minmax(0,1fr)_160px_auto] gap-2">
        <input autoFocus value={name} onChange={(e) => { setName(e.target.value); setErr(null); }} placeholder="상호" className={inputCls} aria-label="상호" />
        <input value={place} onChange={(e) => setPlace(e.target.value)} placeholder="구매처 (예: 양재 꽃시장)" className={inputCls} aria-label="구매처" />
        <input value={phone} onChange={(e) => setPhone(formatPhone(e.target.value))} inputMode="tel" placeholder="전화번호" className={`${inputCls} tabular-nums`} aria-label="전화번호" />
        <div className="flex gap-1.5">
          <button type="button" onClick={save} disabled={busy} className="flex-1 md:flex-none h-9 px-4 rounded-lg bg-gold-500 text-white text-sm font-medium hover:bg-gold-600 disabled:opacity-60 whitespace-nowrap">{busy ? "저장 중" : "저장"}</button>
          <button type="button" onClick={onCancel} className="h-9 px-3 rounded-lg border border-gray-200 bg-white text-sm text-gray-500 hover:bg-gray-50 whitespace-nowrap">취소</button>
        </div>
      </div>
      {err && <p className="mt-1.5 text-xs text-red-500">{err}</p>}
    </div>
  );
}

function Chevron({ dir }: { dir: "left" | "right" | "up" | "down" }) {
  const rot = { left: "rotate-90", right: "-rotate-90", up: "rotate-180", down: "" }[dir];
  return (
    <svg className={`w-4 h-4 text-gray-400 ${rot}`} viewBox="0 0 20 20" fill="currentColor" aria-hidden>
      <path fillRule="evenodd" d="M5.23 7.21a.75.75 0 011.06.02L10 11.17l3.71-3.94a.75.75 0 111.08 1.04l-4.25 4.5a.75.75 0 01-1.08 0l-4.25-4.5a.75.75 0 01.02-1.06z" clipRule="evenodd" />
    </svg>
  );
}
