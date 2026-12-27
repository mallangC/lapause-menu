"use client";

import { useEffect, useState } from "react";
import { IQ_VIEW_EVENT } from "../InquiriesCoach";
import { formatPhone } from "@/lib/format";
import InfoTip from "@/components/InfoTip";

// 문의 관리 미리보기 — 실제 InquiriesTab 복사본. 데이터는 목업, 서버(Supabase·/api/inquiry)를 부르지 않는다
// 답변 보내기·답변 안 함·AI 답변 수정·Q&A 수정·삭제는 화면 안에서만 바뀐다 (손님에게 알림은 가지 않음)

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
  pii_deleted_at: string | null;
  created_at: string;
}
interface Qa { id: string; question: string; answer: string; updated_at: string }

type Filter = "waiting" | "ai" | "dismissed" | "all" | "qa";

// 오늘 = 2026-11-10 (다른 미리보기 목업과 같은 날)
const MOCK_INQUIRIES: Inquiry[] = [
  {
    id: "iq1",
    question: "작약 지금 들어와 있나요? 이번 주 토요일에 작약 위주로 꽃다발 받고 싶어요.",
    ai_parts: [{ question: "작약 입고 여부", answer: "", source: "none" }],
    status: "forwarded",
    customer_name: "김서연",
    customer_phone: "01023456789",
    customer_email: null,
    owner_answer: null,
    pii_deleted_at: null,
    created_at: "2026-11-10T01:42:00Z",
  },
  {
    id: "iq2",
    question: "당일 오후 3시까지 10만 원대 꽃바구니 제작 가능할까요?",
    ai_parts: [
      { question: "당일 제작 가능 여부", answer: "", source: "none" },
      { question: "꽃바구니 가격대", answer: "꽃바구니는 50,000원부터 주문할 수 있어요.", source: "settings" },
    ],
    status: "forwarded",
    customer_name: "이준호",
    customer_phone: "01098765432",
    customer_email: null,
    owner_answer: null,
    pii_deleted_at: null,
    created_at: "2026-11-09T23:15:00Z",
  },
  {
    id: "iq3",
    question: "오늘 몇 시까지 하세요?",
    ai_parts: [{ question: "오늘 영업시간", answer: "오늘은 오전 10시부터 오후 8시까지 영업해요.", source: "settings" }],
    status: "ai_answered",
    customer_name: null,
    customer_phone: null,
    customer_email: null,
    owner_answer: null,
    pii_deleted_at: null,
    created_at: "2026-11-09T08:03:00Z",
  },
  {
    id: "iq3b",
    question: "예약한 날짜 바꿀 수 있나요? 픽업 시간도 조금 늦추고 싶어요.",
    ai_parts: [
      { question: "날짜 변경", answer: "날짜는 받으시는 날 5일 전까지 바꿔 드려요.", source: "qa" },
      { question: "픽업 시간 늦추기", answer: "시간을 늦추는 건 괜찮아요. 앞당기기는 꽃 준비 때문에 어려워요.", source: "qa" },
    ],
    status: "ai_answered",
    customer_name: null,
    customer_phone: null,
    customer_email: null,
    owner_answer: null,
    pii_deleted_at: null,
    created_at: "2026-11-08T12:40:00Z",
  },
  {
    id: "iq4",
    question: "주차 가능한가요?",
    ai_parts: [{ question: "주차 가능 여부", answer: "가게 앞에 주차할 수 있어요.", source: "qa" }],
    status: "ai_answered",
    customer_name: null,
    customer_phone: null,
    customer_email: null,
    owner_answer: null,
    pii_deleted_at: null,
    created_at: "2026-11-08T05:20:00Z",
  },
  {
    id: "iq5",
    question: "꽃다발에 편지 카드 같이 넣어 주실 수 있나요?",
    ai_parts: [{ question: "메시지 카드", answer: "네, 주문할 때 메시지 카드를 추가하면 적어 주신 문구로 넣어 드려요.", source: "settings" }],
    status: "ai_answered",
    customer_name: null,
    customer_phone: null,
    customer_email: null,
    owner_answer: null,
    pii_deleted_at: null,
    created_at: "2026-11-07T11:47:00Z",
  },
  {
    id: "iq6",
    question: "프러포즈용 꽃다발에 반지 케이스 넣을 자리 만들어 주실 수 있나요?",
    ai_parts: [{ question: "반지 케이스 넣기", answer: "", source: "none" }],
    status: "answered",
    customer_name: "박민재",
    customer_phone: "01055554444",
    customer_email: null,
    owner_answer: "네, 가능해요! 주문하실 때 요청 사항에 '반지 케이스'라고 적어 주시면 가운데에 자리를 만들어 드릴게요.",
    pii_deleted_at: null,
    created_at: "2026-11-06T09:30:00Z",
  },
  {
    id: "iq7",
    question: "포장지 색 고를 수 있어요?",
    ai_parts: [{ question: "포장지 색", answer: "", source: "none" }],
    status: "needs_owner",
    customer_name: null,
    customer_phone: null,
    customer_email: null,
    owner_answer: null,
    pii_deleted_at: null,
    created_at: "2026-11-05T04:12:00Z",
  },
  {
    id: "iq8",
    question: "전화로 이미 예약했어요. 확인 부탁드려요.",
    ai_parts: [{ question: "전화 예약 확인", answer: "", source: "none" }],
    status: "dismissed",
    customer_name: "최유나",
    customer_phone: "01011112222",
    customer_email: null,
    owner_answer: null,
    pii_deleted_at: null,
    created_at: "2026-11-04T02:05:00Z",
  },
];

