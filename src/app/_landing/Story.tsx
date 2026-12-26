"use client";

import Image from "next/image";
import SectionHead, { Phrases } from "./SectionHead";
import { G, SURFACE } from "./theme";
import { useInView, usePhases } from "./hooks";

// 새 랜딩 — 《무기가 되는 스토리》(StoryBrand) 흐름 중 글 섹션들 (상담 데모·요금·질문은 NewLanding 의 원래 섹션)
// 주인공 = 꽃집 사장님, Flo.Aide = 조력자. 악당은 손님이 아니라 '끝없이 반복되는 질문' (손님을 나쁘게 쓰지 않는다)
// 없는 수치·수상·로고는 쓰지 않는다

const SIGNUP = "/signup";

/** 알림 옆 빨간 숫자 — 글꼴 숫자가 살짝 위에 앉아 있어 0.6px 내려 가운데로 (줄 높이·위치 반올림과 무관하게 transform 으로) */
function Count({ n }: { n: number }) {
  return (
    <span className="flex h-5 min-w-5 items-center justify-center rounded-full bg-[#a34d5f] px-1.5 text-[11px] font-bold leading-none tabular-nums">
      <span className="translate-y-[0.6px]">{n}</span>
    </span>
  );
}

// 2. 난관 — 화면 너비 가득 모래색 띠로 '첫 장'을 나눈다
// 두 장면은 같은 순간이 아니라 원인 → 결과: 휴대폰 상담이 길어져(원인) → 그사이 예약 꽃을 못 만들어, 새로 온 손님을 받지 못한다(결과)
// 손님을 나쁘게 그리지 않는다 — 상담 손님도 새 손님도 평범한 손님, 문제는 길어지는 상담에 묶인 시간
// 외적 문제(상담에 시간) → 내적 문제(받을 수 있던 손님을 놓침) → 철학적 문제(맨 아래 한 줄)
// 이름·질문·시각은 예시. 특정 메신저 로고·아이콘과 닮은 모양은 쓰지 않는다 — 알림 아이콘은 손님 프로필 사진(꽃 사진)을 넣은 둥근 네모
// 손님은 세 명뿐인데, 한두 명이 길게 이어서 묻는다 — 사람마다 알림 한 장(쌓인 메시지 수 표시), 위에서부터 하나씩 생긴다 (움직임은 생길 때뿐)
const PINGS = [
  // bg: 기본 프로필(사람 실루엣) 배경색 — 사람마다 색만 다르게
  { name: "박지은", text: "혹시 확인하셨어요?", n: 5, bg: "#c99a9a" },
  { name: "이하늘", text: "메시지 카드도 가능한가요?", n: 3, bg: "#93ab9c" },
  { name: "최민준", text: "주차 가능한가요?", n: 1, bg: "#98a6bf" },
];
// 단계: 1~3 상담 알림 하나씩 → 5 못 만든 예약 → 6 새 손님 → 7 돌려보냄 → 8 맺는 말
const PROBLEM_TIMES = [300, 1000, 1700, 2700, 3600, 4500, 5400];
const P_RESERVE = PINGS.length + 1;
const P_WALKIN = PINGS.length + 2;
const P_DECLINE = PINGS.length + 3;
const P_CLOSING = PINGS.length + 4;

