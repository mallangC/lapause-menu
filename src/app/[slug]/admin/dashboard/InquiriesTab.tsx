"use client";

import { useEffect, useState } from "react";
import { createClient } from "@/lib/supabase/client";
import { formatPhone } from "@/lib/format";
import InfoTip from "@/components/InfoTip";

// 문의 관리 — 손님이 '궁금한 게 있어요'에서 물어본 것 전부
// · 답변 대기: AI가 못 답해 손님이 연락처를 남긴 문의 → 사장님이 답하면 손님에게 알림톡(답변 보기 링크)
// · AI가 답한 문의: 어떤 질문에 AI가 어떻게 답했는지 → 이상하면 '이 답변 수정하기' (다음 손님부터 고친 답으로)
// · 저장된 Q&A: AI가 답할 때 쓰는 사장님 답 (매장 설정에 있는 내용은 설정으로 답하므로 여기 없어도 된다)

interface Part { question: string; answer: string; source: "settings" | "qa" | "none" }
interface Inquiry {
  id: string;
  question: string | null;
  ai_parts: Part[];
  status: "ai_answered" | "needs_owner" | "forwarded" | "answered" | "dismissed" | "off_topic";
  customer_name: string | null;
  customer_phone: string | null;
  customer_email: string | null;
  owner_answer: string | null;
  forwarded_at: string | null;
  answered_at: string | null;
  pii_deleted_at: string | null;
  created_at: string;
}
interface Qa { id: string; question: string; answer: string; updated_at: string }

type Filter = "waiting" | "ai" | "dismissed" | "all" | "qa";

const fmtTime = (iso: string) =>
  new Date(iso).toLocaleString("ko-KR", { timeZone: "Asia/Seoul", month: "numeric", day: "numeric", hour: "2-digit", minute: "2-digit", hour12: false });

const SOURCE_LABEL: Record<Part["source"], string> = { settings: "매장 설정으로 답함", qa: "저장된 Q&A로 답함", none: "AI가 답하지 못함" };

