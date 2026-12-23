"use client";

import { useEffect, useRef, useState } from "react";

// 소개 첫 화면(/)의 첫 무대 — 스크롤할 때마다 가게와 손님이 한 마디씩 주고받는 맞춤 상담(추천해 주세요 흐름)
// 휴대폰 틀 없이 대화만 보여 준다. 한 차례 = 가게가 묻기 → 손끝이 선택지를 누르기 → 손님 답.
// 오른쪽 상담 메모가 답마다 채워지고, 마지막엔 주문서 결제(결제 중 → 결제 완료) + 사장님 알림으로 끝난다.
// 사진은 미리보기 예시 꽃 사진(public/preview/thumb), 가게 이름·날짜는 예시.

type Card = { img: string; label: string; sub?: string };
type Turn = {
  ask: string;
  choices?: { list: string[]; pick: number; stacked?: boolean };
  cards?: { kind: "volume" | "mood" | "product"; list: Card[]; pick?: number };
  answer: { text: string; img?: string };
  memo: [string, string];
};

const T = (n: number) => `/preview/thumb/${n}.jpg`;
const SHOP = "○○꽃집";

const TURNS: Turn[] = [
  {
    ask: `안녕하세요, ${SHOP}이에요.\n예약·주문은 어떤 방식으로 하시겠어요?`,
    choices: { list: ["사장님 스타일로 예쁘게 부탁드려요", "잘 모르겠어요, 추천해 주세요", "찾아본 사진이랑 비슷하게 하고 싶어요"], pick: 1, stacked: true },
    answer: { text: "잘 모르겠어요, 추천해 주세요" },
    memo: ["상담", "추천 받기"],
  },
  {
    ask: "네, 좋아요! 몇 가지만 여쭤보고\n딱 맞는 꽃으로 추천해 드릴게요.\n어떤 형태로 찾으세요?",
    choices: { list: ["꽃다발", "꽃바구니", "센터피스"], pick: 0 },
    answer: { text: "꽃다발이요" },
    memo: ["형태", "꽃다발"],
  },
  {
    ask: "금액 정하실 때 참고하시라고\n볼륨감 사진 보여 드릴게요.",
    cards: {
      kind: "volume",
      list: [
        { img: T(16), label: "미니", sub: "30,000원" },
        { img: T(12), label: "중형", sub: "60,000원" },
        { img: T(6), label: "대형", sub: "100,000원" },
      ],
    },
    choices: { list: ["5만 원", "7만 원", "10만 원"], pick: 1 },
    answer: { text: "7만 원 정도 생각하고 있어요" },
    memo: ["예산", "70,000원"],
  },
  {
    ask: "어떤 분위기가 마음에 드세요?\n사진을 보고 골라 주세요.",
    cards: {
      kind: "mood",
      list: [
        { img: T(17), label: "러프하고 내추럴한" },
        { img: T(10), label: "밝고 화사한" },
        { img: T(9), label: "진하고 강렬한" },
      ],
      pick: 1,
    },
    answer: { text: "밝고 화사한 느낌이요" },
    memo: ["분위기", "밝고 화사한"],
  },
  {
    ask: "이런 꽃은 어떠세요?\n마음에 드는 걸 골라 주세요.",
    cards: {
      kind: "product",
      list: [
        { img: T(4), label: "파스텔 믹스 꽃다발", sub: "70,000원" },
        { img: T(15), label: "로즈 핑크 꽃다발", sub: "75,000원" },
        { img: T(2), label: "핑크 튤립 꽃다발", sub: "80,000원" },
      ],
      pick: 0,
    },
    answer: { text: "‘파스텔 믹스 꽃다발’ 이걸로 할게요", img: T(4) },
    memo: ["상품", "파스텔 믹스 꽃다발"],
  },
  {
    ask: "언제 찾으러 오시나요?",
    choices: { list: ["12월 24일 (목) 오전 11시", "12월 24일 (목) 오후 2시", "12월 24일 (목) 오후 5시"], pick: 1, stacked: true },
    answer: { text: "24일 오후 2시에 갈게요" },
    memo: ["필요한 날", "12월 24일 오후 2시"],
  },
];

const PER_TURN = 3; // 묻기 · 누르기 · 답
const END_BEATS = 3; // 주문서 · 결제 누르기 · 사장님 알림
const TOTAL = TURNS.length * PER_TURN + END_BEATS;