export function Problem() {
  const [ref, seen] = useInView<HTMLDivElement>(0.35, { rootMargin: "0px 0px -15% 0px" });
  const phase = usePhases(seen, PROBLEM_TIMES);
  const pings = Math.min(phase, PINGS.length);

  return (
    <section id="공감" className="lp-grain relative overflow-hidden" style={{ background: SURFACE }}>
      <div className="relative mx-auto max-w-6xl px-5 md:px-10 py-24 md:py-36">
        <div className="mx-auto max-w-3xl text-center">
          <h2 className="text-[clamp(1.85rem,8.3vw,2.3rem)] md:text-[clamp(2.3rem,4.6vw,3.6rem)] font-bold leading-[1.22] tracking-[-0.04em] break-keep text-balance">
            <span className="whitespace-nowrap">상담에 쓴 시간만큼</span>
            <br /> <span className="whitespace-nowrap">손님을 놓친 날</span>
          </h2>
          <p className="mx-auto mt-4 md:mt-5 max-w-[44ch] text-[17px] md:text-[19px] leading-[1.8] text-[#6b6b6b] break-keep text-pretty">
            <Phrases text={"손님 질문에 하나하나 답하다 보면\n정작 가게에 들어온 손님이나|급한 주문은 놓치게 되죠."} />
          </p>
        </div>

        {/* 원인(휴대폰 상담) → 결과(가게) 두 장면 */}
        <div ref={ref} className="mt-12 md:mt-16">
          <div className="grid gap-6 md:grid-cols-2">
            {/* 휴대폰에서는 — 잠금 화면에 상담 알림이 하나씩 생긴다 */}
            <div>
              <p className="mb-3 pl-1 text-[15px] md:text-[16px] font-bold text-[#4d4540]">점심부터 이어진 상담</p>
              <div className="lp-grain relative h-[400px] md:h-[420px] overflow-hidden rounded-[28px] md:rounded-[32px] px-4 pt-6 md:px-7 md:pt-8 text-white" style={{ background: G.dark }}>
                <div className="relative text-center">
                  <p className="text-[13px] leading-5 text-white/60">12월 24일 목요일</p>
                  <p className="text-[44px] md:text-[60px] font-semibold leading-none tracking-[-0.03em] tabular-nums">2:50</p>
                  <p className={`mt-3 inline-flex h-7 items-center rounded-full bg-[#a34d5f] px-3 text-[12px] md:text-[13px] font-semibold leading-none tabular-nums transition-opacity duration-300 ${pings > 0 ? "opacity-100" : "opacity-0"}`}>
                    읽지 않은 메시지 {PINGS.slice(0, pings).reduce((sum, m) => sum + m.n, 0)}
                  </p>
                </div>
                <ul className="relative mt-5 space-y-2">
                  {PINGS.slice(0, pings).map((t) => (
                    <li key={t.name} className="lp-in flex items-start gap-3 rounded-[18px] bg-white/[.13] px-3.5 py-3 ring-1 ring-white/10 backdrop-blur-md">
                      <span aria-hidden className="mt-0.5 h-9 w-9 shrink-0 overflow-hidden rounded-[11px] ring-1 ring-white/15" style={{ backgroundColor: t.bg }}>
                        {/* 기본 프로필 실루엣: 머리 + 어깨 */}
                        <svg viewBox="0 0 36 36" className="h-full w-full" fill="rgba(255,255,255,.88)">
                          <circle cx="18" cy="14" r="6.5" />
                          <path d="M5 37c0-7.5 5.8-13 13-13s13 5.5 13 13z" />
                        </svg>
                      </span>
                      <span className="min-w-0 flex-1">
                        <span className="flex items-center justify-between gap-2">
                          <span className="text-[14px] leading-5 font-semibold">{t.name}</span>
                          <span className="flex shrink-0 items-center gap-1.5">
                            <span className="text-[11px] leading-5 text-white/50">지금</span>
                            {t.n > 1 && <Count n={t.n} />}
                          </span>
                        </span>
                        <span className="block truncate text-[14px] md:text-[15px] leading-[22px] text-white/85">{t.text}</span>
                      </span>
                    </li>
                  ))}
                </ul>
              </div>
            </div>

            {/* 그사이 가게에서는 — 상담에 쓴 시간 때문에 생긴 일 */}
            <div>
              <p className="mb-3 pl-1 text-[15px] md:text-[16px] font-bold text-[#4d4540]">그사이 가게에서는</p>
              {/* 휴대폰(왼쪽)과 구분되게 실제 가게 사진 위에 종이 메모·말풍선 — 앱 화면처럼 보이지 않게 */}
              <div className="relative flex h-[410px] md:h-[420px] flex-col overflow-hidden rounded-[28px] md:rounded-[32px] bg-[#2a211c] px-5 py-6 md:px-8 md:py-8 shadow-[0_30px_60px_-36px_rgba(60,40,20,.35)]">
                {/* 사진: Pexels 무료 사진 (pexels.com/photo/37309559) — Pexels 라이선스는 출처 표시 없이 사용 가능 */}
                <Image src="/landing/problem-shop.webp" alt="" fill sizes="(min-width:768px) 540px, 100vw" className="object-cover object-[50%_60%]" />
                <div className="absolute inset-0" style={{ background: "linear-gradient(180deg, rgba(28,20,15,.30) 0%, rgba(28,20,15,.45) 50%, rgba(28,20,15,.78) 100%)" }} />

                <div className="relative flex flex-1 flex-col">
                  {/* 예약 꽃다발 — 작업대에 붙여 둔 종이 메모 */}
                  {phase >= P_RESERVE && (
                    <div className="lp-in self-center mt-10 md:mt-12">
                      <div className="relative rounded-[6px] bg-[#fbf6ec] px-4 pt-4 pb-3.5 shadow-[0_10px_24px_-10px_rgba(0,0,0,.55)]">
                        <span aria-hidden className="absolute -top-2 left-1/2 h-4 w-14 -translate-x-1/2 bg-[#e9dcc4]/90" />
                        <span className="flex items-center gap-2.5">
                          <span className="text-[15px] md:text-[16px] leading-6 font-bold text-[#2b2420]">3시 픽업 예약 꽃다발</span>
                          <span className="rounded-full border border-[#a34d5f]/40 px-2 text-[12px] leading-5 font-bold tabular-nums text-[#a34d5f]">10분 남음</span>
                        </span>
                        <span className="mt-0.5 block text-[13px] leading-5 text-[#7a7068] break-keep">상담하느라 아직 못 만들었어요</span>
                      </div>
                    </div>
                  )}

                  {/* 새 손님 — 매장에 들어와 건네는 말 */}
                  {phase >= P_WALKIN && (
                    <div className="lp-in mt-6 self-start max-w-[86%]">
                      <span className="mb-1 block pl-1 text-[12px] leading-5 font-semibold text-white/85 [text-shadow:0_1px_6px_rgba(0,0,0,.5)]">새 손님이 들어왔어요</span>
                      <span className="block rounded-[18px] rounded-tl-[6px] bg-white px-4 py-2.5 text-[14px] md:text-[15px] leading-[22px] text-[#2b2420] break-keep shadow-[0_10px_24px_-12px_rgba(0,0,0,.5)]">
                        지금 꽃다발 하나 만들어 주실 수 있어요?
                      </span>
                    </div>
                  )}

                  {/* 사장님 대답 */}
                  {phase >= P_DECLINE && (
                    <div className="lp-in mt-3 self-end max-w-[86%] text-right">
                      <span className="block rounded-[18px] rounded-tr-[6px] bg-[#a34d5f] px-4 py-2.5 text-left text-[14px] md:text-[15px] leading-[22px] font-semibold text-white break-keep shadow-[0_10px_24px_-12px_rgba(0,0,0,.5)]">
                        죄송해요, 지금은 어려워요
                      </span>
                      <span className="mt-1 block pr-1 text-[12px] leading-5 text-white/85 break-keep [text-shadow:0_1px_6px_rgba(0,0,0,.5)]">예약 꽃부터 만들어야 해서 돌려보냈어요</span>
                    </div>
                  )}

                  <p className={`mt-auto text-center text-[14px] md:text-[15px] text-white/90 break-keep [text-shadow:0_1px_8px_rgba(0,0,0,.5)] transition-opacity duration-700 ${phase >= P_CLOSING ? "opacity-100" : "opacity-0"}`}>
                    상담에 쓴 시간만큼, 받을 수 있던 손님을 놓쳐요.
                  </p>
                </div>
              </div>
            </div>
          </div>
        </div>

        {/* 철학적 문제 — 장을 닫는 한 줄 */}
        <p className="mx-auto mt-16 md:mt-24 max-w-[24ch] text-center text-[clamp(1.5rem,3.4vw,2.4rem)] font-bold leading-[1.4] tracking-[-0.035em] text-[#141414] break-keep text-balance">
          꽃집 사장님은 상담원이 아니라 <span className="text-[#a34d5f]">플로리스트</span>여야 하는데 말이에요.
        </p>
      </div>
    </section>
  );
}