// onChanged — 답변·답변 안 함·새로고침 뒤 대시보드에 알린다 (알림 종 숫자도 같이 맞추고, refreshKey로 이 목록도 다시 불러온다)
export default function InquiriesTab({ companyId, refreshKey = 0, onChanged }: { companyId: string; refreshKey?: number; onChanged?: () => void }) {
  const supabase = createClient();
  const [items, setItems] = useState<Inquiry[] | null>(null);
  const [qa, setQa] = useState<Qa[]>([]);
  const [filter, setFilter] = useState<Filter>("waiting");
  // 펼친 문의 — 한 번에 하나만 (여러 개가 열려 있으면 어느 문의에 답하는지 헷갈린다)
  const [openId, setOpenId] = useState<string | null>(null);
  const [aiThisMonth, setAiThisMonth] = useState(0);
  // 이번 달 문의에서 이어진 주문 (취소 제외) — AI 답을 보고 / 사장님께 문의한 뒤
  const [orders, setOrders] = useState({ ai: { n: 0, sum: 0 }, owner: { n: 0, sum: 0 } });

  const [refreshing, setRefreshing] = useState(false);
  const refresh = () => (onChanged ? onChanged() : load());
  const load = async () => {
    setRefreshing(true);
    const [{ data }, { data: qaRows }] = await Promise.all([
      supabase
        .from("store_inquiries")
        .select("id, question, ai_parts, status, customer_name, customer_phone, customer_email, owner_answer, forwarded_at, answered_at, pii_deleted_at, created_at")
        .eq("company_id", companyId)
        .order("created_at", { ascending: false })
        .limit(200),
      supabase.from("store_qa").select("id, question, answer, updated_at").eq("company_id", companyId).order("updated_at", { ascending: false }),
    ]);
    const list = (data as Inquiry[] | null) ?? [];
    setItems(list);
    setQa((qaRows as Qa[] | null) ?? []);
    // 이번 달(한국 날짜) AI가 대신 답한 문의
    const month = new Date(Date.now() + 9 * 3600 * 1000).toISOString().slice(0, 7);
    const monthStart = new Date(`${month}-01T00:00:00+09:00`).toISOString();
    const { data: ordRows } = await supabase
      .from("reservations")
      .select("inquiry_via, final_price")
      .eq("company_id", companyId)
      .not("inquiry_via", "is", null)
      .neq("status", "취소")
      .is("deleted_at", null)
      .gte("created_at", monthStart);
    const agg = { ai: { n: 0, sum: 0 }, owner: { n: 0, sum: 0 } };
    for (const r of (ordRows ?? []) as { inquiry_via: "ai" | "owner"; final_price: number | null }[]) {
      agg[r.inquiry_via].n += 1;
      agg[r.inquiry_via].sum += r.final_price ?? 0;
    }
    setOrders(agg);
    setRefreshing(false);
    setAiThisMonth(list.filter((i) => i.status === "ai_answered" && new Date(new Date(i.created_at).getTime() + 9 * 3600 * 1000).toISOString().slice(0, 7) === month).length);
  };
  // refreshKey — 새 문의가 오거나 바뀌면(실시간) 다시 불러온다
  useEffect(() => { load(); /* eslint-disable-next-line react-hooks/exhaustive-deps */ }, [companyId, refreshKey]);

  const waiting = (items ?? []).filter((i) => i.status === "forwarded");
  const aiAnswered = (items ?? []).filter((i) => i.status === "ai_answered" || i.status === "needs_owner");
  // 답변 안 함 — 사장님이 답하지 않기로 한 문의 (전화로 해결·장난 문의 등). 답변 대기에서 빠진다
  const dismissed = (items ?? []).filter((i) => i.status === "dismissed");
  const shown = filter === "waiting" ? waiting : filter === "ai" ? aiAnswered : filter === "dismissed" ? dismissed : (items ?? []).filter((i) => i.status !== "off_topic");

  return (
    <div className="space-y-4">
      {/* 헤더 — 다른 탭처럼 박스 밖 제목 + (i) 설명 */}
      <div className="flex items-center gap-1.5">
        <h2 className="text-xl font-medium text-gray-900">문의 관리</h2>
        <InfoTip label="문의 관리 설명">
          손님이 메뉴 첫 화면 &lsquo;궁금한 게 있어요&rsquo;에서 물어본 내용이에요. 매장 설정과 저장된 Q&amp;A로 답할 수 있는 건 AI가 바로 답하고, 나머지는 여기로 와요. 사장님이 답하고 저장한 Q&amp;A가 쌓일수록 AI가 답하는 문의가 늘어나요.
        </InfoTip>
        {/* 새로고침 — 예약 관리와 같은 모양 */}
        <button
          type="button"
          onClick={refresh}
          disabled={refreshing}
          className="ml-auto text-gray-400 hover:text-gray-600 transition-colors p-1.5 rounded-lg hover:bg-gray-100 disabled:opacity-40"
          title="새로고침"
          aria-label="새로고침"
        >
          <svg xmlns="http://www.w3.org/2000/svg" className={`w-4 h-4 ${refreshing ? "animate-spin" : ""}`} fill="none" viewBox="0 0 24 24" strokeWidth={2} stroke="currentColor">
            <path strokeLinecap="round" strokeLinejoin="round" d="M16.023 9.348h4.992v-.001M2.985 19.644v-4.992m0 0h4.992m-4.993 0 3.181 3.183a8.25 8.25 0 0 0 13.803-3.7M4.031 9.865a8.25 8.25 0 0 1 13.803-3.7l3.181 3.182m0-4.991v4.99" />
          </svg>
        </button>
      </div>

      {/* 필터 + 목록을 박스 하나에 */}
      <div className="bg-white -mx-4 md:mx-0 py-4 px-4 md:rounded-2xl md:px-5">
        <div className="flex gap-2 overflow-x-auto no-scrollbar">
          {([
            ["waiting", "답변 대기", waiting.length],
            ["ai", "AI가 답한 문의", aiAnswered.length],
            ["all", "전체", null],
            ["dismissed", "답변 안 함", dismissed.length],
            ["qa", "저장된 Q&A", qa.length],
          ] as [Filter, string, number | null][]).map(([k, label, n]) => (
            <button
              key={k}
              type="button"
              onClick={() => { setFilter(k); setOpenId(null); }}
              className={`shrink-0 px-3.5 py-1.5 rounded-full text-sm border transition-colors ${filter === k ? "bg-gold-500 border-gold-500 text-white" : "bg-white border-gray-200 text-gray-600 hover:border-gray-300"}`}
            >
              {label}
              {n !== null && (
                <span className={`ml-1 tabular-nums ${filter === k ? "text-white" : k === "waiting" && n > 0 ? "text-red-500 font-medium" : "text-gray-400"}`}>{n}</span>
              )}
            </button>
          ))}
        </div>
        {/* 이번 달 — AI가 대신 답한 문의 · 문의에서 이어진 주문 (같은 손님이 문의 후 7일 안에 주문) */}
        <div className="mt-2.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-gray-500">
          <span>이번 달 AI가 대신 답한 문의 <span className="font-semibold text-gold-600 tabular-nums">{aiThisMonth}건</span></span>
          <span className="inline-flex items-center gap-1">
            AI 답변 후 주문 <span className="font-semibold text-gold-600 tabular-nums">{orders.ai.n}건</span>
            {orders.ai.sum > 0 && <span className="tabular-nums">({orders.ai.sum.toLocaleString("ko-KR")}원)</span>}
          </span>
          <span className="inline-flex items-center gap-1">
            사장님 문의 후 주문 <span className="font-semibold text-gray-700 tabular-nums">{orders.owner.n}건</span>
            {orders.owner.sum > 0 && <span className="tabular-nums">({orders.owner.sum.toLocaleString("ko-KR")}원)</span>}
            <InfoTip label="문의 후 주문 설명" align="right">같은 손님이 문의한 뒤 7일 안에 한 주문이에요. 사장님께 넘긴 문의가 있었으면 &lsquo;사장님 문의 후&rsquo;, AI 답만 받았으면 &lsquo;AI 답변 후&rsquo;로 세요. 다른 기기로 주문하거나 기록을 지우면 잡히지 않아요.</InfoTip>
          </span>
        </div>

        <div className="mt-3 border-t border-gray-100">
          {items === null ? (
            <p className="text-sm text-gray-400 py-8 text-center">불러오는 중...</p>
          ) : filter === "qa" ? (
            <QaList qa={qa} onChange={setQa} />
          ) : shown.length === 0 ? (
            <p className="text-sm text-gray-400 py-8 text-center">{filter === "waiting" ? "답변을 기다리는 문의가 없어요." : filter === "dismissed" ? "답변 안 함으로 둔 문의가 없어요." : "아직 문의가 없어요."}</p>
          ) : (
            <ul className="divide-y divide-gray-100">
              {shown.map((i) => (
                <InquiryCard
                  key={i.id}
                  item={i}
                  open={openId === i.id}
                  onToggle={() => setOpenId((cur) => (cur === i.id ? null : i.id))}
                  onSaved={refresh}
                  onQaAdded={(q) => setQa((prev) => [q, ...prev])}
                />
              ))}
            </ul>
          )}
        </div>
      </div>
    </div>
  );
}

