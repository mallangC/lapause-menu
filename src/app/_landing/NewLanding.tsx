"use client";

import { useEffect, useRef, useState, type CSSProperties } from "react";
import Image from "next/image";
import ScrollChat from "./ScrollChat";
import Inquiry from "./Inquiry";
import { BeforeAfter, Finale, Plan, Problem } from "./Story";
import { useInView, usePhases } from "./hooks";
import SectionHead, { Phrases } from "./SectionHead";
import { G, SURFACE } from "./theme";
import { ANNUAL_DISCOUNT_RATE, PLAN_FEATURES, PLAN_PRICES, PLATFORM_FEE_PERCENT_LABEL } from "@/lib/constants";

// Flo.Aide 소개(/) — 채널톡 방향: 흰 바탕, 사진 첫 화면 + 유리 말풍선, 꽃 색 그라데이션 카드(설명은 카드 아래)
// 흐름은 《무기가 되는 스토리》: 1 첫 화면(원하는 것) → 2 난관 → 3 가이드(그래서 만들었어요 + 상담 데모) → 4 계획 → 6·7 성공·실패(전후) → 마무리 → 5 요금 → 자주 묻는 질문 → 직접 체험

const SIGNUP = "/signup";
const T = (n: number) => `/preview/thumb/${n}.jpg`;
const EASE_OUT = "cubic-bezier(.16,1,.3,1)";

// 상담 앞뒤 일 — 누르면 아래 실제 화면이 바뀐다 (문구는 기존 랜딩 기능 소개 그대로)
const SCREENS = [
  { title: "메뉴", desc: "사진·가격을 한눈에 보여 줘 상품 문의가 줄어요." },
  { title: "예약 관리", desc: "여러 채널로 들어온 예약을 한곳에 모아 볼 수 있어요." },
  { title: "카카오 알림", desc: "\"예약 됐나요?\" 문의 없이 확정·취소를 자동으로 알려요." },
  { title: "네이버 예약 연동", desc: "네이버 예약도 예약 관리에 자동으로 추가돼요. 확인 전에는 알림으로 알려 드려요." },
  { title: "링크결제", desc: "전화·DM 상담으로 정한 주문도 결제 링크 하나로 마무리해요." },
  { title: "매출 분석", desc: "어떤 상담에서 주문이 많이 나오는지 데이터로 확인하세요." },
];

// 아래 스크롤 상담과 같은 예시 질문
const QUESTIONS = [
  "주차 가능한가요?",
  "오늘 꽃다발 예약돼요?",
  "사진 더 볼 수 있을까요?",
  "7만 원이면 크기는 어느 정도예요?",
  "파스텔 톤으로도 되나요?",
  "내일 꽃다발 예약돼요?",
  "샘플 이미지 있어요?",
  "배송도 되나요?",
  "몇 시까지 영업하세요?",
  "카드 결제 돼요?",
  "메시지 카드도 써 주세요?",
  "포장은 어떻게 해 주세요?",
];
// 왼쪽 박스에 와다다 쏟아지는 동그란 말풍선 — [질문 번호, 가로 %, 세로 %, 지름(데스크톱 px), 기울기]
// 나오는 순서는 일부러 뒤섞음. 서로 겹치고 박스 밖으로 삐져나가도 된다
const BURST: [number, number, number, number, number][] = [
  // 30개 남짓 — 카드 전체에 고르게 (새 질문 7~11 섞음)
  [0, 36, 34, 132, -6], [3, 62, 56, 168, 4], [4, 14, 58, 136, 6], [5, 38, 80, 134, 3],
  [0, 86, 78, 120, -5], [3, 22, 36, 156, 2], [6, 84, 46, 118, 6], [2, 10, 86, 130, -4],
  [5, 74, 30, 126, -2], [0, 50, 100, 118, 4], [1, 26, 100, 126, -6], [6, 46, 8, 116, 3],
  [3, 96, 62, 150, -3], [4, 92, 100, 130, -5], [5, 2, 40, 124, 4], [6, 70, 76, 112, -6],
  [11, 90, 19, 142, 1], [10, 33, 65, 120, 7], [9, 54, 9, 112, 7], [7, 6, 17, 146, -5],
  [8, 48, 88, 113, 6], [10, 70, 92, 122, 4], [11, 50, 59, 114, -5], [9, 9, 69, 139, -1],
  [8, 29, 17, 142, 3], [11, 92, 91, 148, 2], [8, 87, 37, 142, 2], [7, 67, 35, 114, -3],
  [10, 73, 12, 147, -4], [1, 58, 32, 124, -2],
];
// 쌓이는 주문서 5장 — 마지막(맨 앞)이 김서연 주문
const ORDERS: { no: number; rows: [string, string][] }[] = [
  { no: 1020, rows: [["손님", "박지은"], ["상품", "가을 센터피스"], ["분위기", "차분한"], ["수령 방법", "배송"], ["필요한 날", "12월 20일 (일) 오전 11시"], ["금액", "93,000원"]] },
  { no: 1021, rows: [["손님", "이하늘"], ["상품", "핑크 튤립 꽃다발"], ["분위기", "사랑스러운"], ["수령 방법", "픽업"], ["필요한 날", "12월 21일 (월) 오후 6시"], ["금액", "120,000원"]] },
  { no: 1022, rows: [["손님", "최민준"], ["상품", "프러포즈 장미 꽃다발"], ["분위기", "로맨틱한"], ["수령 방법", "픽업"], ["필요한 날", "12월 22일 (화) 오후 7시"], ["금액", "250,000원"]] },
  { no: 1023, rows: [["손님", "정유나"], ["상품", "개업 축하 화분"], ["분위기", "깔끔한"], ["수령 방법", "배송"], ["필요한 날", "12월 23일 (수) 오전 10시"], ["금액", "150,000원"]] },
  { no: 1024, rows: [["손님", "김서연"], ["상품", "파스텔 믹스 꽃다발"], ["분위기", "밝고 화사한"], ["수령 방법", "픽업"], ["필요한 날", "12월 24일 (목) 오후 2시"], ["금액", "70,000원"]] },
];