// 2. 권위 — 사장님 후기 카드 한 장 (손님 한마디는 카드 안에 작게)
// 지금은 안 씀 — 후기가 한 명(만든 사람의 아내)뿐이라 뺐다. 다른 사장님 후기가 모이면 NewLanding 에 <Proof /> 를 다시 넣는다
export function Proof() {
  return (
    <section id="후기" className="scroll-mt-20 mx-auto max-w-6xl px-5 md:px-10 pt-28 md:pt-40">
      <div className="mx-auto max-w-4xl">
        {/* 사장님 후기 */}
        <figure className="lp-grain relative overflow-hidden rounded-[28px] md:rounded-[32px] px-7 py-9 md:px-14 md:py-14" style={{ background: G.sand }}>
          <span aria-hidden className="font-serif text-[64px] md:text-[80px] leading-[.6] text-[#a34d5f]/45">&ldquo;</span>
          <blockquote className="relative mt-4 text-[19px] md:text-[23px] font-semibold leading-[1.65] tracking-[-0.025em] text-[#141414] break-keep text-pretty">
            예전엔 꽃을 만지다가도 카톡이 울리면 손을 닦고 답장부터 했어요. 지금은 자주 묻는 질문은 플로에이드가 대신 답하고, 저는 완성된 주문서만 확인해요. 급한 주문이 와도 이제는 받을 수 있어요.
          </blockquote>
          <figcaption className="relative mt-8 md:mt-10">
            <p className="text-[16px] md:text-[17px] font-bold text-[#141414]">
              라포즈 플레르 사장님 <span className="font-normal text-[#8a7d70]">· 3년째 혼자 꽃집 운영</span>
            </p>
            <p className="mt-1 text-[14px] md:text-[15px] text-[#8a7d70]">플로에이드를 만든 사람의 아내예요.</p>
          </figcaption>
          {/* 손님 한마디 — 작게 */}
          <div className="relative mt-8 md:mt-10">
            <div className="flex items-start gap-3 rounded-[18px] bg-white/70 px-4 py-3.5 md:px-5">
              <span className="mt-0.5 shrink-0 rounded-full bg-[#4d4540] px-2 py-0.5 text-[11px] font-semibold text-white">손님 한마디</span>
              <p className="text-[14px] md:text-[15px] leading-[1.55] text-[#4d4540] break-keep">&ldquo;카톡으로 묻지 않아도 주문이 끝나서 편했어요.&rdquo;</p>
            </div>
          </div>
        </figure>
      </div>
    </section>
  );
}