export default function ScrollChat() {
  const sectionRef = useRef<HTMLElement>(null);
  const viewRef = useRef<HTMLDivElement>(null);
  const listRef = useRef<HTMLDivElement>(null);
  const [beat, setBeat] = useState(0);
  const [shift, setShift] = useState(0);

  // 스크롤 진행도 → 몇 번째 말까지 보일지
  useEffect(() => {
    let raf = 0;
    const update = () => {
      raf = 0;
      const el = sectionRef.current;
      if (!el) return;
      const rect = el.getBoundingClientRect();
      const total = el.offsetHeight - window.innerHeight;
      const p = total > 0 ? Math.max(0, Math.min(1, -rect.top / total)) : 0;
      setBeat(Math.min(TOTAL - 1, Math.floor(p * TOTAL)));
    };
    const onScroll = () => {
      if (!raf) raf = requestAnimationFrame(update);
    };
    update();
    window.addEventListener("scroll", onScroll, { passive: true });
    window.addEventListener("resize", onScroll);
    return () => {
      window.removeEventListener("scroll", onScroll);
      window.removeEventListener("resize", onScroll);
      if (raf) cancelAnimationFrame(raf);
    };
  }, []);

  // 대화가 창보다 길어지면 위로 밀어 올린다 (최근 말이 늘 보이게)
  useEffect(() => {
    const view = viewRef.current;
    const list = listRef.current;
    if (!view || !list) return;
    const measure = () => setShift(Math.min(0, view.clientHeight - list.scrollHeight - 8));
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(list);
    ro.observe(view);
    return () => ro.disconnect();
  }, []);

  const END = TURNS.length * PER_TURN;
  const showPay = beat >= END;
  const payPressed = beat >= END + 1;
  // 결제 버튼을 누르면 잠깐 '결제 중…' 뒤에 저절로 결제 완료
  const [paid, setPaid] = useState(false);
  useEffect(() => {
    if (!payPressed) {
      setPaid(false);
      return;
    }
    const id = setTimeout(() => setPaid(true), 1400);
    return () => clearTimeout(id);
  }, [payPressed]);
  const done = paid;
  const notified = paid && beat >= END + 2;
  const memoFilled = TURNS.map((_, t) => beat >= t * PER_TURN + 2);

  return (
    <section
      ref={sectionRef}
      aria-label="맞춤 상담 예시"
      className="relative"
      style={{ height: `calc(100svh + ${TOTAL * 34}svh)` }}
    >
      <div className="sticky top-0 h-[100svh] overflow-hidden">
        <div className="mx-auto max-w-6xl h-full px-3 md:px-10 pt-[72px] md:pt-[92px] pb-[84px] md:pb-6 flex flex-col justify-center">
        {/* 화면을 꽉 채우지 않게 높이 상한 — 남는 위아래는 비우고 가운데 */}
        <div className="relative h-full max-h-[540px] md:max-h-[600px] w-full rounded-[28px] md:rounded-[40px] bg-[#f4f1ec] px-4 pt-5 pb-3 md:px-12 md:py-8 grid md:grid-cols-[minmax(0,1fr)_340px] gap-10 lg:gap-16">
          {/* 대화 */}
          <div className="flex flex-col min-h-0">
            <StatusLine done={done} />
            <MobileMemo filled={memoFilled} done={done} />
            <div
              ref={viewRef}
              className="relative flex-1 min-h-0 overflow-hidden mt-3 md:mt-5"
              style={{
                maskImage: "linear-gradient(to bottom, transparent 0, #000 56px)",
                WebkitMaskImage: "linear-gradient(to bottom, transparent 0, #000 56px)",
              }}
            >
              <div
                ref={listRef}
                className="pt-14 flex flex-col gap-3 md:gap-3.5 lp-ease"
                style={{ transform: `translateY(${shift}px)`, transition: "transform 600ms cubic-bezier(.16,1,.3,1)" }}
              >
                {TURNS.map((turn, t) => {
                  const base = t * PER_TURN;
                  if (beat < base) return null;
                  const pressed = beat >= base + 1;
                  const answered = beat >= base + 2;
                  return (
                    <TurnView key={t} turn={turn} first={t === 0} pressed={pressed} answered={answered} />
                  );
                })}
                {showPay && <PayCard pressed={payPressed} paid={paid} />}
                {paid && (
                  <ShopBubble>
                    결제가 완료됐어요.{"\n"}24일 오후 2시에 예쁘게 준비해 둘게요.
                  </ShopBubble>
                )}
              </div>
            </div>
            <ScrollHint hidden={beat > 0} />
          </div>

          {/* 상담 메모 (데스크톱) */}
          <div className="hidden md:flex flex-col justify-center">
            <Memo filled={memoFilled} done={done} />
          </div>

          {/* 마지막 — 상담 박스 전체를 흐리게 덮고, 사장님 휴대폰 알림을 가운데 크게 */}
          <Notice show={notified} />
        </div>
        </div>
      </div>
    </section>
  );
}

