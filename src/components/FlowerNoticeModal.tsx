"use client";

import { useEffect, useState } from "react";

/** 꽃·색상 지정 조건 — 색 맞춤 최소 금액 · 받는 날 며칠 전까지 예약해야 하는지 (매장 설정) */
export interface ColorRule {
  minPrice: number;
  leadDays: number;
}

interface Props {
  onConfirm: () => void;
  onClose: () => void;
  /** 찾아본 사진 주문 — 원하는 구성이 어려우면 취소될 수 있다는 안내를 함께 (한 번에 보여준다) */
  photoOrder?: boolean;
  /** 상품 주문 안내 (상품 상세 · 장바구니) — 분위기에 맞춘다는 기본 안내 + 색감까지 맞추는 조건 카드 + 3초 뒤 확인 */
  orderGuide?: boolean;
  /** 색감까지 맞추는 조건 (orderGuide에서만, 없으면 카드 없음) */
  colorRule?: ColorRule | null;
}

/** 꽃·색상 지정 조건 안내 — 금액·일수 중 정해 둔 것만 (둘 다 없으면 null) */
export function ColorRuleNote({ rule, className = "" }: { rule: ColorRule | null | undefined; className?: string }) {
  if (!rule) return null;
  const price = rule.minPrice > 0 ? `${rule.minPrice.toLocaleString("ko-KR")}원 이상` : null;
  const days = rule.leadDays > 0 ? `${rule.leadDays}일 전` : null;
  if (!price && !days) return null;
  const rows: [string, string][] = [
    ...(price ? [["주문 금액", price] as [string, string]] : []),
    ...(days ? [["예약", `필요하신 날 ${days}까지`] as [string, string]] : []),
  ];
  return (
    // 작은 안내 카드 — 색 동그라미 세 개(꽃 색 팔레트)와 제목, 아래에 조건을 표처럼
    <div className={`rounded-2xl border border-beige-200 bg-beige-100/60 px-4 py-3.5 ${className}`}>
      <div className="flex items-center gap-2.5">
        <span aria-hidden className="flex -space-x-1.5 shrink-0">
          {["#f472b6", "#facc15", "#a78bfa"].map((c) => (
            <span key={c} className="w-3.5 h-3.5 rounded-full ring-2 ring-white" style={{ backgroundColor: c }} />
          ))}
        </span>
        <p className="font-semibold text-gold-600">희망 색상이 있을 경우</p>
      </div>
      <dl className="mt-2.5 pt-2.5 border-t border-dashed border-beige-200 space-y-1">
        {rows.map(([k, v]) => (
          <div key={k} className="flex items-baseline justify-between gap-3">
            <dt className="text-gray-500 shrink-0">{k}</dt>
            <dd className="font-semibold text-gray-900 text-right break-keep">{v}</dd>
          </div>
        ))}
      </dl>
    </div>
  );
}

/**
 * 확인했습니다 — 안내를 읽도록 처음 몇 초는 누를 수 없다
 * 회색 버튼에 '꼭 읽어주세요 · 3초'가 1초씩 줄고, 버튼 안에 진행 막대가 왼쪽부터 찬다. 다 차면 금색 '확인했습니다'
 */
export function CountdownConfirmButton({ onClick, seconds = 3, className = "" }: { onClick: () => void; seconds?: number; className?: string }) {
  const [left, setLeft] = useState(seconds);
  useEffect(() => {
    if (left <= 0) return;
    const t = setTimeout(() => setLeft((l) => l - 1), 1000);
    return () => clearTimeout(t);
  }, [left]);
  const locked = left > 0;
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={locked}
      aria-live="polite"
      className={`relative w-full overflow-hidden font-medium transition-colors ${
        locked ? "bg-gray-200 text-gray-500 cursor-not-allowed" : "bg-gold-500 text-white hover:bg-gold-600"
      } ${className}`}
    >
      <style>{`@keyframes confirm-fill { from { width: 0; } to { width: 100%; } }`}</style>
      {locked && (
        <span
          aria-hidden
          className="absolute inset-y-0 left-0 bg-gray-300"
          style={{ animation: `confirm-fill ${seconds}s linear forwards` }}
        />
      )}
      <span className="relative">{locked ? `꼭 읽어주세요 · ${left}초` : "확인했습니다"}</span>
    </button>
  );
}