// 4. 계획 — 약속(한 달 무료·우리 가게답게)은 세 단계 설명 안에, 대신 세팅은 세 단계 아래 한 줄로
const STEPS = [
  { title: "회원 가입하기", desc: "가입하면 바로 쓸 수 있어요.\n첫 달은 무료예요." },
  { title: "가게 링크 설정하기", desc: "우리 가게만의 링크 주소를 정하고 메뉴\u2060·\u2060가격\u2060·\u2060예약 시간 등을 입력하면 끝이에요." }, // \u2060: 가운뎃점 앞뒤로 줄이 안 끊기게
  { title: "카톡·인스타에 링크 걸기", desc: "손님은 가게 페이지에서 상담받고\n사장님은 완성된 주문서만 확인해요." },
];

export function Plan() {
  return (
    <section id="시작하기" className="scroll-mt-20 mx-auto max-w-6xl px-5 md:px-10 pt-28 md:pt-40">
      <div className="mx-auto max-w-3xl text-center">
        <h2 className="text-[clamp(1.75rem,3.4vw,2.6rem)] font-bold leading-[1.3] tracking-[-0.03em] break-keep">
          <span className="whitespace-nowrap">상담은 플로에이드가</span>
          <br /> <span className="whitespace-nowrap">꽃은 사장님이</span>
        </h2>
        <p className="mt-3 md:mt-4 text-[16px] md:text-[17px] leading-[1.7] text-[#6b6b6b]">시작은 세 단계면 충분해요.</p>
      </div>
      <ol className="mt-8 md:mt-10 grid gap-3 md:grid-cols-3 md:gap-5">
        {STEPS.map((s, i) => (
          <li key={s.title} className="relative overflow-hidden rounded-[24px] md:rounded-[28px] px-6 py-7 md:px-8 md:py-9 ring-1 ring-[#e6dccb]" style={{ background: AFTER_BG }}>
            <span className="relative flex h-9 w-9 items-center justify-center rounded-full bg-[#4d4540] text-[15px] font-bold text-white tabular-nums">{i + 1}</span>
            <p className="relative mt-5 text-[19px] md:text-[21px] font-bold tracking-[-0.025em] break-keep">{s.title}</p>
            <p className="relative mt-2 text-[15px] md:text-[16px] leading-[1.65] text-[#6b6b6b] break-keep whitespace-pre-line">{s.desc}</p>
          </li>
        ))}
      </ol>
      <p className="mt-6 md:mt-8 text-center text-[15px] md:text-[16px] leading-[1.65] text-[#6b6b6b] break-keep">
        설정이 어려우시면 걱정 마세요. <span className="whitespace-nowrap font-semibold text-[#4d4540]">저희가 대신 세팅해 드려요.</span>
      </p>
    </section>
  );
}

