"use client";

import { useEffect, useRef, useState } from "react";
import SectionHead, { Phrases } from "./SectionHead";
import { G } from "./theme";

// 새 랜딩 — 주문 상담 다음, '질문'은 어떻게 되는지
// 매장 설정·저장한 답변으로 AI가 바로 답하고, 답하기 어려운 질문은 연락처를 받아 사장님께 전달한다 (실제 기능: 궁금한 게 있어요 + 문의 관리)
// 말풍선 문구는 매장 화면(StoreWelcomeClient)의 실제 안내 문구를 따른다. 예시 질문·시각은 예시.

type Line = { from: "me" | "shop"; text: string; note?: string };

const AUTO: Line[] = [
  { from: "me", text: "오늘 몇 시까지 하세요?" },
  { from: "shop", text: "오늘은 오후 8시까지 영업해요.", note: "AI 답변이에요" },
  { from: "me", text: "배송 가능한가요?" },
  { from: "shop", text: "네, 배송 가능해요.\n배송비는 지역에 따라 달라요.", note: "AI 답변이에요" },
];

// 오른쪽 — 사장님께 넘어온 문의를 관리 화면(문의 관리)에서 연 모습 (실제 InquiriesTab 모양)
const HANDOFF_Q = "다음 주에 스위트피 꽃다발 주문 가능할까요?";

export default function Inquiry() {
  const ref = useRef<HTMLElement>(null);
  const [step, setStep] = useState(0);

  // 화면에 들어오면 한 줄씩 (왼쪽·오른쪽 번갈아)
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      setStep(99);
      return;
    }
    let timers: ReturnType<typeof setTimeout>[] = [];
    const io = new IntersectionObserver(
      ([e]) => {
        if (!e.isIntersecting) return;
        io.disconnect();
        timers = Array.from({ length: 8 }, (_, i) => setTimeout(() => setStep(i + 1), 250 + i * 520));
      },
      { threshold: 0.35 },
    );
    io.observe(el);
    return () => {
      io.disconnect();
      timers.forEach(clearTimeout);
    };
  }, []);

  return (
    <section ref={ref} id="문의" className="scroll-mt-20 mx-auto max-w-6xl px-5 md:px-10 pt-28 md:pt-40">
      <SectionHead
        title={<><span className="whitespace-nowrap">주문 말고 궁금한 것도</span><br /> <span className="whitespace-nowrap">한 번만 답하면 돼요</span></>}
        desc={<Phrases text={"AI가 모르는 질문만|사장님께 넘어오고\n한 번 답하면 다음부터는|AI가 대신 답해요.\n근거가 없는 답변은|지어내지 않아요."} />}
      />

      <div className="mt-8 md:mt-10 grid md:grid-cols-2 gap-10 md:gap-6">
        <Lane
          bg={G.sand}
          title="반복되는 질문은 AI가 답변해요"
          desc={<Phrases text="영업시간, 배송, 주차처럼|매장 정보에 있는 내용이나|사장님이 한 번 답한 질문은|AI가 바로 답해요." />}
          lines={AUTO}
          shown={step}
          offset={0}
        />
        <Lane
          bg={G.sand}
          title="AI가 모르는 건 사장님께 넘어와요"
          desc={<Phrases text="한 번 답하면 저장돼서|같은 질문은 다음부터|AI가 대신 답해요.|꽃 입고 일정처럼|사장님만 답할 수 있는 질문은|사장님께 와요." />}
          lines={[]}
          shown={step}
          offset={4}
        >
          <HandoffPanel shown={step} />
        </Lane>
      </div>
    </section>
  );
}

