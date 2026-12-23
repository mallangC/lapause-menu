import { Fragment } from "react";

// 문구를 '|' 로 나눈 덩어리 안에서는 줄이 안 바뀌게 — 줄바꿈은 덩어리 사이(뜻이 끊기는 곳)에서만 일어난다
// '\n' 은 문장 끝에서 항상 줄을 바꾼다
export function Phrases({ text }: { text: string }) {
  return text.split("\n").map((line, l) => (
    <Fragment key={l}>
      {l > 0 && <br />}
      {line.split("|").map((t, i) => (
        <Fragment key={i}>
          {i > 0 && " "}
          <span className="whitespace-nowrap">{t}</span>
        </Fragment>
      ))}
    </Fragment>
  ));
}

// 새 랜딩 섹션 머리 — 가운데 정렬: 큰 제목 → 회색 설명 (모든 섹션이 같은 틀)
// dark: 짙은 배경 위(요금 섹션 등) — 제목 흰색, 설명 옅은 흰색
export default function SectionHead({ eyebrow, title, desc, dark }: { eyebrow?: string; title: React.ReactNode; desc?: React.ReactNode; dark?: boolean }) {
  return (
    <div className="mx-auto max-w-3xl text-center">
      {eyebrow && <p className="text-[15px] font-semibold text-[#a34d5f]">{eyebrow}</p>}
      <h2 className={`mt-3 text-[clamp(1.75rem,3.4vw,2.6rem)] font-bold leading-[1.3] tracking-[-0.03em] break-keep text-balance ${dark ? "text-white" : ""}`}>{title}</h2>
      {desc && <p className={`mx-auto mt-3 md:mt-4 max-w-[48ch] text-[16px] md:text-[17px] leading-[1.7] ${dark ? "text-white/65" : "text-[#6b6b6b]"} break-keep text-balance`}>{desc}</p>}
    </div>
  );
}