// 6·7. 성공·실패 — 실패 질문 → 성공 제목 → 전후 비교 (같은 상황을 한 줄에 나란히)
// 데스크톱: 전 카드 | 후 카드 두 열, 줄마다 같은 상황이 마주 보게 한 그리드에 배치(카드 배경은 열 전체에 깐다)
// 모바일: 전 카드(네 줄) → 후 카드(네 줄) 묶음으로 쌓는다
const ROWS: { before: string; after: string; big?: boolean }[] = [
  { before: "끝이 없는 상담, 여기저기 흩어진 주문 내역", after: "알아서 끝나는 상담, 확인만 하면 되는 주문서" },
  { before: "주문을 빠뜨릴까 불안하고 마음은 늘 조급해요", after: "주문이 정리돼 있어 안심되고 마음에 여유가 생겨요" },
  { before: "꽃을 만지다가도 손님 놓칠까 봐 얼른 답장부터 해요", after: "꽃을 만지는 동안 답장은 플로에이드가 대신해요" },
  { before: "하루 대부분은 상담원", after: "하루 종일 온전히 플로리스트", big: true },
];
// Tailwind 는 클래스 이름을 그대로 찾아야 해서 줄 번호별로 적어 둔다 (1줄은 카드 밖 머리)
const ROW_START = ["md:row-start-2", "md:row-start-3", "md:row-start-4", "md:row-start-5"];
const BEFORE_BG = "#efeeec";
const AFTER_BG = "linear-gradient(165deg, #fbf7f0 0%, #f1e8da 100%)";

// 전·후 이름 앞 기호 — 전은 흐린 동그라미 안 ?, 후는 갈색 동그라미 안 ✓
function Mark({ after }: { after?: boolean }) {
  return after ? (
    <span aria-hidden className="inline-flex h-[1.15em] w-[1.15em] shrink-0 items-center justify-center rounded-full bg-[#4d4540]">
      <svg viewBox="0 0 12 12" className="h-[62%] w-[62%]" fill="none" stroke="#fff" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round"><path d="M2.5 6.2l2.3 2.3 4.7-4.9" /></svg>
    </span>
  ) : (
    <span aria-hidden className="inline-flex h-[1.15em] w-[1.15em] shrink-0 items-center justify-center rounded-full bg-[#dcdad6]">
      <span className="text-[0.72em] font-extrabold leading-none text-[#8f8b86]">?</span>
    </span>
  );
}