// 사장님이 상담을 못 받는 여러 순간 — 2초마다 바뀌어 '언제든 대신 상담'을 보여 준다
const AWAY = ["꽃 작업 중이에요", "퇴근하셨어요", "휴무일이에요", "출근 전이에요", "잠시 자리를 비웠어요"];

function StatusLine({ done }: { done: boolean }) {
  const [i, setI] = useState(0);
  useEffect(() => {
    if (done || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const id = setInterval(() => setI((n) => (n + 1) % AWAY.length), 2000);
    return () => clearInterval(id);
  }, [done]);
  return (
    <div className="flex items-center gap-2.5 text-[13px] md:text-[14px] text-[#5c5c5c] break-keep">
      <span className="relative flex h-2 w-2 shrink-0">
        {!done && <span className="absolute inset-0 rounded-full bg-[#141414] opacity-60 lp-ping" />}
        <span className={`relative h-2 w-2 rounded-full ${done ? "bg-[#4d8a5b]" : "bg-[#141414]"}`} />
      </span>
      {done ? (
        <span key="d" className="lp-in">결제까지 끝난 주문 1건이 사장님을 기다리고 있어요.</span>
      ) : (
        <span key="w">
          사장님은 지금{" "}
          <span key={i} className="inline-block font-semibold text-[#141414] lp-in">{AWAY[i]}</span>. 그동안 손님 상담이 이어지고 있어요.
        </span>
      )}
    </div>
  );
}

function ScrollHint({ hidden }: { hidden: boolean }) {
  return (
    <div
      className="pointer-events-none flex items-center gap-2 text-[13px] text-[#8c8c8c] transition-opacity duration-500 pt-3"
      style={{ opacity: hidden ? 0 : 1 }}
      aria-hidden
    >
      <svg className="w-4 h-4 lp-nudge" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.8}>
        <path strokeLinecap="round" strokeLinejoin="round" d="M12 4.5v15m0 0 6-6m-6 6-6-6" />
      </svg>
      스크롤하면 상담이 이어져요
    </div>
  );
}

function ShopBubble({ children, name }: { children: React.ReactNode; name?: boolean }) {
  return (
    <div className="lp-in self-start max-w-[86%] md:max-w-[440px]">
      {name && <p className="text-[12px] font-medium text-[#8c8c8c] mb-1.5 ml-1">{SHOP}</p>}
      <div className="whitespace-pre-line break-keep rounded-[20px] rounded-bl-md bg-[#ffffff] px-4 py-3 md:px-5 md:py-3.5 text-[15px] md:text-[16px] leading-[1.55] text-[#141414] ">
        {children}
      </div>
    </div>
  );
}

function TurnView({ turn, first, pressed, answered }: { turn: Turn; first: boolean; pressed: boolean; answered: boolean }) {
  const cardsPick = turn.cards?.pick;
  // 카드로 고르는 차례(분위기·상품)는 카드를 누르고, 그 밖엔 선택지를 누른다
  const pressOnCards = cardsPick !== undefined;
  return (
    <>
      <ShopBubble name={first}>{turn.ask}</ShopBubble>

      {turn.cards && (
        <div className="lp-in self-start flex gap-2 md:gap-2.5 pl-1.5 py-1">
          {turn.cards.list.map((c, i) => {
            const on = pressOnCards && pressed && i === cardsPick;
            return (
              <div key={c.label} className="relative w-[86px] md:w-[112px]">
                <div
                  className={`relative overflow-hidden rounded-[14px] aspect-[3/4] transition-all duration-300 ${on ? "ring-2 ring-[#4d4540] ring-offset-2 ring-offset-[#f4f1ec]" : ""} ${pressOnCards && answered && !on ? "opacity-45" : ""}`}
                >
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={c.img} alt="" className="h-full w-full object-cover" loading="lazy" />
                </div>
                {on && !answered && <Tap className="top-[38%] -right-2" />}
                <p className="mt-1.5 text-[12px] md:text-[13px] font-medium text-[#141414] break-keep leading-snug">{c.label}</p>
                {c.sub && <p className="text-[11px] md:text-[12px] text-[#a34d5f] tabular-nums">{c.sub}</p>}
              </div>
            );
          })}
        </div>
      )}

      {turn.choices && !answered && (
        <div className={`lp-in self-end flex ${turn.choices.stacked ? "flex-col items-end" : "flex-wrap justify-end"} gap-2 max-w-[92%]`}>
          {turn.choices.list.map((label, i) => {
            const on = !pressOnCards && pressed && i === turn.choices!.pick;
            return (
              <span
                key={label}
                className={`relative rounded-full border px-4 py-2 text-[14px] md:text-[15px] font-medium whitespace-nowrap transition-all duration-300 ${
                  on ? "border-[#4d4540] bg-[#4d4540] text-white scale-[0.97]" : "border-[#e6e6e3] bg-[#ffffff] text-[#3d3d3d]"
                }`}
              >
                {label}
                {on && <Tap />}
              </span>
            );
          })}
        </div>
      )}

      {answered && (
        <div className="lp-in self-end flex flex-col items-end gap-1.5 max-w-[80%] md:max-w-[380px]">
          {turn.answer.img && (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={turn.answer.img} alt="" className="w-[92px] md:w-[110px] aspect-[3/4] object-cover rounded-[14px]" loading="lazy" />
          )}
          <div className="break-keep rounded-[20px] rounded-br-md bg-[#4d4540] px-4 py-3 md:px-5 md:py-3.5 text-[15px] md:text-[16px] leading-[1.55] text-[#ffffff]">
            {turn.answer.text}
          </div>
        </div>
      )}
    </>
  );
}