// eslint-disable-next-line @typescript-eslint/no-unused-vars -- colorRule: 색감 카드를 숨겨 둔 동안 쓰지 않는다
export default function FlowerNoticeModal({ onConfirm, onClose, photoOrder = false, orderGuide = false, colorRule = null }: Props) {
  useEffect(() => {
    document.body.style.overflow = "hidden";
    return () => { document.body.style.overflow = ""; };
  }, []);

  return (
    <div
      className="fixed inset-0 z-60 flex items-center justify-center p-4 bg-black/50"
      onClick={onClose}
    >
      <div
        className="bg-white rounded-3xl shadow-xl w-full max-w-[400px] px-5 py-6 md:px-6 md:py-7 space-y-5"
        onClick={(e) => e.stopPropagation()}
      >
        {orderGuide ? (
          // 상품 주문 — 위 안내는 다른 주문과 같다 (아래에 색감 조건 카드 · 3초 뒤 확인)
          <div className="text-[16px] md:text-[17px] text-gray-700 leading-[1.75] text-center break-keep">
            <p>생화는 계절과 입고 상황이 매번 다르기 때문에</p>
            <p>사진과 똑같은 구성으로 제작이 어렵습니다.</p>
            <p>이미지를 참고해 비슷한 분위기로 준비해 드릴게요.</p>
          </div>
        ) : photoOrder ? (
          // 사진 주문 — 안내가 두 가지라 줄머리 표시(-)로 나눠 보여준다
          <ul className="space-y-3 text-[16px] md:text-[17px] text-gray-700 leading-[1.75] break-keep">
            <li className="flex gap-2">
              <span className="shrink-0 text-gold-500">-</span>
              <span>생화는 계절과 입고 상황이 매번 다르기 때문에 사진과 똑같은 구성으로 제작이 어렵습니다. 이미지를 참고해 비슷한 분위기로 준비해 드릴게요.</span>
            </li>
            <li className="flex gap-2">
              <span className="shrink-0 text-gold-500">-</span>
              <span>원하시는 구성으로 제작이 어려운 경우 예약이 취소될 수 있어요.</span>
            </li>
          </ul>
        ) : (
          <div className="text-[16px] md:text-[17px] text-gray-700 leading-[1.75] text-center break-keep">
            <p>생화는 계절과 입고 상황이 매번 다르기 때문에</p>
            <p>사진과 똑같은 구성으로 제작이 어렵습니다.</p>
            <p>이미지를 참고해 비슷한 분위기로 준비해 드릴게요.</p>
          </div>
        )}
        {orderGuide ? (
          <>
            {/* '희망 색감이 있을 경우' 카드 — 지금은 숨겨 둠. 다시 보이게 하려면 아래 주석을 푼다 (colorRule은 상세·장바구니에서 계속 넘겨받는다) */}
            {/* <ColorRuleNote rule={colorRule} className="text-[15px] md:text-[16px] text-gray-700 leading-[1.7]" /> */}
            {/* 처음 3초는 누를 수 없다 — 안내를 읽고 넘어가도록 */}
            <CountdownConfirmButton onClick={onConfirm} className="py-4 rounded-2xl text-base md:text-[17px]" />
          </>
        ) : (
          <button
            type="button"
            onClick={onConfirm}
            className="w-full bg-gold-500 text-white py-4 rounded-2xl font-medium text-base md:text-[17px] hover:bg-gold-600 transition-colors"
          >
            확인했습니다
          </button>
        )}
      </div>
    </div>
  );
}