// 데스크톱 후 카드의 한 줄 — 전 카드 줄과 같은 높이로 마주 보게 그리드에 놓는다
function Cell({ row, text, big }: { row: number; text: string; big?: boolean }) {
  const first = row === 0;
  const last = row === ROWS.length - 1;
  return (
    <div className={`relative hidden md:block md:col-start-2 md:z-[2] md:pl-6 md:pr-10 lg:pl-8 lg:pr-12 ${ROW_START[row]} ${first ? "md:pt-4" : ""} ${last ? "md:pb-4" : ""}`}>
      <p
        className={`break-keep text-pretty text-center py-6 text-[#2b2b2b] ${first ? "" : "border-t border-[#e6dccb]"} ${
          big ? "text-[30px] lg:text-[34px] font-bold leading-[1.35] tracking-[-0.035em] text-balance text-[#4d4540]" : "text-[18px] lg:text-[20px] leading-[1.55]"
        }`}
      >
        {text}
      </p>
    </div>
  );
}

// 모바일 — 전 카드(네 줄 묶음) 다음에 후 카드(네 줄 묶음)
function MobileGroup({ after }: { after?: boolean }) {
  return (
    <div>
      <p className={`mb-3 flex items-center justify-center gap-1.5 text-[16px] font-bold ${after ? "text-[#4d4540]" : "text-[#9a9894]"}`}><Mark after={after} />{after ? "플로에이드를 만난 후" : "플로에이드를 만나기 전"}</p>
      <div className={`rounded-[24px] px-5 py-1 ${after ? "ring-1 ring-[#e6dccb] shadow-[0_24px_48px_-30px_rgba(110,85,55,.4)]" : ""}`} style={{ background: after ? AFTER_BG : BEFORE_BG }}>
        {ROWS.map((r, i) => (
          <p
            key={r.before}
            className={`break-keep text-pretty text-center py-5 ${i ? `border-t ${after ? "border-[#e6dccb]" : "border-[#e2e0dc]"}` : ""} ${
              r.big
                ? `text-[22px] font-bold leading-[1.35] tracking-[-0.035em] text-balance ${after ? "text-[#4d4540]" : "text-[#9a9894]"}`
                : `text-[16px] leading-[1.55] ${after ? "text-[#2b2b2b]" : "text-[#9a9894]"}`
            }`}
          >
            {after ? r.after : r.before}
          </p>
        ))}
      </div>
    </div>
  );
}

export function BeforeAfter() {
  return (
    <section id="하루" className="scroll-mt-20 mx-auto max-w-6xl px-5 md:px-10 pt-28 md:pt-40">
      {/* 다른 섹션과 같은 틀 — 6. 성공(큰 제목) → 7. 실패(지금 그대로라면, 회색 설명) → 바로 아래 '전' 칸으로 이어진다 */}
      <SectionHead
        title={<><span className="whitespace-nowrap">출근해서 마감할 때까지</span><br /> <span className="whitespace-nowrap">휴대폰보다 꽃과 손님을</span> <br className="md:hidden" /><span className="whitespace-nowrap">더 오래 보는 하루</span></>}
        desc={<><span className="whitespace-nowrap">오늘도 상담에 묶여 손님을 놓치고,</span> <span className="whitespace-nowrap">주문 내역을 다시 찾아보고,</span><br /> <span className="whitespace-nowrap">꽃보다 휴대폰을</span> <span className="whitespace-nowrap">더 오래 붙잡고 계신가요?</span></>}
      />
      {/* 데스크톱 — 후 카드를 더 넓게 + 위아래로 조금 더 크게, 전 카드 오른쪽을 살짝 덮는다 */}
      <div className="mx-auto hidden md:mt-16 md:grid max-w-[1072px] md:grid-cols-[1fr_1.22fr] md:gap-x-0 md:gap-y-0">
        {/* 데스크톱 — 전 카드는 후 카드와 줄을 맞추지 않고 제 내용 크기대로 한 상자, 후 카드와 세로 가운데 */}
        <div className="relative hidden md:block md:col-start-1 md:[grid-row:2/6] md:self-center rounded-[28px] py-3 md:pl-8 md:pr-12" style={{ background: BEFORE_BG }}>
          {/* 이름은 상자 바로 위 12px — 후 카드 이름과 같은 간격 */}
          <p className="absolute inset-x-0 bottom-full mb-3 md:pl-8 md:pr-12 flex items-center justify-center gap-2 text-[17px] lg:text-[19px] font-bold text-[#9a9894]"><Mark />플로에이드를 만나기 전</p>
          {ROWS.map((r, i) => (
            <p
              key={r.before}
              className={`break-keep text-pretty text-center py-5 text-[#9a9894] ${i ? "border-t border-[#e2e0dc]" : ""} ${
                r.big ? "text-[22px] lg:text-[24px] font-bold leading-[1.35] tracking-[-0.035em] text-balance" : "text-[16px] lg:text-[17px] xl:text-[18px] leading-[1.55]"
              }`}
            >
              {r.before}
            </p>
          ))}
        </div>
        {/* 데스크톱 후 카드 배경 — 열 전체(네 줄). 머리(전·후 이름)는 카드 밖 위에 */}
        <div aria-hidden className="hidden md:block md:col-start-2 md:[grid-row:2/6] md:z-[1] md:-my-4 md:-ml-6 rounded-[32px] ring-1 ring-[#e6dccb] shadow-[0_30px_60px_-34px_rgba(110,85,55,.4)]" style={{ background: AFTER_BG }} />
        {/* 후 카드가 위로 16px 더 올라와 있어서, 그 위 12px 띄운 자리에 이름 */}
        <p className="relative hidden md:flex md:col-start-2 md:row-start-1 md:pl-6 md:pr-10 lg:pl-8 lg:pr-12 pb-7 items-center justify-center gap-2 text-[17px] lg:text-[19px] font-bold text-[#4d4540]"><Mark after />플로에이드를 만난 후</p>
        {ROWS.map((r, i) => <Cell key={i} row={i} text={r.after} big={r.big} />)}
      </div>
      {/* 모바일 — 전을 먼저 한 묶음으로 다 보여 주고, 후를 따로 한 묶음으로 */}
      <div className="mt-8 flex flex-col gap-8 md:hidden">
        <MobileGroup />
        <MobileGroup after />
      </div>
    </section>
  );
}

