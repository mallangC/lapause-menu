// 예약이 어디서 들어왔는지(채널) 작은 로고 — 예약 목록의 예약자 이름 왼쪽
// Flo.Aide · 네이버 · 카카오 · 워크인. 채널이 없거나 모르는 값이면 아무것도 그리지 않는다
// 실제 화면(ReservationsTab)과 미리보기(PreviewReservationsTab)가 함께 쓴다

const BOX = "inline-flex items-center justify-center w-4 h-4 rounded-[4px] shrink-0 align-middle overflow-hidden";

export default function ChannelLogo({ channel, muted = false, className = "" }: {
  channel?: string | null;
  /** 취소된 예약 — 흐리게 */
  muted?: boolean;
  className?: string;
}) {
  const dim = muted ? "opacity-40 grayscale" : "";
  const common = { title: `${channel} 주문`, "aria-label": `${channel} 주문`, role: "img" as const };
  switch (channel) {
    case "Flo.Aide":
      return (
        <span {...common} className={`${BOX} ${dim} ${className}`}>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src="/logo_small.png" alt="" className="w-full h-full object-cover" />
        </span>
      );
    case "네이버":
      return (
        <span {...common} className={`${BOX} bg-[#03C75A] ${dim} ${className}`}>
          <svg viewBox="0 0 16 16" className="w-2.5 h-2.5" aria-hidden>
            <path fill="#fff" d="M10.85 8.56 4.97 0H0v16h5.15V7.44L11.03 16H16V0h-5.15z" />
          </svg>
        </span>
      );
    case "카카오":
      return (
        <span {...common} className={`${BOX} bg-[#FEE500] ${dim} ${className}`}>
          <svg viewBox="0 0 24 24" className="w-3 h-3" aria-hidden>
            <path fill="#3C1E1E" d="M12 3C6.48 3 2 6.53 2 10.88c0 2.8 1.86 5.27 4.66 6.66l-.95 3.48c-.08.3.26.54.52.37l4.15-2.75c.53.06 1.07.1 1.62.1 5.52 0 10-3.53 10-7.86S17.52 3 12 3Z" />
          </svg>
        </span>
      );
    case "인스타":
      // 인스타그램 — 보라~주황 그라데이션 바탕에 흰 카메라 테두리
      return (
        <span {...common} className={`${BOX} ${dim} ${className}`} style={{ background: "linear-gradient(45deg,#FEDA75 0%,#FA7E1E 25%,#D62976 55%,#962FBF 80%,#4F5BD5 100%)" }}>
          <svg viewBox="0 0 24 24" className="w-3 h-3" fill="none" stroke="#fff" strokeWidth={2.4} aria-hidden>
            <rect x="3.5" y="3.5" width="17" height="17" rx="5" />
            <circle cx="12" cy="12" r="4" />
            <circle cx="17.3" cy="6.7" r="0.6" fill="#fff" stroke="none" />
          </svg>
        </span>
      );
    case "당근":
      // 당근 — 주황 바탕에 흰 당근
      return (
        <span {...common} className={`${BOX} bg-[#FF6F0F] ${dim} ${className}`}>
          <svg viewBox="0 0 24 24" className="w-3 h-3" aria-hidden>
            <path fill="#fff" d="M14.6 9.4c-1.6-1.6-4.1-1.5-5.6.2L3.2 19.1c-.6.9.4 1.9 1.3 1.3l9.5-5.8c1.7-1.5 1.8-4 .2-5.6l.4.4Z" />
            <path fill="#fff" d="M15.2 8.8c.3-1.9 1.4-3.6 3.2-4.6.3-.2.7 0 .7.4-.1 1.4-.6 2.6-1.5 3.6 1-.2 2.1-.1 3.1.4.4.2.4.6.1.9-1.3 1.2-3.1 1.6-4.8 1.1l-.8-1.8Z" />
          </svg>
        </span>
      );
    case "워크인":
      return (
        // 워크인 — 바탕 없이 가게 아이콘만, 다른 로고 상자 크기만큼 (픽업 완료 등 색 있는 줄 위에서 회색 상자가 어색해서)
        <span {...common} className={`${BOX} text-gray-500 ${dim} ${className}`}>
          <svg viewBox="1.5 1.5 21 21" className="w-4 h-4" fill="none" stroke="currentColor" strokeWidth={1.9} aria-hidden>
            <path strokeLinecap="round" strokeLinejoin="round" d="M13.5 21v-7.5a.75.75 0 0 1 .75-.75h3a.75.75 0 0 1 .75.75V21m-4.5 0H2.36m11.14 0H18m0 0h3.64m-1.39 0V9.35m-16.5 11.65V9.35m0 0a3 3 0 0 0 3.75-.62 3 3 0 0 0 4.5 0 3 3 0 0 0 4.5 0 3 3 0 0 0 3.75.62m-16.5 0a3 3 0 0 1-.62-4.72L4.96 3.43A1.5 1.5 0 0 1 6.02 3h11.96c.4 0 .78.16 1.06.44l1.19 1.19a3 3 0 0 1-.62 4.72" />
          </svg>
        </span>
      );
    default:
      return null;
  }
}