// 상태 배지 — AI가 손님에게 남긴 답이 있는지·연락처를 남겼는지에 따라 나눠 보여준다
function StatusBadges({ item: i }: { item: Inquiry }) {
  const answeredParts = i.ai_parts.filter((p) => p.answer).length;
  const badges: [string, string][] = [];
  if (i.status === "forwarded") badges.push(["답변 대기", "bg-red-50 text-red-600"]);
  else if (i.status === "answered") badges.push(["답변 완료", "bg-emerald-50 text-emerald-700"]);
  else if (i.status === "dismissed") badges.push(["답변 안 함", "bg-gray-100 text-gray-500"]);
  else if (i.status === "ai_answered") badges.push(["AI 답변", "bg-gold-500/10 text-gold-600"]);
  else if (i.status === "off_topic") badges.push(["관련 없는 질문", "bg-gray-100 text-gray-400"]);
  else {
    // needs_owner — AI가 다 못 답했고 손님이 연락처를 남기지 않음
    badges.push(answeredParts > 0 ? ["AI 일부 답변", "bg-gold-500/10 text-gold-600"] : ["AI 답변 못함", "bg-gray-100 text-gray-500"]);
    badges.push(["연락처 없음", "bg-gray-100 text-gray-400"]);
  }
  return (
    <div className="shrink-0 flex flex-wrap justify-end gap-1">
      {badges.map(([label, cls]) => (
        <span key={label} className={`px-2 py-0.5 rounded-full text-xs font-medium ${cls}`}>{label}</span>
      ))}
    </div>
  );
}