const MOCK_QA: Qa[] = [
  { id: "qa3", question: "받는 날짜나 시간을 바꿀 수 있나요?", answer: "날짜는 5일 전까지 바꿔 드려요. 시간은 꽃 준비 때문에 앞당기기는 어렵지만 늦추는 건 괜찮아요.", updated_at: "2026-10-22T00:00:00Z" },
  { id: "qa1", question: "주차 가능한가요?", answer: "가게 앞에 주차 가능합니다.", updated_at: "2026-10-20T00:00:00Z" },
  { id: "qa2", question: "꽃다발 얼마나 가나요?", answer: "물올림을 잘 해 주시면 생화 꽃다발은 5~7일 정도 즐기실 수 있어요. 줄기 끝을 사선으로 잘라 매일 물을 갈아 주세요.", updated_at: "2026-10-12T00:00:00Z" },
];

// 이번 달 숫자 — 잘 되는 매장을 가정한 예시
const MOCK_MONTH = { aiAnswered: 42, orders: { ai: { n: 9, sum: 684000 }, owner: { n: 4, sum: 352000 } } };

const fmtTime = (iso: string) =>
  new Date(iso).toLocaleString("ko-KR", { timeZone: "Asia/Seoul", month: "numeric", day: "numeric", hour: "2-digit", minute: "2-digit", hour12: false });

const SOURCE_LABEL: Record<Part["source"], string> = { settings: "매장 설정으로 답함", qa: "저장된 Q&A로 답함", none: "AI가 답하지 못함" };