// 마무리 한 줄 + 행동 촉구(시작하기) — 꽃집에서 작업하는 플로리스트 사진 위에
export function Finale({ ref }: { ref?: React.Ref<HTMLElement> }) {
  return (
    <section ref={ref} className="relative overflow-hidden bg-[#f1eeee] px-5 md:px-10 py-16 md:py-20 text-center text-white">
      {/* 사장님이 찍은 꽃 사진(밝고 흐린 분홍)을 화면 폭 가득 — 히어로처럼 */}
      <Image src="/landing/finale.webp" alt="" fill sizes="100vw" className="object-cover object-[50%_60%] brightness-[1.22]" />
      {/* 사진은 밝게 두고, 글 뒤만 살짝 어둡게 */}
      <div className="absolute inset-0" style={{ background: "radial-gradient(50% 45% at 50% 48%, rgba(43,30,26,.14) 0%, rgba(43,30,26,0) 100%)" }} />
      <div className="relative mx-auto max-w-2xl">
        <h2 className="text-[clamp(1.95rem,4.2vw,2.95rem)] font-light leading-[1.2] tracking-[-0.03em] break-keep [text-shadow:0_2px_20px_rgba(40,20,20,.45)]">
          <span className="whitespace-nowrap">상담은 Flo.Aide에게 맡기고</span>
          <br /> <span className="whitespace-nowrap">사장님은 눈앞의 꽃과</span>
          <br /> <span className="whitespace-nowrap">손님에게만 집중하세요</span>
        </h2>
        <div className="mt-5 md:mt-7 flex flex-col items-center gap-3">
          <a href={SIGNUP} className="lp-btn-white group justify-center gap-2 min-h-[44px]! px-6! text-[14px]! md:min-h-[54px]! md:px-8! md:text-[16px]!">
            30일 무료로 시작하기
            <span aria-hidden className="transition-transform group-hover:translate-x-0.5">→</span>
          </a>
          <span className="text-[13px] text-white/85 [text-shadow:0_1px_8px_rgba(40,20,20,.35)]">카드 등록 없이 바로 시작</span>
        </div>
      </div>
    </section>
  );
}