function InquiryCard({ item: i, open, onToggle, onSaved, onQaAdded }: { item: Inquiry; open: boolean; onToggle: () => void; onSaved: () => void; onQaAdded: (q: Qa) => void }) {
  const [answer, setAnswer] = useState(i.owner_answer ?? "");
  const [saveQa, setSaveQa] = useState(true);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);
  // AI 답변 수정하기 — 고친 답을 Q&A로 저장
  const [editing, setEditing] = useState(false);
  // 사장님 답변 칸 — 처음엔 닫아 두고 [답변 작성하기]·[답변 고치기]를 눌러야 연다
  const [writing, setWriting] = useState(false);
  const [fixText, setFixText] = useState(() => i.ai_parts.filter((p) => p.answer).map((p) => p.answer).join("\n"));

  const canAnswer = i.status === "forwarded" || i.status === "answered";

  const send = async () => {
    if (!answer.trim() || busy) return;
    setBusy(true);
    setMsg(null);
    const res = await fetch("/api/inquiry/answer", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ id: i.id, answer, saveQa }),
    });
    const data = await res.json().catch(() => ({}));
    setBusy(false);
    if (!res.ok) { setMsg(data.error ?? "보내지 못했어요."); return; }
    setMsg(`${data.notified ? "손님에게 답변 도착 알림을 보냈어요." : "답변을 저장했어요."}${data.qaSaved ? " Q&A에도 저장했어요." : ""}`);
    setWriting(false);
    onSaved();
  };

  // 답변 안 함 ↔ 다시 답변 대기로
  const dismiss = async (undo: boolean) => {
    if (busy) return;
    if (!undo && !window.confirm("이 문의를 '답변 안 함'으로 둘까요?\n손님에게는 아무 알림도 가지 않고, 답변 대기 목록에서 빠져요.")) return;
    setBusy(true);
    setMsg(null);
    const res = await fetch("/api/inquiry/dismiss", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ id: i.id, undo }),
    });
    const data = await res.json().catch(() => ({}));
    setBusy(false);
    if (!res.ok) { setMsg(data.error ?? "저장하지 못했어요."); return; }
    onSaved();
  };

  const saveFix = async () => {
    if (!fixText.trim() || busy) return;
    setBusy(true);
    setMsg(null);
    const res = await fetch("/api/inquiry/save-qa", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ id: i.id, answer: fixText }),
    });
    const data = await res.json().catch(() => ({}));
    setBusy(false);
    if (!res.ok) { setMsg(data.error ?? "저장하지 못했어요."); return; }
    setEditing(false);
    setMsg("고친 답변을 Q&A로 저장했어요. 다음 손님부터 이 답변으로 안내해요.");
    if (data.qa) onQaAdded(data.qa as Qa);
  };

  return (
    <li className={open ? "pb-5" : ""}>
      {/* Q — 손님 질문 (누르면 펼치기·접기) */}
      <button type="button" onClick={onToggle} aria-expanded={open} className="w-full text-left flex items-start gap-2.5 py-4">
        <span className="shrink-0 w-6 h-6 rounded-full bg-gray-100 text-gray-500 text-xs font-semibold flex items-center justify-center">Q</span>
        <div className="flex-1 min-w-0">
          <div className="flex items-start justify-between gap-3">
            <p className={`text-[15px] font-medium text-gray-900 break-keep pt-0.5 ${open ? "whitespace-pre-line" : "line-clamp-1"}`}>{i.question ?? <span className="font-normal text-gray-400">(30일이 지나 지워진 질문)</span>}</p>
            <div className="shrink-0 flex items-start gap-1.5">
              <StatusBadges item={i} />
              <svg className={`w-4 h-4 mt-1 text-gray-400 transition-transform ${open ? "rotate-180" : ""}`} viewBox="0 0 20 20" fill="currentColor" aria-hidden><path fillRule="evenodd" d="M5.23 7.21a.75.75 0 011.06.02L10 11.17l3.71-3.94a.75.75 0 111.08 1.04l-4.25 4.5a.75.75 0 01-1.08 0l-4.25-4.5a.75.75 0 01.02-1.06z" clipRule="evenodd" /></svg>
            </div>
          </div>
          <p className="mt-1 text-xs text-gray-400">
            {fmtTime(i.created_at)}
            {i.customer_phone && (
              <>
                {" · "}{i.customer_name}
                {/* 전화 걸기는 펼쳤을 때만 (접힌 줄을 누르면 펼쳐지게) */}
                {open ? <> · <a href={`tel:${i.customer_phone}`} onClick={(e) => e.stopPropagation()} className="underline underline-offset-2">{formatPhone(i.customer_phone)}</a></> : <> · {formatPhone(i.customer_phone)}</>}
                {i.customer_email && <> · {i.customer_email}</>}
              </>
            )}
            {i.pii_deleted_at && " · 30일이 지나 개인정보를 가렸어요"}
          </p>
        </div>
      </button>

      {open && (<>

      {/* A — AI가 어떻게 답했는지 */}
      {i.ai_parts.length > 0 && (
        <div className="mt-3 ml-[34px] space-y-2">
          {i.ai_parts.map((p, k) => (
            <div key={k} className={`border-l-2 pl-3 py-0.5 ${p.answer ? "border-gold-400" : "border-gray-200"}`}>
              {i.ai_parts.length > 1 && <p className="text-xs text-gray-500 mb-0.5">Q. {p.question}</p>}
              {p.answer ? (
                <>
                  <p className="text-sm text-gray-700 break-keep"><span className="font-semibold text-gold-600 mr-1">A.</span>{p.answer}</p>
                  <p className="mt-1 text-[11px] text-gray-400">{SOURCE_LABEL[p.source]}</p>
                </>
              ) : (
                <p className="text-sm text-red-400">AI가 답하지 못했어요</p>
              )}
            </div>
          ))}
        </div>
      )}

      {/* AI 답변 수정하기 */}
      {i.ai_parts.some((p) => p.answer) && !canAnswer && (
        editing ? (
          <div className="mt-3 ml-[34px] space-y-2">
            <textarea value={fixText} onChange={(e) => setFixText(e.target.value.slice(0, 1000))} rows={3} className="w-full rounded-xl border border-gray-200 px-3 py-2 text-sm focus:outline-none focus:border-gold-400" />
            <p className="text-xs text-gray-400 break-keep">고친 답은 핵심만 정리해 Q&amp;A로 저장돼요. 이미 답을 받은 손님에게는 다시 보내지 않아요. 영업시간·배송비처럼 매장 설정에 있는 내용은 설정을 바꿔 주세요.</p>
            <div className="flex gap-2">
              <button type="button" onClick={saveFix} disabled={busy} className="px-4 py-2 rounded-lg bg-gold-500 text-white text-sm font-medium disabled:opacity-50">{busy ? "저장 중..." : "고쳐서 저장"}</button>
              <button type="button" onClick={() => setEditing(false)} className="px-4 py-2 rounded-lg border border-gray-200 text-sm text-gray-600">취소</button>
            </div>
          </div>
        ) : (
          <button type="button" onClick={() => setEditing(true)} className="mt-2 ml-[34px] text-sm text-gold-600 underline underline-offset-2">이 답변 수정하기</button>
        )
      )}

      {/* 넘어온 문의 — 사장님 답변 (처음엔 닫혀 있고, 버튼을 눌러 연다) */}
      {canAnswer && (
        <div className="mt-4 ml-[34px] pt-3 border-t border-dashed border-gray-200 space-y-2">
          {i.pii_deleted_at ? (
            <>
              <p className="text-xs font-medium text-gray-500">사장님 답변</p>
              <p className="text-sm text-gray-700 whitespace-pre-line break-keep">{i.owner_answer ?? <span className="text-gray-400">답하지 않았어요.</span>}</p>
            </>
          ) : !writing ? (
            <>
              {i.owner_answer && (
                <>
                  <p className="text-xs font-medium text-gray-500">사장님 답변</p>
                  <p className="text-sm text-gray-700 whitespace-pre-line break-keep">{i.owner_answer}</p>
                </>
              )}
              <div className="flex items-center gap-4">
              <button
                type="button"
                onClick={() => { setAnswer(i.owner_answer ?? ""); setWriting(true); setMsg(null); }}
                className={i.status === "answered" ? "text-sm text-gold-600 underline underline-offset-2" : "px-4 py-2 rounded-lg bg-gold-500 text-white text-sm font-medium"}
              >
                {i.status === "answered" ? "답변 고치기" : "답변 작성하기"}
              </button>
              {i.status === "forwarded" && (
                <button type="button" onClick={() => dismiss(false)} disabled={busy} className="text-sm text-gray-400 underline underline-offset-2">
                  답변 안 함
                </button>
              )}
              </div>
            </>
          ) : (
            <>
              <p className="text-xs font-medium text-gray-500">사장님 답변</p>
              <textarea
                value={answer}
                onChange={(e) => setAnswer(e.target.value.slice(0, 1000))}
                rows={3}
                autoFocus
                placeholder="손님에게 보낼 답변"
                className="w-full rounded-xl border border-gray-200 px-3 py-2 text-sm focus:outline-none focus:border-gold-400"
              />
              <label className="flex items-start gap-2 text-sm text-gray-600 cursor-pointer">
                <input type="checkbox" checked={saveQa} onChange={(e) => setSaveQa(e.target.checked)} className="mt-0.5 w-4 h-4 accent-gold-500 shrink-0" />
                <span className="break-keep">이 답변을 Q&amp;A로 저장해서 다음 손님에게도 AI가 안내하게 하기 <span className="text-gray-400">(이 손님에게만 해당하는 답이면 해제)</span></span>
              </label>
              <div className="flex gap-2">
                <button type="button" onClick={send} disabled={busy || !answer.trim()} className="px-4 py-2 rounded-lg bg-gold-500 text-white text-sm font-medium disabled:opacity-50">
                  {busy ? "보내는 중..." : i.status === "answered" ? "고친 답변 저장" : "답변 보내기"}
                </button>
                <button type="button" onClick={() => setWriting(false)} disabled={busy} className="px-4 py-2 rounded-lg border border-gray-200 text-sm text-gray-600">취소</button>
              </div>
              {i.status === "answered" && <p className="text-xs text-gray-400">고친 답은 손님 답변 보기 링크에 바로 반영돼요. 알림은 다시 가지 않아요.</p>}
            </>
          )}
        </div>
      )}
      {/* 답변 안 함으로 둔 문의 — 되돌리기 */}
      {i.status === "dismissed" && (
        <div className="mt-4 ml-[34px] pt-3 border-t border-dashed border-gray-200 flex flex-wrap items-center gap-x-3 gap-y-1">
          <p className="text-sm text-gray-500">답변하지 않기로 한 문의예요.</p>
          {!i.pii_deleted_at && (
            <button type="button" onClick={() => dismiss(true)} disabled={busy} className="text-sm text-gold-600 underline underline-offset-2">
              다시 답변 대기로
            </button>
          )}
        </div>
      )}
      </>)}
      {msg && <p className={`mt-2 ml-[34px] text-sm text-gold-600 ${open ? "" : "pb-4"}`}>{msg}</p>}
    </li>
  );
}