// 채널톡식 — 그라데이션 카드 안에 대화, 설명은 카드 아래
function Lane({ bg, title, desc, lines, shown, offset, children }: { bg: string; title: string; desc: React.ReactNode; lines: Line[]; shown: number; offset: number; children?: React.ReactNode }) {
  return (
    <div>
      <div className="lp-grain relative flex min-h-[380px] md:min-h-[440px] flex-col justify-center gap-2.5 overflow-hidden rounded-[28px] md:rounded-[32px] p-6 md:p-10" style={{ background: bg }}>
        {children}
        {lines.map((l, i) => {
          if (shown < offset + i + 1) return null;
          const me = l.from === "me";
          return (
            <div key={i} className={`lp-in relative flex flex-col ${me ? "items-end" : "items-start"}`}>
              <div
                className={`whitespace-pre-line break-keep max-w-[90%] rounded-[20px] px-4 py-3 text-[15px] leading-[1.55] shadow-[0_8px_24px_-12px_rgba(0,0,0,.25)] ${
                  me ? "rounded-br-md bg-[#4d4540] text-white" : "rounded-bl-md bg-white text-[#141414]"
                }`}
              >
                {l.text}
              </div>
              {l.note && <span className="mt-1 ml-1 text-[12px] font-medium text-[#7a7068]">{l.note}</span>}
            </div>
          );
        })}
      </div>
      <p className="mt-6 text-[20px] md:text-[22px] font-bold tracking-[-0.025em] break-keep">{title}</p>
      <p className="mt-2 text-[15px] md:text-[16px] leading-[1.65] text-[#6b6b6b] break-keep">{desc}</p>
    </div>
  );
}

// 사장님 관리 화면의 문의 하나를 연 모습(간단히) — 휴대폰 알림이 먼저 오고, 아래 문의 칸(답변 작성하기)
function HandoffPanel({ shown }: { shown: number }) {
  const noti = shown >= 5;
  const card = shown >= 6;
  return (
    <div className="relative flex flex-col gap-3">
      <div
        className="flex items-start gap-3 rounded-[18px] border border-white/70 bg-white/80 px-3.5 py-3 text-[#141414] backdrop-blur-xl shadow-[0_18px_40px_-20px_rgba(60,40,30,.35)] transition-all duration-700"
        style={{ opacity: noti ? 1 : 0, transform: noti ? "none" : "translateY(-14px)", transitionTimingFunction: "cubic-bezier(.16,1,.3,1)" }}
      >
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src="/pwa/icon-192.png" alt="" className="mt-0.5 h-8 w-8 shrink-0 rounded-[9px]" />
        <div className="min-w-0 flex-1">
          <p className="flex items-center justify-between text-[11px] md:text-[12px] text-[#8c8c8c]">
            <span className="font-semibold text-[#3d3d3d]">사장님 휴대폰 알림</span>
            <span>방금</span>
          </p>
          <p className="mt-0.5 text-[13px] md:text-[14px] leading-[1.45] break-keep">새 문의가 왔어요 · 다음 주 스위트피 꽃다발 주문</p>
        </div>
      </div>

      <div
        className="rounded-[18px] bg-white p-4 md:p-5 shadow-[0_20px_44px_-22px_rgba(0,0,0,.35)] transition-all duration-700"
        style={{ opacity: card ? 1 : 0, transform: card ? "none" : "translateY(14px)", transitionTimingFunction: "cubic-bezier(.16,1,.3,1)" }}
      >
        <div className="flex items-start gap-2.5">
          <span className="shrink-0 flex h-6 w-6 items-center justify-center rounded-full bg-gray-100 text-[12px] font-semibold text-gray-500">Q</span>
          <div className="min-w-0 flex-1">
            <div className="flex items-start justify-between gap-2">
              <p className="pt-0.5 text-[14px] md:text-[15px] font-medium text-gray-900 break-keep">{HANDOFF_Q}</p>
              <span className="shrink-0 rounded px-1.5 py-0.5 text-[11px] bg-red-50 text-red-600">답변 대기</span>
            </div>
            <p className="mt-1 text-[11px] md:text-[12px] text-gray-400">12. 18. 10:42 · 김서연 · 010-****-6789</p>
            <div className="mt-3 flex items-center gap-3 border-t border-dashed border-gray-200 pt-3">
              <span className="rounded-xl bg-[#b8934a] px-5 py-2.5 md:px-6 md:py-3 text-[14px] md:text-[15px] font-semibold text-white">답변 작성하기</span>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