/** 누르는 마우스 커서 — 진한 버튼·사진 위에서도 보이게 흰 화살표 + 진한 테두리 */
function Tap({ className = "-right-3 top-[40%]" }: { className?: string }) {
  return (
    <svg aria-hidden viewBox="0 0 24 24" className={`pointer-events-none absolute z-10 ${className} h-8 w-8 lp-tap drop-shadow-[0_2px_4px_rgba(0,0,0,.35)]`}>
      <path d="M5 3l14 7.2-6.1 1.6-2.9 5.9L5 3z" fill="#fff" stroke="#141414" strokeWidth="1.6" strokeLinejoin="round" />
    </svg>
  );
}

/** 상담 끝 — 주문서와 결제 (누르면 결제 중 → 결제 완료) */
function PayCard({ pressed, paid }: { pressed: boolean; paid: boolean }) {
  const paying = pressed && !paid;
  return (
    <div className="lp-in self-start w-[86%] max-w-[320px] rounded-[20px] rounded-bl-md bg-[#ffffff] p-4 md:p-5">
      <p className="text-[13px] font-semibold text-[#8c8c8c]">주문 내용을 확인해 주세요</p>
      <div className="mt-3 flex items-center gap-3">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={T(4)} alt="" className="h-14 w-11 shrink-0 rounded-[10px] object-cover" loading="lazy" />
        <div className="min-w-0 text-[14px] md:text-[15px] leading-[1.45]">
          <p className="font-semibold text-[#141414]">파스텔 믹스 꽃다발</p>
          <p className="text-[#8c8c8c]">12월 24일 (목) 오후 2시 픽업</p>
        </div>
      </div>
      <div className="mt-3 flex items-center justify-between border-t border-[#efece7] pt-3 text-[14px] md:text-[15px]">
        <span className="text-[#5c5c5c]">결제 금액</span>
        <span className="font-semibold tabular-nums text-[#141414]">70,000원</span>
      </div>
      <div
        className={`relative mt-3 flex h-11 items-center justify-center gap-2 rounded-xl text-[14px] md:text-[15px] font-semibold transition-all duration-300 ${
          paid ? "bg-[#f4f1ec] text-[#4d4540]" : "bg-[#4d4540] text-[#ffffff]"
        } ${paying ? "scale-[0.98]" : ""}`}
        aria-hidden
      >
        {paid ? (
          <span key="ok" className="lp-in inline-flex items-center gap-1.5">
            <svg className="h-4 w-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2.4}>
              <path strokeLinecap="round" strokeLinejoin="round" d="m5 12.5 4.5 4.5L19 7.5" />
            </svg>
            결제 완료
          </span>
        ) : paying ? (
          <span key="ing" className="inline-flex items-center gap-2">
            <span className="h-4 w-4 rounded-full border-2 border-white/35 border-t-white animate-spin" />
            결제 중…
          </span>
        ) : (
          "70,000원 결제하기"
        )}
        {paying && <Tap />}
      </div>
    </div>
  );
}