export default function PreviewInquiriesTab() {
  const [items, setItems] = useState<Inquiry[]>(MOCK_INQUIRIES);
  const [qa, setQa] = useState<Qa[]>(MOCK_QA);
  const [filter, setFilter] = useState<Filter>("waiting");
  const [openId, setOpenId] = useState<string | null>(null);

  // 코치마크가 보는 목록·펼친 문의를 바꾼다
  useEffect(() => {
    const on = (e: Event) => {
      const d = (e as CustomEvent<{ filter: Filter; open: string | null }>).detail;
      setFilter(d.filter);
      setOpenId(d.open);
    };
    window.addEventListener(IQ_VIEW_EVENT, on);
    return () => window.removeEventListener(IQ_VIEW_EVENT, on);
  }, []);

  const update = (id: string, patch: Partial<Inquiry>) => setItems((prev) => prev.map((i) => (i.id === id ? { ...i, ...patch } : i)));

  const waiting = items.filter((i) => i.status === "forwarded");
  const aiAnswered = items.filter((i) => i.status === "ai_answered" || i.status === "needs_owner");
  const dismissed = items.filter((i) => i.status === "dismissed");
  const shown = filter === "waiting" ? waiting : filter === "ai" ? aiAnswered : filter === "dismissed" ? dismissed : items.filter((i) => i.status !== "off_topic");

  return (
    <div className="space-y-4">
      <div data-coach="iq-head" className="flex items-center gap-1.5">
        <h2 className="text-xl font-medium text-gray-900">문의 관리</h2>
        <InfoTip label="문의 관리 설명">
          손님이 메뉴 첫 화면 &lsquo;궁금한 게 있어요&rsquo;에서 물어본 내용이에요. 매장 설정과 저장된 Q&amp;A로 답할 수 있는 건 AI가 바로 답하고, 나머지는 여기로 와요. 사장님이 답하고 저장한 Q&amp;A가 쌓일수록 AI가 답하는 문의가 늘어나요.
        </InfoTip>
      </div>

      <div className="bg-white -mx-4 md:mx-0 py-4 px-4 md:rounded-2xl md:px-5">
        <div data-coach="iq-filters" className="flex gap-2 overflow-x-auto no-scrollbar">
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
        <div data-coach="iq-month" className="mt-2.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-gray-500">
          <span>이번 달 AI가 대신 답한 문의 <span className="font-semibold text-gold-600 tabular-nums">{MOCK_MONTH.aiAnswered}건</span></span>
          <span className="inline-flex items-center gap-1">
            AI 답변 후 주문 <span className="font-semibold text-gold-600 tabular-nums">{MOCK_MONTH.orders.ai.n}건</span>
            <span className="tabular-nums">({MOCK_MONTH.orders.ai.sum.toLocaleString("ko-KR")}원)</span>
          </span>
          <span className="inline-flex items-center gap-1">
            사장님 문의 후 주문 <span className="font-semibold text-gray-700 tabular-nums">{MOCK_MONTH.orders.owner.n}건</span>
            <span className="tabular-nums">({MOCK_MONTH.orders.owner.sum.toLocaleString("ko-KR")}원)</span>
            <InfoTip label="문의 후 주문 설명" align="right">같은 손님이 문의한 뒤 7일 안에 한 주문이에요. 사장님께 넘긴 문의가 있었으면 &lsquo;사장님 문의 후&rsquo;, AI 답만 받았으면 &lsquo;AI 답변 후&rsquo;로 세요. 다른 기기로 주문하거나 기록을 지우면 잡히지 않아요.</InfoTip>
          </span>
        </div>

        <div data-coach="iq-list" className="mt-3 border-t border-gray-100">
          {filter === "qa" ? (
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
                  onUpdate={(patch) => update(i.id, patch)}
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

function StatusBadges({ item: i }: { item: Inquiry }) {
  const answeredParts = i.ai_parts.filter((p) => p.answer).length;
  const badges: [string, string][] = [];
  if (i.status === "forwarded") badges.push(["답변 대기", "bg-red-50 text-red-600"]);
  else if (i.status === "answered") badges.push(["답변 완료", "bg-emerald-50 text-emerald-700"]);
  else if (i.status === "dismissed") badges.push(["답변 안 함", "bg-gray-100 text-gray-500"]);
  else if (i.status === "ai_answered") badges.push(["AI 답변", "bg-gold-500/10 text-gold-600"]);
  else if (i.status === "off_topic") badges.push(["관련 없는 질문", "bg-gray-100 text-gray-400"]);
  else {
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

function InquiryCard({ item: i, open, onToggle, onUpdate, onQaAdded }: { item: Inquiry; open: boolean; onToggle: () => void; onUpdate: (patch: Partial<Inquiry>) => void; onQaAdded: (q: Qa) => void }) {
  const [answer, setAnswer] = useState(i.owner_answer ?? "");
  const [saveQa, setSaveQa] = useState(true);
  const [msg, setMsg] = useState<string | null>(null);
  const [editing, setEditing] = useState(false);
  const [writing, setWriting] = useState(false);
  const [fixText, setFixText] = useState(() => i.ai_parts.filter((p) => p.answer).map((p) => p.answer).join("\n"));

  const canAnswer = i.status === "forwarded" || i.status === "answered";
  const newQa = (question: string, ans: string): Qa => ({ id: `qa-${Date.now()}`, question, answer: ans, updated_at: new Date().toISOString() });

  const send = () => {
    if (!answer.trim()) return;
    const wasAnswered = i.status === "answered";
    onUpdate({ status: "answered", owner_answer: answer.trim() });
    if (saveQa && !wasAnswered && i.question) onQaAdded(newQa(i.question, answer.trim()));
    setMsg(`${wasAnswered ? "답변을 고쳤어요." : "실제 화면에서는 손님에게 답변 도착 알림톡이 가요."}${saveQa && !wasAnswered ? " Q&A에도 저장했어요." : ""}`);
    setWriting(false);
  };

  const dismiss = (undo: boolean) => {
    if (!undo && !window.confirm("이 문의를 '답변 안 함'으로 둘까요?\n손님에게는 아무 알림도 가지 않고, 답변 대기 목록에서 빠져요.")) return;
    setMsg(null);
    onUpdate({ status: undo ? "forwarded" : "dismissed" });
  };

  const saveFix = () => {
    if (!fixText.trim() || !i.question) return;
    setEditing(false);
    setMsg("고친 답변을 Q&A로 저장했어요. 다음 손님부터 이 답변으로 안내해요.");
    onQaAdded(newQa(i.question, fixText.trim()));
  };

  return (
    <li data-coach={`iq-card-${i.id}`} className={open ? "pb-5" : ""}>
      <button type="button" onClick={onToggle} aria-expanded={open} className="w-full text-left flex items-start gap-2.5 py-4">
        <span className="shrink-0 w-6 h-6 rounded-full bg-gray-100 text-gray-500 text-xs font-semibold flex items-center justify-center">Q</span>
        <div className="flex-1 min-w-0">
          <div className="flex items-start justify-between gap-3">
            <p className={`text-[15px] font-medium text-gray-900 break-keep pt-0.5 ${open ? "whitespace-pre-line" : "line-clamp-1"}`}>{i.question}</p>
            <div className="shrink-0 flex items-start gap-1.5">
              <StatusBadges item={i} />
              <svg className={`w-4 h-4 mt-1 text-gray-400 transition-transform ${open ? "rotate-180" : ""}`} viewBox="0 0 20 20" fill="currentColor" aria-hidden><path fillRule="evenodd" d="M5.23 7.21a.75.75 0 011.06.02L10 11.17l3.71-3.94a.75.75 0 111.08 1.04l-4.25 4.5a.75.75 0 01-1.08 0l-4.25-4.5a.75.75 0 01.02-1.06z" clipRule="evenodd" /></svg>
            </div>
          </div>
          <p className="mt-1 text-xs text-gray-400">
            {fmtTime(i.created_at)}
            {i.customer_phone && <>{" · "}{i.customer_name} · {formatPhone(i.customer_phone)}</>}
          </p>
        </div>
      </button>

      {open && (<>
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

      {i.ai_parts.some((p) => p.answer) && !canAnswer && (
        editing ? (
          <div className="mt-3 ml-[34px] space-y-2">
            <textarea value={fixText} onChange={(e) => setFixText(e.target.value.slice(0, 1000))} rows={3} className="w-full rounded-xl border border-gray-200 px-3 py-2 text-sm focus:outline-none focus:border-gold-400" />
            <p className="text-xs text-gray-400 break-keep">고친 답은 핵심만 정리해 Q&amp;A로 저장돼요. 이미 답을 받은 손님에게는 다시 보내지 않아요. 영업시간·배송비처럼 매장 설정에 있는 내용은 설정을 바꿔 주세요.</p>
            <div className="flex gap-2">
              <button type="button" onClick={saveFix} className="px-4 py-2 rounded-lg bg-gold-500 text-white text-sm font-medium">고쳐서 저장</button>
              <button type="button" onClick={() => setEditing(false)} className="px-4 py-2 rounded-lg border border-gray-200 text-sm text-gray-600">취소</button>
            </div>
          </div>
        ) : (
          <button type="button" data-coach="iq-fix" onClick={() => setEditing(true)} className="mt-2 ml-[34px] text-sm text-gold-600 underline underline-offset-2">이 답변 수정하기</button>
        )
      )}

      {canAnswer && (
        <div className="mt-4 ml-[34px] pt-3 border-t border-dashed border-gray-200 space-y-2">
          {!writing ? (
            <>
              {i.owner_answer && (
                <>
                  <p className="text-xs font-medium text-gray-500">사장님 답변</p>
                  <p className="text-sm text-gray-700 whitespace-pre-line break-keep">{i.owner_answer}</p>
                </>
              )}
              <div data-coach="iq-answer" className="flex items-center gap-4">
                <button
                  type="button"
                  onClick={() => { setAnswer(i.owner_answer ?? ""); setWriting(true); setMsg(null); }}
                  className={i.status === "answered" ? "text-sm text-gold-600 underline underline-offset-2" : "px-4 py-2 rounded-lg bg-gold-500 text-white text-sm font-medium"}
                >
                  {i.status === "answered" ? "답변 고치기" : "답변 작성하기"}
                </button>
                {i.status === "forwarded" && (
                  <button type="button" onClick={() => dismiss(false)} className="text-sm text-gray-400 underline underline-offset-2">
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
                <button type="button" onClick={send} disabled={!answer.trim()} className="px-4 py-2 rounded-lg bg-gold-500 text-white text-sm font-medium disabled:opacity-50">
                  {i.status === "answered" ? "고친 답변 저장" : "답변 보내기"}
                </button>
                <button type="button" onClick={() => setWriting(false)} className="px-4 py-2 rounded-lg border border-gray-200 text-sm text-gray-600">취소</button>
              </div>
              {i.status === "answered" && <p className="text-xs text-gray-400">고친 답은 손님 답변 보기 링크에 바로 반영돼요. 알림은 다시 가지 않아요.</p>}
            </>
          )}
        </div>
      )}
      {i.status === "dismissed" && (
        <div className="mt-4 ml-[34px] pt-3 border-t border-dashed border-gray-200 flex flex-wrap items-center gap-x-3 gap-y-1">
          <p className="text-sm text-gray-500">답변하지 않기로 한 문의예요.</p>
          <button type="button" onClick={() => dismiss(true)} className="text-sm text-gold-600 underline underline-offset-2">
            다시 답변 대기로
          </button>
        </div>
      )}
      </>)}
      {msg && <p className={`mt-2 ml-[34px] text-sm text-gold-600 ${open ? "" : "pb-4"}`}>{msg}</p>}
    </li>
  );
}

function QaList({ qa, onChange }: { qa: Qa[]; onChange: (q: Qa[]) => void }) {
  const [editId, setEditId] = useState<string | null>(null);
  const [draft, setDraft] = useState({ question: "", answer: "" });

  const save = (id: string) => {
    onChange(qa.map((q) => (q.id === id ? { ...q, question: draft.question.trim(), answer: draft.answer.trim() } : q)));
    setEditId(null);
  };
  const remove = (id: string) => {
    if (!window.confirm("이 Q&A를 지울까요? AI가 더 이상 이 답으로 안내하지 않아요.")) return;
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