function QaList({ qa, onChange }: { qa: Qa[]; onChange: (q: Qa[]) => void }) {
  const supabase = createClient();
  const [editId, setEditId] = useState<string | null>(null);
  const [draft, setDraft] = useState({ question: "", answer: "" });

  const save = async (id: string) => {
    const { error } = await supabase.from("store_qa").update({ question: draft.question.trim(), answer: draft.answer.trim(), updated_at: new Date().toISOString() }).eq("id", id);
    if (error) { alert("저장하지 못했어요."); return; }
    onChange(qa.map((q) => (q.id === id ? { ...q, ...draft } : q)));
    setEditId(null);
  };
  const remove = async (id: string) => {
    if (!window.confirm("이 Q&A를 지울까요? AI가 더 이상 이 답으로 안내하지 않아요.")) return;
    const { error } = await supabase.from("store_qa").delete().eq("id", id);
    if (error) { alert("지우지 못했어요."); return; }
    onChange(qa.filter((q) => q.id !== id));
  };

  if (qa.length === 0) {
    return <p className="text-sm text-gray-400 py-8 text-center break-keep">아직 저장된 Q&amp;A가 없어요. 문의에 답할 때 &lsquo;Q&amp;A로 저장&rsquo;을 체크하면 여기에 쌓여요.</p>;
  }
  return (
    <ul className="divide-y divide-gray-100">
      {qa.map((q) => (
        <li key={q.id} className="py-5">
          {editId === q.id ? (
            <div className="space-y-2">
              <input value={draft.question} onChange={(e) => setDraft((d) => ({ ...d, question: e.target.value.slice(0, 200) }))} className="w-full rounded-xl border border-gray-200 px-3 py-2 text-sm" />
              <textarea value={draft.answer} onChange={(e) => setDraft((d) => ({ ...d, answer: e.target.value.slice(0, 600) }))} rows={3} className="w-full rounded-xl border border-gray-200 px-3 py-2 text-sm" />
              <div className="flex gap-2">
                <button type="button" onClick={() => save(q.id)} className="px-4 py-2 rounded-lg bg-gold-500 text-white text-sm font-medium">저장</button>
                <button type="button" onClick={() => setEditId(null)} className="px-4 py-2 rounded-lg border border-gray-200 text-sm text-gray-600">취소</button>
              </div>
            </div>
          ) : (
            <>
              <div className="flex items-start gap-2.5">
                <span className="shrink-0 w-6 h-6 rounded-full bg-gray-100 text-gray-500 text-xs font-semibold flex items-center justify-center">Q</span>
                <p className="flex-1 min-w-0 text-[15px] font-medium text-gray-900 break-keep pt-0.5">{q.question}</p>
              </div>
              <div className="mt-2.5 ml-[34px] border-l-2 border-gold-400 pl-3 py-0.5">
                <p className="text-sm text-gray-700 whitespace-pre-line break-keep"><span className="font-semibold text-gold-600 mr-1">A.</span>{q.answer}</p>
              </div>
              <div className="mt-2 ml-[34px] flex gap-3 text-sm">
                <button type="button" onClick={() => { setEditId(q.id); setDraft({ question: q.question, answer: q.answer }); }} className="text-gold-600 underline underline-offset-2">수정</button>
                <button type="button" onClick={() => remove(q.id)} className="text-gray-400 underline underline-offset-2">삭제</button>
              </div>
            </>
          )}
        </li>
      ))}
    </ul>
  );
}