function Notice({ show }: { show: boolean }) {
  return (
    <div
      className="pointer-events-none absolute inset-0 z-10 flex items-center justify-center rounded-[28px] md:rounded-[40px] px-5 transition-all duration-700"
      style={{
        background: show ? "rgba(40,30,24,.28)" : "rgba(40,30,24,0)",
        backdropFilter: show ? "blur(10px)" : "blur(0px)",
        WebkitBackdropFilter: show ? "blur(10px)" : "blur(0px)",
        transitionTimingFunction: "cubic-bezier(.16,1,.3,1)",
      }}
      aria-hidden={!show}
    >
      <div
        className="w-full max-w-[440px] rounded-[26px] border border-white/70 bg-white/90 px-5 py-4 md:px-6 md:py-5 text-[#141414] backdrop-blur-xl shadow-[0_30px_70px_-25px_rgba(30,20,15,.55)] transition-all duration-700"
        style={{
          opacity: show ? 1 : 0,
          transform: show ? "translateY(0) scale(1)" : "translateY(18px) scale(.96)",
          transitionTimingFunction: "cubic-bezier(.16,1,.3,1)",
        }}
      >
        <div className="flex items-start gap-3.5 md:gap-4">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src="/pwa/icon-192.png" alt="" className="mt-0.5 h-11 w-11 md:h-12 md:w-12 shrink-0 rounded-[12px]" />
          <div className="min-w-0 flex-1">
            <p className="flex items-center justify-between text-[13px] md:text-[14px] text-[#8c8c8c]">
              <span className="font-semibold text-[#3d3d3d]">카카오톡 알림톡</span>
              <span>방금</span>
            </p>
            <p className="mt-1 text-[16px] md:text-[18px] font-semibold tracking-[-0.02em] break-keep">새로운 예약 알림</p>
            <p className="mt-0.5 text-[14px] md:text-[15px] leading-[1.5] text-[#5c5c5c] break-keep">파스텔 믹스 꽃다발 · 70,000원 · <span className="whitespace-nowrap">12월 24일 오후 2시</span></p>
          </div>
        </div>
      </div>
    </div>
  );
}

function Memo({ filled, done }: { filled: boolean[]; done: boolean }) {
  return (
    <div className="relative">
      <div className="relative rounded-[24px] bg-[#ffffff] px-6 py-6">
        <div className="flex items-baseline justify-between mb-3">
          <p className="text-[17px] font-semibold tracking-[-0.02em] text-[#141414]">{done ? "결제 완료 주문" : "상담 메모"}</p>
          <p className="text-[12px] text-[#9a9a9a]">자동으로 정리돼요</p>
        </div>
        <dl>
          {TURNS.map((t, i) => (
            <div key={t.memo[0]} className="flex items-center justify-between gap-4 border-b border-dashed border-[#e6e6e3] py-2.5 text-[14px]">
              <dt className="text-[#8c8c8c] shrink-0">{t.memo[0]}</dt>
              <dd className={`text-right break-keep transition-all duration-500 ${filled[i] ? "text-[#141414] font-medium" : "text-[#cfcfcb]"}`}>
                {filled[i] ? <span key="v" className="lp-in inline-block">{t.memo[1]}</span> : "—"}
              </dd>
            </div>
          ))}
        </dl>
        <div
          className="mt-5 rounded-xl py-3 text-center text-[14px] font-semibold transition-all duration-500"
          style={{ background: done ? "#4d4540" : "#f4f1ec", color: done ? "#ffffff" : "#a3a3a3" }}
          aria-hidden
        >
          {done ? "주문 확인하기" : "상담 중"}
        </div>
      </div>
    </div>
  );
}

/** 모바일 — 메모를 한 줄로 */
function MobileMemo({ filled, done }: { filled: boolean[]; done: boolean }) {
  return (
    <div className="md:hidden mt-3 flex items-center gap-1.5 overflow-x-auto no-scrollbar text-[12px]" aria-hidden>
      <span className="shrink-0 font-semibold text-[#141414] mr-1">{done ? "결제 완료" : "상담 메모"}</span>
      {TURNS.slice(1).map((t, i) => {
        const on = filled[i + 1];
        return (
          <span
            key={t.memo[0]}
            className={`shrink-0 rounded-full px-2.5 py-1 transition-colors duration-500 ${on ? "bg-[#4d4540] text-[#ffffff]" : "bg-[#ffffff] text-[#a3a3a3]"}`}
          >
            {on ? t.memo[1] : t.memo[0]}
          </span>
        );
      })}
    </div>
  );
}