export default function NewLanding() {
  const [scrolled, setScrolled] = useState(false);
  const [onPhoto, setOnPhoto] = useState(true);
  const [showBar, setShowBar] = useState(false);
  const [navHidden, setNavHidden] = useState(false);
  const heroRef = useRef<HTMLElement>(null);
  const heroCtaRef = useRef<HTMLAnchorElement>(null);
  const finalRef = useRef<HTMLElement>(null);
  const tryRef = useRef<HTMLElement>(null);

  useEffect(() => {
    let lastY = window.scrollY;
    const onScroll = () => {
      const y = window.scrollY;
      setScrolled(y > 24);
      // 내릴 때는 헤더를 위로 숨기고, 올릴 때 다시 보여 준다 (맨 위 근처에선 항상 보임)
      if (y < 80) setNavHidden(false);
      else if (y > lastY + 6) setNavHidden(true);
      else if (y < lastY - 6) setNavHidden(false);
      if (Math.abs(y - lastY) > 6 || y < 80) lastY = y;
      const hero = heroRef.current?.getBoundingClientRect();
      setOnPhoto(hero ? hero.bottom > 72 : false);
      const cta = heroCtaRef.current?.getBoundingClientRect();
      const fin = finalRef.current?.getBoundingClientRect();
      // 큰 시작 버튼이 있는 체험 섹션·마무리 띠가 보이는 동안은 숨긴다
      const tryIt = tryRef.current?.getBoundingClientRect();
      const finOn = fin ? fin.top < window.innerHeight && fin.bottom > 0 : false;
      const tryOn = tryIt ? tryIt.top < window.innerHeight && tryIt.bottom > 0 : false;
      setShowBar((cta ? cta.bottom < 0 : false) && !finOn && !tryOn);
    };
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);

  return (
    <div className="lp bg-white text-[#141414]" style={{ overflowX: "clip" }}>
      <Nav scrolled={scrolled} dark={onPhoto} hidden={navHidden} />

      {/* 첫 화면 — 작업 중인 꽃집 사진(높이 고정, 위아래는 잘림) 위에 제목 */}
      <header ref={heroRef} className="relative h-[620px] md:h-[600px] overflow-hidden bg-[#1c1714]">
        {/* 사진을 살짝 키워 오른쪽으로 밀어 둔다 (데스크톱은 왼쪽 제목과 덜 겹치게, 모바일도 같게) */}
        <div className="absolute inset-0 translate-x-[9%] scale-[1.2]">
          <Image
            src="/landing/hero-work.webp"
            alt="작업대에서 꽃을 다듬는 꽃집 사장님"
            fill
            priority
            sizes="100vw"
            className="object-cover object-[50%_42%] -scale-x-100 lp-photo"
          />
        </div>
        <div className="absolute inset-0 hidden md:block" style={{ background: "linear-gradient(90deg, rgba(12,9,7,.66) 0%, rgba(12,9,7,.34) 42%, rgba(12,9,7,0) 68%)" }} />
        <div className="absolute inset-0 md:hidden" style={{ background: "linear-gradient(180deg, rgba(12,9,7,.25) 0%, rgba(12,9,7,0) 30%, rgba(12,9,7,.35) 55%, rgba(12,9,7,.85) 100%)" }} />

        <div className="relative z-10 mx-auto flex h-full max-w-6xl flex-col justify-end md:justify-center px-5 md:px-10 pb-16 md:pb-0 md:pt-[72px] text-white">
          <h1 className="text-[clamp(1.85rem,8.3vw,2.3rem)] md:text-[clamp(2.3rem,4.6vw,3.6rem)] font-bold leading-[1.22] tracking-[-0.04em] break-keep lp-rise">
            {/* 무엇을 해 주는지(반복 상담을 맡음) + 사장님이 얻는 것(꽃에 집중)
                3줄 — 한 줄로 길면 모바일은 잘리고 데스크톱은 오른쪽 사진 속 얼굴에 닿는다 */}
            반복되는 상담은
            <br /> <span className="whitespace-nowrap">Flo.Aide가 맡고</span>
            <br /> <span className="whitespace-nowrap">사장님은 꽃에 더 집중하세요</span>
          </h1>
          <p className="mt-5 max-w-[34ch] text-balance text-[16px] md:text-[18px] leading-[1.65] text-white/80 break-keep lp-rise" style={{ animationDelay: "90ms" }}>
            <Phrases text="손님이 원하는 방식대로|알아서 상담하고|사장님에게는 상담이 끝난|주문서 한 장만 와요." />
          </p>
          <div className="mt-8 md:mt-10 flex flex-col md:items-center md:self-start lp-rise" style={{ animationDelay: "180ms" }}>
            {/* 첫 화면 버튼은 하나뿐이라 크게 — 모바일은 너비 가득, 데스크톱은 한 단계 크게 (lp-btn-white 가 레이어 밖 스타일이라 ! 로 덮음) */}
            <a ref={heroCtaRef} href={SIGNUP} className="lp-btn-white group w-full justify-center gap-2 md:w-auto md:min-h-[60px]! md:px-9! md:text-[18px]!">
              30일 무료로 시작하기
              <span aria-hidden className="transition-transform group-hover:translate-x-0.5">→</span>
            </a>
          </div>
        </div>


      </header>

      {/* 2. 난관 */}
      <Problem />

      {/* 3. 가이드 — 공감·권위(만든 이유) → 무엇을 대신하는지 보여 주기 */}
      <Compare />
      <Modes />

      {/* 아래 상담 박스는 높이 상한이 있어 화면 가운데로 내려가므로, 내려간 만큼(남는 높이의 절반) 제목을 더 당긴다 (ScrollChat 의 위아래 여백·최대 높이와 맞춤) */}
      <div id="상담" className="relative z-[1] scroll-mt-20 mx-auto max-w-6xl px-5 md:px-10 pt-28 md:pt-40 -mb-[calc(32px+max(0px,(100svh-696px)/2))] md:-mb-[calc(56px+max(0px,(100svh-716px)/2))]">
        <SectionHead
          title={<><span className="whitespace-nowrap">첫 인사부터</span><br /> <span className="whitespace-nowrap">주문서가 완성되기까지</span></>}
          desc={<Phrases text="꽃 형태부터 분위기,|예산, 필요한 날까지|차근차근 물어봐요." />}
        />
      </div>
      <ScrollChat />
      <div className="relative mx-auto max-w-6xl px-5 md:px-10 -mt-[calc(56px+max(0px,(100svh-696px)/2))] md:-mt-[max(0px,(100svh-716px)/2)] md:pt-1 text-center">
        <a href="/preview/customer" className="group inline-flex items-center gap-1.5 py-2 text-[15px] font-semibold text-[#4d4540] hover:text-[#141414]">
          <span className="underline decoration-[#4d4540]/35 decoration-1 underline-offset-[6px] transition-colors group-hover:decoration-current">손님 화면에서 직접 체험해 보기</span>
          <span aria-hidden className="transition-transform group-hover:translate-x-0.5">→</span>
        </a>
      </div>

      <Inquiry />
      {/* 사장님 화면: 잠깐 숨김 (기능 섹션이 길어 흐름 확인 중) */}
      {/* <Screens /> */}

      {/* 4. 계획 → 6·7. 성공·실패 */}
      <Plan />
      <BeforeAfter />

      {/* 5. 행동 촉구 — 직접 체험 → 요금 → 자주 묻는 질문 */}
      <TryIt ref={tryRef} />
      <Pricing />
      <Faq />

      {/* 맨 끝 — 마무리 한 장면(다시, 꽃을 만드는 사람으로) + 시작하기 */}
      <Finale ref={finalRef} />

      <Footer />

      {/* 모바일 하단 고정 가입 버튼 */}
      <div
        className="md:hidden fixed inset-x-0 bottom-0 z-40 px-4 pb-[max(12px,env(safe-area-inset-bottom))] pt-3 bg-white/95 border-t border-[#ebebe8] transition-transform duration-500"
        style={{ transform: showBar ? "translateY(0)" : "translateY(110%)", transitionTimingFunction: EASE_OUT }}
        aria-hidden={!showBar}
      >
        <a href={SIGNUP} tabIndex={showBar ? 0 : -1} className="lp-btn-ink w-full justify-center">
          30일 무료로 시작하기
        </a>
      </div>

      <style>{`
        /* body 의 overflow-x:hidden 이 body 를 스크롤 상자로 만들어 sticky 가 안 붙는다 — 이 페이지만 clip 으로 */
        body:has(.lp) { overflow-x: clip; }
        .lp ::selection { background: #ecd6d1; color: #141414; }
        .lp a:focus-visible, .lp button:focus-visible { outline: 2px solid #a34d5f; outline-offset: 3px; border-radius: 999px; }
        .lp-btn-ink { display: inline-flex; align-items: center; min-height: 52px; padding: 0 28px; border-radius: 999px; background: #4d4540; color: #fff; font-size: 16px; font-weight: 600; white-space: nowrap; transition: background-color .25s, transform .25s ${EASE_OUT}; }
        .lp-btn-ink:hover { background: #3f3834; }
        .lp-btn-ink:active, .lp-btn-white:active { transform: scale(.98); }
        .lp-btn-white { display: inline-flex; align-items: center; min-height: 54px; padding: 0 30px; border-radius: 999px; background: #fff; color: #141414; font-size: 16px; font-weight: 700; white-space: nowrap; transition: background-color .25s, transform .25s ${EASE_OUT}; }
        .lp-btn-white:hover { background: #f1f1ef; }
        /* 그라데이션 카드 위 고운 입자 */
        .lp-grain::before { content: ""; position: absolute; inset: 0; pointer-events: none; opacity: .1; mix-blend-mode: overlay; background-image: url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='160' height='160'%3E%3Cfilter id='n'%3E%3CfeTurbulence type='fractalNoise' baseFrequency='.9' numOctaves='2' stitchTiles='stitch'/%3E%3C/filter%3E%3Crect width='100%25' height='100%25' filter='url(%23n)'/%3E%3C/svg%3E"); }
        @keyframes lpPhoto { from { transform: scale(1.06); } to { transform: scale(1); } }
        .lp-photo { animation: lpPhoto 2.4s ${EASE_OUT} both; }
        @keyframes lpIn { from { opacity: 0; transform: translateY(10px); filter: blur(4px); } to { opacity: 1; transform: none; filter: none; } }
        .lp-in { animation: lpIn .55s ${EASE_OUT} both; }
        .lp-rise { animation: lpIn .9s ${EASE_OUT} both; }
        @keyframes lpFade { from { opacity: 0; } to { opacity: 1; } }
        .lp-fade { animation: lpFade .4s ease both; }
        @keyframes lpDot { 0%, 80%, 100% { opacity: .25; } 40% { opacity: 1; } }
        .lp-dot { animation: lpDot 1.2s ease-in-out infinite; }
        @keyframes lpTap { 0% { opacity: 0; transform: translate(16px, 14px); } 60% { opacity: 1; transform: translate(0, 0) scale(1); } 80% { transform: scale(.85); } 100% { opacity: 1; transform: scale(1); } }
        .lp-tap { animation: lpTap .5s ${EASE_OUT} both; }
        @keyframes lpPing { 75%, 100% { transform: scale(2.4); opacity: 0; } }
        .lp-ping { animation: lpPing 1.6s cubic-bezier(0,0,.2,1) infinite; }
        /* 문 위의 종 — 손님이 들어오면 몇 번 흔들린다 */
        @keyframes lpNudge { 0%, 100% { transform: translateY(0); } 50% { transform: translateY(3px); } }
        .lp-nudge { animation: lpNudge 1.6s ease-in-out infinite; }
        @media (prefers-reduced-motion: reduce) {
          .lp-in, .lp-rise, .lp-fade, .lp-photo, .lp-dot, .lp-tap, .lp-ping, .lp-nudge { animation: none !important; }
        }
      `}</style>
    </div>
  );
}

// 질문 → Flo.Aide → 주문서 — 넓은 카드 하나에서 이어지는 장면
// 1) 말풍선 와다다 (숫자 올라감) → 2) 가운데 F. 아이콘으로 빨려 들어감 + 배경이 Flo.Aide 색으로 → 3) 주문서 5장이 타다닥 앞으로 쌓임
function Compare() {
  // 카드가 거의 다 올라오고, 사용자가 스크롤해서 내려왔을 때 시작 — 화면 밖으로 나갔다 다시 오면 처음부터 다시
  const [ref, seen] = useInView<HTMLDivElement>(0.6, { rootMargin: "0px 0px -10% 0px", afterScroll: true, repeat: true });
  const burstEnd = 200 + BURST.length * 60;
  const stackStart = burstEnd + 2500; // 상담 중 장면 약 2초
  const phase = usePhases(seen, [
    ...BURST.map((_, i) => 200 + i * 60),
    burstEnd + 500,
    ...ORDERS.map((_, i) => stackStart + i * 260),
  ]);
  const absorb = phase > BURST.length; // 빨려 들어가는 중
  const stacked = Math.max(0, phase - BURST.length - 1); // 쌓인 주문서 수
  const done = stacked > 0; // 주문서가 나오기 시작

  return (
    <section id="비교" className="scroll-mt-16 mx-auto max-w-6xl px-5 md:px-10 pt-28 md:pt-40">
      <SectionHead
        title="그래서 Flo.Aide를 만들었어요"
        desc={<><Phrases text="쏟아지는 질문은|Flo.Aide가 상담하고" /><br /> <Phrases text="사장님은|정리된 주문서만 받아요." /></>}
      />
      <div ref={ref} aria-hidden className="mt-8 md:mt-10">
        <div className="relative h-[500px] md:h-[520px] overflow-hidden rounded-[28px] md:rounded-[32px]" style={{ background: SURFACE }}>
          {/* Flo.Aide가 넘겨받으면 배경이 브랜드 색으로 */}
          <div className="lp-grain absolute inset-0" style={{ background: G.brand, opacity: absorb ? 1 : 0, transition: `opacity 900ms ease` }} />

          {BURST.map(([q, x, y, d, r], i) => {
            const shown = phase > i;
            const right = i % 2 === 1; // 꼬리 방향을 번갈아
            return (
              <div
                key={i}
                className="absolute w-[calc(var(--d)*0.95px)] md:w-[calc(var(--d)*1.4px)] drop-shadow-[0_10px_14px_rgba(0,0,0,.16)]"
                style={{
                  "--d": d,
                  left: absorb ? "50%" : `${x}%`,
                  top: absorb ? "50%" : `${y}%`,
                  opacity: shown && !absorb ? 1 : 0,
                  transform: `translate(-50%, -50%) rotate(${absorb ? 0 : r}deg) scale(${absorb ? 0.15 : shown ? 1 : 0.5})`,
                  transition: absorb
                    ? `left 700ms cubic-bezier(.55,0,.75,.3) ${i * 9}ms, top 700ms cubic-bezier(.55,0,.75,.3) ${i * 9}ms, transform 700ms cubic-bezier(.55,0,.75,.3) ${i * 9}ms, opacity 300ms ease ${450 + i * 9}ms`
                    : "opacity 180ms ease, transform 380ms cubic-bezier(.34,1.56,.64,1)",
                } as React.CSSProperties}
              >
                {/* 둥근(완전 원은 아닌) 몸통 + 뾰족한 꼬리 */}
                <div className="flex aspect-[1.3] items-center justify-center rounded-[42%] bg-white px-3 md:px-5 text-center text-[13px] md:text-[17px] font-semibold leading-[1.35] break-keep">
                  {QUESTIONS[q]}
                </div>
                <svg
                  viewBox="0 0 20 16"
                  className={`absolute -bottom-[9px] h-[14px] w-[18px] md:-bottom-[11px] md:h-[17px] md:w-[22px] fill-white ${right ? "right-[20%] -scale-x-100" : "left-[20%]"}`}
                >
                  <path d="M3 0h15c-3 6-9 12-18 16C4 11 5 5 3 0z" />
                </svg>
              </div>
            );
          })}

          {/* 가운데 F. — 말풍선을 받아들이고, 주문서가 나오면 사라진다 */}
          <div
            className="absolute left-1/2 top-1/2 flex flex-col items-center"
            style={{
              opacity: absorb && !done ? 1 : 0,
              transform: `translate(-50%, -50%) scale(${absorb && !done ? 1 : done ? 1.3 : 0.6})`,
              transition: `opacity 400ms ease, transform 600ms ${EASE_OUT}`,
            }}
          >
            <Image src="/logo_small.png" alt="" width={72} height={72} className="h-16 w-16 md:h-[72px] md:w-[72px] rounded-[20px] ring-1 ring-white/25 shadow-[0_20px_40px_-16px_rgba(0,0,0,.6)]" />
            <p className="mt-4 flex items-center gap-2 whitespace-nowrap text-[14px] md:text-[15px] font-medium text-white/80">
              <span className="flex gap-1">
                {[0, 1, 2].map((dd) => (
                  <span key={dd} className="h-1.5 w-1.5 rounded-full bg-white lp-dot" style={{ animationDelay: `${dd * 180}ms` }} />
                ))}
              </span>
              Flo.Aide가 상담하는 중이에요
            </p>
          </div>

          {/* 주문서 — 새 주문서가 아래에서 올라와 맨 앞에 놓이고, 앞서 온 것들은 뒤로 밀려 위쪽 가장자리만 보인다 */}
          <div className="absolute inset-0 flex items-center justify-center px-5 pt-8 md:pt-10">
            <div className="grid w-full max-w-[400px]">
              {ORDERS.map((o, i) => {
                const shown = stacked > i;
                const depth = stacked - 1 - i; // 0 = 맨 앞
                return (
                  <div
                    key={o.no}
                    className="[grid-area:1/1] rounded-[22px] bg-white px-6 py-5 md:px-7 md:py-6 shadow-[0_24px_50px_-24px_rgba(0,0,0,.55)]"
                    style={{
                      zIndex: i,
                      // 카드는 불투명하게(뒤 글자가 비치지 않게), 뒤로 갈수록 어둡게만
                      opacity: shown ? 1 : 0,
                      filter: `brightness(${1 - Math.max(depth, 0) * 0.07})`,
                      transform: shown ? `translateY(${-depth * 13}px) scale(${1 - depth * 0.045})` : "translateY(70px) scale(.96)",
                      transformOrigin: "50% 0",
                      transition: `opacity 160ms ease, filter 420ms ease, transform 420ms ${EASE_OUT}`,
                    }}
                  >
                    {/* 머리 — 말풍선과 같은 F. 아이콘 + 주문서 + 번호·시각, 오른쪽에 접수 완료 */}
                    <div className="flex items-center gap-2.5 border-b border-[#ebebe8] pb-3.5">
                      <Image src="/logo_small.png" alt="" width={36} height={36} className="h-8 w-8 md:h-9 md:w-9 shrink-0 rounded-[10px] md:rounded-[11px]" />
                      <div className="min-w-0 flex-1">
                        <p className="text-[17px] md:text-[18px] font-bold leading-tight tracking-[-0.02em] text-[#141414]">주문서</p>
                        <p className="mt-0.5 text-[12px] text-[#9a9a9a] tabular-nums">No. {o.no} · 방금</p>
                      </div>
                      <span className="shrink-0 rounded-full bg-[#e8f5ec] px-2.5 py-1 text-[12px] font-semibold text-[#1f8a4c]">접수 완료</span>
                    </div>
                    <dl className="mt-1.5 text-[14px] md:text-[15px]">
                      {o.rows.map(([k, v]) => (
                        <div key={k} className="flex items-baseline justify-between gap-3 border-b border-[#f0f0ee] py-1.5 md:py-2 last:border-0">
                          <dt className="shrink-0 text-[#9a9a9a]">{k}</dt>
                          <dd className="truncate font-semibold">{v}</dd>
                        </div>
                      ))}
                    </dl>
                    <span className="mt-3 flex h-11 items-center justify-center rounded-[12px] bg-[#4d4540] text-[14px] md:text-[15px] font-semibold text-white">주문서 확인하기</span>
                  </div>
                );
              })}
            </div>
          </div>
        </div>

      </div>
    </section>
  );
}

// 상담 방식 — 손님이 고르는 네 가지 (맞춤 주문의 세 가지 + 메뉴에서 바로 고르기). 카드 안은 대화 예시
// picks: 추천받기 — 손님 말풍선 아래 추천 사진 몇 장 / upload: 사진 보여 주기 — 사진 올리는 점선 칸
type Mode = { title: string; desc: string; bg: string; me?: string; shop?: string; picks?: string[]; upload?: boolean; menu?: boolean };
// 메뉴에서 고르기 — 실제 메뉴판(미리보기 매장)처럼 2칸 목록이 살짝 보이게
const MENU_ITEMS = [
  { img: T(11), badge: "추천", name: "딥 로즈 꽃다발", price: "85,000원" },
  { img: T(2), badge: "인기", name: "핑크 튤립 꽃다발", price: "120,000원" },
  { img: T(7), badge: "인기", name: "피치 장미 꽃다발", price: "200,000원" },
  { img: T(6), badge: "인기", name: "오렌지 장미 꽃다발", price: "300,000원" },
];
const MODES: Mode[] = [
  { title: "사장님께 맡기기", desc: "형태와 예산만 정하면 나머지는 사장님께 맡겨요.", bg: G.sand, me: "사장님 스타일로 예쁘게 부탁드려요", shop: "좋아요! 상품 용도와 예산을 알려주세요" },
  { title: "추천받기", desc: "몇 가지 질문에 답하면 손님에게 맞는 상품을 골라 드려요.", bg: G.sand, me: "잘 모르겠어요, 추천해 주세요", shop: "원하는 스타일을 선택해주세요", picks: [T(15), T(4), T(16)] },
  { title: "사진 보여 주기", desc: "손님이 찾아본 사진을 올리면 주문서에 함께 담겨요.", bg: G.sand, shop: "찾아본 사진 있으시면 보여주세요", upload: true },
  { title: "메뉴에서 고르기", desc: "사진과 가격을 보고 메뉴에서 바로 골라 예약해요.", bg: G.sand, menu: true },
];

function Modes() {
  return (
    <section className="mx-auto max-w-6xl px-5 md:px-10 pt-28 md:pt-40">
      <SectionHead
        title={<>어떤 손님이 와도<br className="hidden md:block" /> 원하는 방식대로 상담해요</>}
        desc={<Phrases text="손님이 상담 방식을 고르면|Flo.Aide가 거기에 맞춰|묻고 정리해요." />}
      />
      {/* 휴대폰은 옆으로 넘기기(다음 카드가 살짝 보이게), 데스크톱은 2칸 */}
      <div className="mt-8 md:mt-10 -mx-5 px-[7.5vw] flex gap-3 overflow-x-auto snap-x snap-mandatory no-scrollbar md:mx-0 md:px-0 md:grid md:grid-cols-2 md:gap-x-6 md:gap-y-14 md:overflow-visible">
        {MODES.map((m) => (
          <div key={m.title} className="w-[85vw] shrink-0 snap-center md:w-auto">
            <div className="lp-grain relative flex h-[280px] md:h-[340px] flex-col justify-center gap-2.5 overflow-hidden rounded-[28px] md:rounded-[32px] px-6 md:px-12" style={{ background: m.bg }}>
              {m.me && (
                <div className="relative flex flex-col items-end">
                  <span className="max-w-[85%] rounded-[20px] rounded-br-md bg-[#4d4540] px-4 py-3 md:px-5 md:py-3.5 text-[15px] md:text-[16px] text-white break-keep">{m.me}</span>
                </div>
              )}
              {/* 왼쪽 말풍선은 Flo.Aide가 보내는 것 — F. 아이콘을 말풍선 아래쪽에 맞춰 둔다 */}
              {m.shop && (
                <div className="relative flex items-end gap-2 md:gap-2.5 self-start max-w-full md:max-w-[85%]">
                  <Image src="/logo_small.png" alt="Flo.Aide" width={44} height={44} className="h-10 w-10 md:h-11 md:w-11 shrink-0 rounded-[12px] md:rounded-[13px] shadow-[0_6px_16px_-8px_rgba(0,0,0,.4)]" />
                  <span className="min-w-0 rounded-[20px] rounded-bl-md bg-white px-4 py-3 md:px-5 md:py-3.5 text-[15px] md:text-[16px] leading-[1.55] whitespace-pre-line break-keep shadow-[0_10px_30px_-14px_rgba(0,0,0,.3)]">{m.shop}</span>
                </div>
              )}
              {/* 추천 사진 — 말풍선 아래 한 줄로 나란히 */}
              {m.picks && (
                <div className="relative flex gap-2 md:gap-2.5 pl-12 md:pl-[54px]">
                  {m.picks.map((src) => (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img
                      key={src}
                      src={src}
                      alt=""
                      loading="lazy"
                      className="w-[84px] md:w-[108px] aspect-[3/4] rounded-[14px] object-cover shadow-[0_12px_26px_-14px_rgba(0,0,0,.4)]"
                    />
                  ))}
                </div>
              )}
              {/* 사진 올리는 칸 — 실제 업로드처럼 점선 */}
              {m.upload && (
                <div className="relative self-end flex w-[96px] md:w-[124px] aspect-[3/4] flex-col items-center justify-center gap-1.5 rounded-[18px] border-2 border-dashed border-[#c4b8ab] bg-white/60 text-[#8a7d70]">
                  <svg className="h-6 w-6 md:h-7 md:w-7" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.8} aria-hidden>
                    <path strokeLinecap="round" strokeLinejoin="round" d="M12 5v14M5 12h14" />
                  </svg>
                  <span className="text-[12px] md:text-[13px] font-semibold">사진 올리기</span>
                </div>
              )}
              {m.menu && (
                // 휴대폰 화면처럼 위에서부터 보이고 아래는 카드 밖으로 잘림
                <div className="absolute left-1/2 top-6 md:top-8 w-[250px] md:w-[290px] -translate-x-1/2 overflow-hidden rounded-t-[20px] bg-white shadow-[0_24px_50px_-20px_rgba(0,0,0,.35)]">
                  <div className="flex h-10 md:h-12 items-center justify-between px-3.5 md:px-4">
                    <svg className="h-4 w-4 text-[#141414]" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2} aria-hidden><path strokeLinecap="round" d="M4 7h16M4 12h16M4 17h16" /></svg>
                    <span className="font-serif text-[15px] md:text-[17px] italic">Brand Logo</span>
                    <svg className="h-4 w-4 text-[#141414]" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.8} aria-hidden><path strokeLinecap="round" strokeLinejoin="round" d="M3 4h2l2.4 11h10.2L20 8H6.2M9 20h.01M17 20h.01" /></svg>
                  </div>
                  <p className="bg-[#f7f3ee] px-3.5 md:px-4 py-2 text-[12px] md:text-[13px] font-bold">추천·인기 상품</p>
                  <div className="grid grid-cols-2 gap-px bg-[#efefed]">
                    {MENU_ITEMS.map((it) => (
                      <div key={it.name} className="bg-white">
                        <div className="relative aspect-square">
                          {/* eslint-disable-next-line @next/next/no-img-element */}
                          <img src={it.img} alt="" loading="lazy" className="h-full w-full object-cover" />
                          <span className={`absolute left-1.5 top-1.5 px-1.5 py-0.5 text-[10px] font-semibold text-white ${it.badge === "추천" ? "bg-[#8fa37e]" : "bg-[#ee7d84]"}`}>{it.badge}</span>
                          <span className="absolute bottom-1.5 right-1.5 flex h-6 w-6 md:h-7 md:w-7 items-center justify-center rounded-full bg-white shadow">
                            <svg className="h-3.5 w-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2} aria-hidden><path strokeLinecap="round" strokeLinejoin="round" d="M3 4h2l2.4 11h10.2L20 8H6.2M9 20h.01M17 20h.01" /></svg>
                          </span>
                        </div>
                        <div className="px-2 md:px-2.5 py-2">
                          <p className="text-[10px] text-[#9a9a9a]">꽃다발</p>
                          <p className="mt-0.5 flex items-end justify-between gap-1 text-[11px] md:text-[12px] leading-[1.35]">
                            <span className="min-w-0 break-keep">{it.name}</span>
                            <span className="shrink-0 font-bold tabular-nums">{it.price}</span>
                          </p>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
            <p className="mt-6 text-[20px] md:text-[22px] font-bold tracking-[-0.025em]">{m.title}</p>
            <p className="mt-2 text-[15px] md:text-[16px] leading-[1.65] text-[#6b6b6b] break-keep">{m.desc}</p>
          </div>
        ))}
      </div>
    </section>
  );
}

// 헤더 — 사진 위에서는 투명·흰 글씨, 사진을 지나면 흰 유리
function Nav({ scrolled, dark, hidden }: { scrolled: boolean; dark: boolean; hidden: boolean }) {
  return (
    <div
      className="fixed inset-x-0 top-3 md:top-4 z-50 flex justify-center px-3 md:px-4 transition-transform duration-500"
      style={{ transform: hidden ? "translateY(calc(-100% - 24px))" : "translateY(0)", transitionTimingFunction: "cubic-bezier(.16,1,.3,1)" }}
    >
      <header
        className="w-full transition-all duration-500"
        style={{
          maxWidth: scrolled ? 1040 : 1152,
          borderRadius: 999,
          background: dark ? (scrolled ? "rgba(20,16,13,.28)" : "rgba(20,16,13,0)") : "rgba(255,255,255,.86)",
          border: `1px solid ${dark ? (scrolled ? "rgba(255,255,255,.18)" : "rgba(255,255,255,0)") : "rgba(0,0,0,.06)"}`,
          backdropFilter: scrolled || !dark ? "blur(20px) saturate(170%)" : "none",
          WebkitBackdropFilter: scrolled || !dark ? "blur(20px) saturate(170%)" : "none",
          boxShadow: dark ? "none" : "0 8px 28px -16px rgba(0,0,0,.25)",
          transitionTimingFunction: EASE_OUT,
        }}
      >
        <div className="relative h-[52px] md:h-[58px] pl-5 pr-2 md:pl-7 flex items-center justify-between">
          <a href="/" className="relative block shrink-0 w-[72px] md:w-[80px] h-[24px]" aria-label="Flo.Aide 처음으로">
            <Image src="/logo-dark.png" alt="Flo.Aide" fill sizes="80px" priority className="object-contain transition-opacity duration-300" style={{ opacity: dark ? 1 : 0 }} />
            <Image src="/logo-light.png" alt="" fill sizes="80px" priority className="object-contain transition-opacity duration-300" style={{ opacity: dark ? 0 : 1 }} />
          </a>
          <nav className={`hidden lg:flex items-center gap-8 absolute left-1/2 -translate-x-1/2 text-[15px] font-medium transition-colors duration-300 ${dark ? "text-white/85" : "text-[#3d3d3d]"}`}>
            <a href="#상담" className="hover:opacity-70 transition-opacity">상담 보기</a>
            <a href="#문의" className="hover:opacity-70 transition-opacity">질문 응대</a>
            {/* <a href="#사장님-화면" className="hover:opacity-70 transition-opacity">사장님 화면</a> */}
            <a href="#요금" className="hover:opacity-70 transition-opacity">요금</a>
            <a href="#자주-묻는-질문" className="hover:opacity-70 transition-opacity">자주 묻는 질문</a>
          </nav>
          <div className="flex items-center gap-3 md:gap-4">
            <a href="/login" className={`text-[14px] font-medium transition-colors duration-300 ${dark ? "text-white/85 hover:text-white" : "text-[#3d3d3d] hover:text-[#141414]"}`}>로그인</a>
            <a
              href={SIGNUP}
              className={`inline-flex items-center h-9 md:h-10 px-4 md:px-5 rounded-full text-[13px] md:text-[14px] font-semibold whitespace-nowrap transition-colors duration-300 ${dark ? "bg-white text-[#141414] hover:bg-[#f1f1ef]" : "bg-[#4d4540] text-white hover:bg-[#3f3834]"}`}
            >
              무료로 시작하기
            </a>
          </div>
        </div>
      </header>
    </div>
  );
}

const EASE = "cubic-bezier(.32,.72,0,1)";

function Screens() {
  const [active, setActive] = useState(0);
  const s = SCREENS[active];
  return (
    <section id="사장님-화면" className="scroll-mt-20 mx-auto max-w-6xl px-5 md:px-10 pt-28 md:pt-40">
      <SectionHead
        title={<>상담 앞뒤의 일도<br className="hidden md:block" /> 한곳에서 정리돼요</>}
        desc="상담이 끝나면 예약 관리, 알림, 결제까지 그대로 이어져요."
      />

      <div role="tablist" aria-label="사장님 화면" className="mt-7 md:mt-8 flex md:justify-center gap-1.5 overflow-x-auto no-scrollbar -mx-5 px-5 md:mx-0 md:px-0">
        {SCREENS.map((item, i) => {
          const on = i === active;
          return (
            <button
              key={item.title}
              role="tab"
              aria-selected={on}
              onClick={() => setActive(i)}
              className={`shrink-0 h-11 rounded-full px-5 text-[15px] font-semibold whitespace-nowrap transition-colors duration-300 ${on ? "bg-[#4d4540] text-white" : "text-[#6b6b6b] hover:bg-[#f4f1ec] hover:text-[#141414]"}`}
            >
              {item.title}
            </button>
          );
        })}
      </div>

      {/* 화면 — 탭마다 실제 화면 조각을 조합(PARTS)해 겹쳐 두고 서로 스며들듯 바꾼다. 박스 없이 페이지 위에 떠 있게 */}
      <div role="tabpanel" aria-label={s.title} className="relative mt-5 md:mt-6 pt-2 md:p-12">
        <div className="relative hidden md:block aspect-[1921/1013]">
          {SCREENS.map((item, i) => (
            <Parts key={item.title} title={item.title} on={i === active} />
          ))}
        </div>
        <div className="relative md:hidden mx-auto w-full max-w-[400px] aspect-[4/5]">
          {SCREENS.map((item, i) => (
            <Parts key={item.title} title={item.title} on={i === active} mobile />
          ))}
        </div>
        <p key={s.title} className="mt-4 md:absolute md:mt-0 md:inset-x-0 md:bottom-0 text-center text-[15px] md:text-[17px] font-medium leading-[1.5] text-[#4d4540] break-keep lp-fade">
          {s.desc}
        </p>
      </div>
    </section>
  );
}

// 탭 화면을 실제 화면에서 따로 캡처한 조각으로 겹쳐 조합한다 (public/landing/parts) — 위치·크기는 박스 기준 %
// 큰 화면(screen)은 가운데, 조각(pieces)은 그 위에 떠 있게. 비율은 캡처 이미지 픽셀 크기 그대로
// 모바일은 휴대폰 화면(mscreen, 390×780 캡처)을 가운데 두고 같은 조각을 양옆에 걸쳐 놓는다 — 위치는 mcls (작아서 안 읽히는 조각은 hidden)
type Piece = { src: string; alt: string; ratio: string; cls: string; mcls: string; shadow?: "drop" | "box" };
const PARTS: Record<string, { screen: { src: string; alt: string }; mscreen: string; pieces: Piece[] }> = {
  메뉴: {
    screen: { src: "/landing/parts/menu-screen.webp", alt: "메뉴 화면" },
    mscreen: "/landing/parts/menu-screen-m.webp",
    pieces: [{ src: "/landing/parts/menu-filter.webp", alt: "메뉴 필터 창", ratio: "850/980", cls: "left-[77%] top-[24%] w-[21%]", mcls: "left-[56%] top-[30%] w-[44%]", shadow: "drop" }],
  },
  "예약 관리": {
    screen: { src: "/landing/parts/reservation-screen.webp", alt: "예약 관리 화면" },
    mscreen: "/landing/parts/reservation-screen-m.webp",
    pieces: [
      { src: "/landing/parts/reservation-add.webp", alt: "예약 추가 창", ratio: "1024/1440", cls: "left-[73%] top-[16%] w-[27%]", mcls: "left-[48%] top-[16%] w-[52%]", shadow: "drop" },
    ],
  },
  // 예약 관리 화면 그대로 + 손님에게 간 확정 알림톡 (카드는 예전 소개 이미지 문구로 따로 그려 캡처)
  "카카오 알림": {
    screen: { src: "/landing/parts/reservation-screen.webp", alt: "예약 관리 화면" },
    mscreen: "/landing/parts/reservation-screen-m.webp",
    pieces: [{ src: "/landing/parts/kakao-confirm.webp", alt: "예약 확정 알림톡", ratio: "792/1461", cls: "left-[75%] top-[12%] w-[21%]", mcls: "left-[58%] top-[24%] w-[40%]", shadow: "drop" }],
  },
  // 네이버 메일(왼쪽) → 예약 관리에 자동 추가(가운데, N 표시 예약) → 확인 전 알림(오른쪽 위, 네이버 알림만)
  // 메일 카드는 따로 그려 캡처, 알림 창은 링크결제 줄을 빼고 캡처, 화면은 종 숫자를 알림 창과 같은 3으로
  "네이버 예약 연동": {
    screen: { src: "/landing/parts/naver-screen.webp", alt: "예약 관리 화면" },
    mscreen: "/landing/parts/naver-screen-m.webp",
    pieces: [
      { src: "/landing/parts/naver-mail.webp", alt: "네이버 예약 확정 메일", ratio: "792/810", cls: "left-[8%] top-[32%] w-[22%]", mcls: "left-0 top-[54%] w-[46%]", shadow: "drop" },
      { src: "/landing/parts/naver-bell.webp", alt: "네이버 예약 알림 창", ratio: "1140/741", cls: "left-[64%] top-[7%] w-[27%]", mcls: "left-[44%] top-[6%] w-[56%]", shadow: "drop" },
    ],
  },
  // 뒤 화면은 미결제 예약 상세를 펼친 예약 관리 → 결제 링크 생성 창 → 결제되면 사장님께 가는 알림톡
  // 알림톡 카드는 링크결제 완료 알림톡 항목(고객·상품유형·수령방법·수령일시·금액)으로 따로 그려 캡처
  링크결제: {
    screen: { src: "/landing/parts/paylink-screen.webp", alt: "미결제 예약 상세를 연 예약 관리 화면" },
    mscreen: "/landing/parts/paylink-screen-m.webp",
    pieces: [
      { src: "/landing/parts/paylink-modal.webp", alt: "결제 링크 생성 창", ratio: "768/604", cls: "left-[8%] top-[40%] w-[26%]", mcls: "left-0 top-[64%] w-[52%]", shadow: "drop" },
      { src: "/landing/parts/paylink-alimtalk.webp", alt: "링크결제 완료 알림톡", ratio: "792/1140", cls: "left-[75%] top-[6%] w-[21%]", mcls: "left-[60%] top-[4%] w-[40%]", shadow: "drop" },
    ],
  },
  // 통계 화면 + 어떤 경로(유입 채널별 매출)·어떤 상품(베스트셀러)에서 주문이 나오는지 — 카드는 폭을 좁혀 캡처
  "매출 분석": {
    screen: { src: "/landing/parts/stats-screen.webp", alt: "통계 화면" },
    mscreen: "/landing/parts/stats-screen-m.webp",
    pieces: [
      { src: "/landing/parts/stats-best.webp", alt: "베스트셀러 Top 5", ratio: "1260/939", cls: "left-[7%] top-[50%] w-[28%]", mcls: "left-0 top-[60%] w-[54%]", shadow: "drop" },
      { src: "/landing/parts/stats-inflow.webp", alt: "유입 채널별 매출", ratio: "1380/1560", cls: "left-[66%] top-[9%] w-[30%]", mcls: "left-[50%] top-[10%] w-[50%]", shadow: "drop" },
    ],
  },
};

function Parts({ title, on, mobile }: { title: string; on: boolean; mobile?: boolean }) {
  const p = PARTS[title];
  return (
    <div aria-hidden={!on} className="absolute inset-0" style={fade(on)}>
      {mobile ? (
        <div className="absolute left-[18%] top-0 w-[64%] aspect-[390/700] overflow-hidden rounded-[22px] ring-1 ring-black/5 shadow-[0_30px_60px_-24px_rgba(40,30,20,.45)]">
          <Image src={p.mscreen} alt={on ? p.screen.alt : ""} fill sizes="260px" className="object-cover object-top" />
        </div>
      ) : (
        <div className="absolute left-[13%] -top-[2%] w-[74%] aspect-[16/11] overflow-hidden rounded-[14px] ring-1 ring-black/5 shadow-[0_40px_80px_-30px_rgba(40,30,20,.45)]">
          <Image src={p.screen.src} alt={on ? p.screen.alt : ""} fill sizes="(min-width:1024px) 760px, 74vw" className="object-cover" />
        </div>
      )}
      {p.pieces.map((pc) => (
        <div
          key={pc.src}
          className={`absolute ${mobile ? pc.mcls : pc.cls} ${pc.shadow === "box" ? "overflow-hidden rounded-[12px] ring-1 ring-black/5 shadow-[0_30px_60px_-20px_rgba(40,30,20,.4)]" : ""}`}
          style={{ aspectRatio: pc.ratio }}
        >
          <Image
            src={pc.src}
            alt={on ? pc.alt : ""}
            fill
            sizes="(min-width:1024px) 420px, 38vw"
            className={`object-contain ${pc.shadow === "drop" ? "rounded-[10px] drop-shadow-[0_24px_40px_rgba(40,30,20,.3)]" : ""}`}
          />
        </div>
      ))}
    </div>
  );
}

// 나가는 화면은 빨리 사라지고, 들어오는 화면은 살짝 늦게 올라오며 나타난다
function fade(on: boolean): CSSProperties {
  return {
    opacity: on ? 1 : 0,
    transform: on ? "none" : "translateY(10px) scale(.99)",
    transition: on ? `opacity 420ms ease 140ms, transform 640ms ${EASE} 140ms` : "opacity 160ms ease, transform 0ms linear 160ms",
  };
}

const TRY_PATHS = [
  {
    href: "/preview/customer",
    title: "손님 화면",
    desc: "가게 페이지에서 상담하고 맞춤 주문부터 결제까지",
    points: ["메뉴", "맞춤 주문 상담", "장바구니 · 결제"],
    img: "/preview/cover-customer.webp",
    alt: "손님이 보는 메뉴 화면",
  },
  {
    href: "/preview/owner",
    title: "사장님 화면",
    desc: "접수된 예약을 확인하고 매출과 정산까지 한눈에",
    points: ["예약 확정 · 상태 관리", "통계 · 유입 분석", "정산"],
    img: "/preview/cover-owner.webp",
    alt: "사장님이 쓰는 예약 관리 화면",
  },
];

function TryIt({ ref }: { ref: React.Ref<HTMLElement> }) {
  return (
    <section ref={ref} className="mx-auto max-w-6xl px-5 md:px-10 pt-28 md:pt-40">
      <div id="try" className="scroll-mt-24 lp-grain relative overflow-hidden rounded-[28px] md:rounded-[36px] px-4 pt-12 pb-10 md:px-12 md:pt-16 md:pb-14 text-white" style={{ background: G.dark }}>
        <div className="relative mx-auto max-w-2xl text-center">
          <h2 className="text-[clamp(1.6rem,3.4vw,2.6rem)] font-bold leading-[1.3] tracking-[-0.03em] break-keep text-balance">가입 전에 직접 체험해 보세요</h2>
          <p className="mx-auto mt-3 md:mt-4 max-w-[40ch] text-[15px] md:text-[17px] leading-[1.7] text-white/65 break-keep text-balance">
            <Phrases text="실제 화면 그대로|단계별 설명과 함께 보여 드려요." />
            <br /> 어떤 화면부터 볼까요?
          </p>
        </div>

        <div className="relative mt-9 md:mt-12 grid gap-4 md:grid-cols-2 md:gap-6">
          {TRY_PATHS.map((p) => (
            <a
              key={p.href}
              href={p.href}
              className="group relative flex flex-col overflow-hidden rounded-[20px] md:rounded-[26px] border border-white/12 bg-white/[.06] transition-[transform,background-color] duration-300 hover:-translate-y-1 hover:bg-white/[.09]"
              style={{ transitionTimingFunction: EASE_OUT }}
            >
              <div className="px-6 pt-6 md:px-8 md:pt-8">
                <h3 className="text-[22px] md:text-[26px] font-bold tracking-[-0.02em]">{p.title}</h3>
                <p className="mt-1.5 md:mt-2 text-[14px] md:text-[15px] leading-[1.55] text-white/60 break-keep">{p.desc}</p>
                <ul className="mt-4 flex flex-wrap gap-1.5">
                  {p.points.map((pt) => (
                    <li key={pt} className="rounded-full bg-white/[.08] px-2.5 py-1 text-[12px] text-white/75">{pt}</li>
                  ))}
                </ul>
              </div>

              {/* 휴대폰 화면 — 아래쪽은 카드 밖으로 잘림 */}
              <div className="relative mt-6 md:mt-7 h-[250px] md:h-[300px] flex justify-center">
                <div
                  className="absolute top-0 w-[190px] md:w-[230px] overflow-hidden rounded-t-[18px] md:rounded-t-[20px] transition-transform duration-500 group-hover:-translate-y-2"
                  style={{ border: "5px solid #2a2019", borderBottom: "none", boxShadow: "0 24px 60px rgba(0,0,0,.45)", transitionTimingFunction: EASE_OUT }}
                >
                  <Image src={p.img} alt={p.alt} width={391} height={686} sizes="(min-width: 768px) 230px, 190px" className="block h-auto w-full" />
                </div>
                <div className="pointer-events-none absolute inset-x-0 bottom-0 h-16 md:h-20" style={{ background: "linear-gradient(to bottom, transparent, rgba(31,24,19,.9))" }} />
              </div>

              <span className="absolute right-4 bottom-4 md:right-6 md:bottom-6 z-10 inline-flex items-center gap-1.5 rounded-full bg-white px-4 py-2.5 text-[14px] font-semibold text-[#141414] transition-[gap] group-hover:gap-2.5">
                둘러보기 <span aria-hidden>→</span>
              </span>
            </a>
          ))}
        </div>

        <div className="relative mt-10 md:mt-12 flex flex-col items-center text-center">
          <a href={SIGNUP} className="lp-btn-white">
            30일 무료로 시작하기
          </a>
          <p className="mt-4 text-[13px] md:text-[14px] text-white/60 break-keep">카드 등록 없이 바로 시작할 수 있어요.</p>
        </div>
      </div>
    </section>
  );
}

function Pricing() {
  const [cycle, setCycle] = useState<"annual" | "monthly">("annual");
  const price = cycle === "annual" ? PLAN_PRICES.annual : PLAN_PRICES.monthly;
  return (
    // 요금 — 화면 너비 전체를 짙은 갈색 띠로, 가운데 흰 요금 카드
    <section id="요금" className="lp-grain relative scroll-mt-16 mt-28 md:mt-40 overflow-hidden" style={{ background: G.dark }}>
      <div className="relative mx-auto max-w-6xl px-5 md:px-10 py-24 md:py-32">
      <SectionHead dark title={<span className="text-[clamp(2rem,4vw,3.1rem)]">첫 30일은 무료로 써 보세요</span>} desc={<Phrases text={"카드 등록 없이 가입만 하면\n30일 동안|모든 기능을 이용할 수 있어요."} />} />

      <div className="mx-auto mt-8 md:mt-10 max-w-[460px] rounded-[28px] bg-white p-7 md:p-10 shadow-[0_40px_80px_-30px_rgba(0,0,0,.6)]">
        <div className="flex justify-center">
          <div className="inline-flex rounded-full p-1" style={{ background: SURFACE }} role="radiogroup" aria-label="결제 주기">
            {(["annual", "monthly"] as const).map((c) => (
              <button
                key={c}
                role="radio"
                aria-checked={cycle === c}
                onClick={() => setCycle(c)}
                className={`h-10 px-5 rounded-full text-[14px] font-semibold transition-colors ${cycle === c ? "bg-[#4d4540] text-white" : "text-[#8c8c8c] hover:text-[#141414]"}`}
              >
                {c === "annual" ? `연간 · ${ANNUAL_DISCOUNT_RATE}% 할인` : "월간"}
              </button>
            ))}
          </div>
        </div>
        <div className="mt-8 flex items-end justify-center gap-1.5">
          <span className="text-[3.25rem] font-bold leading-none tracking-[-0.045em] tabular-nums">₩{price.toLocaleString()}</span>
          <span className="mb-1.5 text-[16px] text-[#8c8c8c]">/ 월</span>
        </div>
        <p className="mt-2 h-5 text-center text-[13px] text-[#8c8c8c]">
          {cycle === "annual" ? `연 ₩${PLAN_PRICES.annualTotal.toLocaleString()} 일괄 결제` : "매달 결제, 언제든 해지"}
        </p>
        <ul className="mt-8 space-y-3">
          {PLAN_FEATURES.map((f) => ({ ...f, text: f.highlight ? "결제 수수료 0원 (기본 카드 수수료 제외)" : f.text })).map((f) => (
            <li key={f.text} className="flex items-start gap-2.5 text-[15px] break-keep">
              <svg className="mt-[3px] h-4 w-4 shrink-0 text-[#4d4540]" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2.2} aria-hidden>
                <path strokeLinecap="round" strokeLinejoin="round" d="M5 13l4 4L19 7" />
              </svg>
              <span className={f.highlight ? "text-[#141414] font-medium" : "text-[#333]"}>{f.text}</span>
            </li>
          ))}
        </ul>
        <a href={SIGNUP} className="lp-btn-ink mt-9 w-full justify-center">30일 무료로 시작하기</a>
        <p className="mt-3 text-center text-[12px] text-[#9a9a9a]">카드 수수료는 정책에 따라 변경될 수 있습니다.</p>
      </div>
      </div>
    </section>
  );
}

function Faq() {
  // 랜딩 질문 순서 — 상담 → 시작하기 → 예약·알림 → 메뉴 → 정산·비용 (목록에 없는 공용 질문은 안 보임)
  const ORDER = [
    "손님이 Flo.Aide와 상담하면 엉뚱하게 답하지 않나요?",
    "앱을 설치해야 하나요?",
    "이미 쓰고 있는 예약 채널과 어떻게 같이 쓰나요?",
    "누구나 플로에이드에서 꽃을 판매할 수 있나요?",
    "플로에이드에서 네이버 예약도 같이 확인할 수 있나요?",
    "손님에게 가는 알림톡은 어떤 내용으로 가나요?",
    "메뉴에 가격을 표시하지 않을 수 있나요?",
    "결제한 돈은 언제 들어오나요?",
    "월 구독료 외 따로 나가는 비용이 없나요?",
  ];
  // 예전 소개 페이지(LandingClient)의 공용 질문 중 쓰는 것만 옮겨 옴
  const all = [
    { q: "앱을 설치해야 하나요?", a: "아니요. 가게 링크를 공유하면 고객은 앱 설치 없이 바로 메뉴를 볼 수 있습니다. 관리자도 웹 브라우저만 있으면 어디서든 접속할 수 있습니다." },
    { q: "누구나 플로에이드에서 꽃을 판매할 수 있나요?", a: "사업자 등록이 되어 있는 사장님만 판매가 가능합니다. 맞춤 주문 기능을 통해 꽃을 판매하시려면 사업자 등록증과 통장 사본 등의 서류를 제출해 주셔야 합니다." },
    { q: "플로에이드에서 네이버 예약도 같이 확인할 수 있나요?", a: "네. 네이버 스마트플레이스에 한 번 연결하면 네이버 예약이 확정되거나 손님이 취소할 때 예약 관리에 자동으로 반영됩니다. (Flo.Aide는 네이버(주)와 제휴 관계가 아니며 네이버 스마트플레이스의 이메일 알림 기능을 이용합니다.)" },
    { q: "메뉴에 가격을 표시하지 않을 수 있나요?", a: "네. 상품을 추가할 때 가격을 입력하지 않으면 가격이 표시되지 않습니다." },
    // 주문 상담은 사장님 설정 안에서 정해진 순서로 묻는 흐름, AI는 주문 외 문의(Inquiry)에만
    {
      q: "손님이 Flo.Aide와 상담하면 엉뚱하게 답하지 않나요?",
      a: "주문 상담은 사장님이 설정한 상품 형태·예산·옵션 안에서 정해진 순서대로 묻기 때문에 설정에 없는 상품이나 가격을 안내하지 않습니다. 주문 외 문의는 AI가 매장 정보와 사장님이 저장해 둔 답변만 근거로 답하고 근거가 없는 답변은 지어내지 않고 사장님께 전달합니다.",
    },
    {
      q: "이미 쓰고 있는 예약 채널과 어떻게 같이 쓰나요?",
      a: "지금 쓰는 채널은 그대로 두고 상담이 필요한 곳에 매장 링크만 남겨 두시면 됩니다. 인스타그램 프로필, 카카오톡 채널, 네이버 플레이스 소개나 DM 답장에 링크를 걸어 두면 손님이 가게 페이지에서 상담과 주문을 마치고 사장님은 정리된 주문서만 받으시면 됩니다. 다른 채널로 받은 예약도 예약 관리에 직접 추가해 한곳에서 확인할 수 있습니다.",
    },
    // 알림톡은 Flo.Aide 채널 하나(solapi PFID)로 보내고, 본문에 매장명·전화번호·주소가 들어간다
    {
      q: "손님에게 가는 알림톡은 어떤 내용으로 가나요?",
      a: "예약이 확정되면 매장 이름·전화번호·주소와 예약 정보(상품, 수령 방법·일시, 금액)가 담긴 알림톡이 손님에게 자동으로 발송됩니다. 사장님이 적어 둔 안내 사항도 함께 담기고 손님은 [주문 확인하기] 버튼으로 주문 내역을 바로 볼 수 있습니다. 예약이 취소되거나 사장님이 문의에 답변하셨을 때도 손님에게 알림톡이 발송됩니다. 알림톡은 Flo.Aide 카카오톡 채널에서 발송되어 사장님이 채널을 따로 만들지 않아도 됩니다.",
    },
    // 정산 탭 안내(SettlementTab)와 같은 기준
    {
      q: "결제한 돈은 언제 들어오나요?",
      a: "정산은 매주 수요일에 진행됩니다(공휴일이면 다음 영업일). 결제일로부터 영업일 기준 4일이 지나고 예약 상태가 '픽업/배송완료'인 예약 건이 정산 대상이며 기본 카드 수수료를 뺀 금액이 등록한 계좌로 입금됩니다.",
    },
    {
      q: "월 구독료 외 따로 나가는 비용이 없나요?",
      a: `없습니다. 맞춤 주문 상담·예약 관리·링크결제·통계·카카오 알림톡 발송까지 모든 기능이 구독료에 포함되어 있습니다. Flo.Aide는 결제 수수료를 따로 받지 않으며 손님이 카드로 결제할 때 기본 카드 수수료 ${PLATFORM_FEE_PERCENT_LABEL}(부가세 별도)만 발생합니다. 카드 수수료는 추후 정책에 따라 변동될 수 있습니다.`,
    },
  ];
  const list = ORDER.flatMap((q) => all.filter((f) => f.q === q));
  return (
    <section id="자주-묻는-질문" className="scroll-mt-20 mx-auto max-w-6xl px-5 md:px-10 py-28 md:py-40">
      <SectionHead title="자주 묻는 질문" />
      <div className="mx-auto mt-8 md:mt-10 max-w-3xl border-t border-[#ebebe8]">
        {list.map((f) => (
          <details key={f.q} className="group border-b border-[#ebebe8]">
            <summary className="flex cursor-pointer list-none items-center justify-between gap-6 py-6 text-[16px] md:text-[17px] font-semibold break-keep [&::-webkit-details-marker]:hidden">
              {f.q}
              <svg className="h-5 w-5 shrink-0 text-[#9a9a9a] transition-transform duration-300 group-open:rotate-45" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.8} aria-hidden>
                <path strokeLinecap="round" d="M12 5v14M5 12h14" />
              </svg>
            </summary>
            <p className="pb-6 pr-8 text-[15px] leading-[1.75] text-[#6b6b6b] break-keep">{f.a}</p>
          </details>
        ))}
      </div>
    </section>
  );
}

function Footer() {
  return (
    <footer className="border-t border-[#ebebe8] pb-24 md:pb-0">
      <div className="mx-auto max-w-6xl px-5 md:px-10 py-8">
        <div className="flex flex-col md:flex-row justify-between md:items-center gap-4 mb-6">
          <div className="flex items-center gap-3">
            <Image src="/logo-light.png" alt="Flo.Aide" width={64} height={22} className="object-contain" />
            <span className="text-[12px] text-[#9a9a9a]">© 2026 말랑 스튜디오. All rights reserved.</span>
          </div>
          <div className="flex flex-wrap gap-x-6 gap-y-2">
            <a href="/terms" className="text-[12px] text-[#8c8c8c] hover:text-[#141414] transition-colors">이용약관</a>
            <a href="/privacy" className="text-[12px] text-[#8c8c8c] hover:text-[#141414] transition-colors">개인정보처리방침</a>
            <a href="/refund/subscription" className="text-[12px] text-[#8c8c8c] hover:text-[#141414] transition-colors">구독 환불정책</a>
            <a href="/refund" className="text-[12px] text-[#8c8c8c] hover:text-[#141414] transition-colors">주문 환불정책</a>
          </div>
        </div>
        <div className="text-[11px] text-[#9a9a9a] leading-relaxed space-y-0.5 border-t border-[#ebebe8] pt-5 break-keep">
          <p>상호명: 말랑 스튜디오 &nbsp;|&nbsp; 대표자: 최경재 &nbsp;|&nbsp; 사업자등록번호: 698-15-00460</p>
          <p>사업장 주소: 서울특별시 관악구 남부순환로 168나길 14-2 &nbsp;|&nbsp; 전화: 0507-1371-6290 &nbsp;|&nbsp; 이메일: contact@flo-aide.com</p>
        </div>
      </div>
    </footer>
  );
}
