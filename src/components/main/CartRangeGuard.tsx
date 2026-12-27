"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import type { CartItem } from "@/hooks/useCart";
import { combineRanges, rangePhrase, type ReceiveRange } from "@/lib/seasonReceive";

type GuardState =
  | { kind: "notice"; range: ReceiveRange; mixed: boolean }
  | { kind: "conflict"; cartRange: ReceiveRange | null | undefined; newRange: ReceiveRange };

/**
 * 장바구니에 담기 전 시즌 받는 날 확인 — 상품 카드·상품 상세가 함께 쓴다.
 * - 함께 받을 수 있는 날이 없으면 담지 않고 '따로 주문해 주세요' 창
 * - 받는 날이 정해지면(시즌 상품을 담았거나 시즌 상품이 있는 장바구니에 담음) 짧은 안내를 잠깐 띄운다
 * 장바구니에 담긴 상품의 받는 날은 담을 때 함께 넣어 둔 값으로 본다 (주문 마지막 단계·서버는 지금 설정으로 다시 확인한다)
 */
export function useCartRangeGuard(slug: string, items: CartItem[]) {
  const router = useRouter();
  const [state, setState] = useState<GuardState | null>(null);

  // 안내는 잠깐만
  useEffect(() => {
    if (state?.kind !== "notice") return;
    const t = setTimeout(() => setState(null), 3500);
    return () => clearTimeout(t);
  }, [state]);

  /** 담아도 되면 true (안내가 필요하면 함께 띄운다), 함께 받을 날이 없으면 false */
  const check = (newRange: ReceiveRange | undefined): boolean => {
    const cartRanges = items.map((i) => i.receive_range);
    const combined = combineRanges([...cartRanges, newRange]);
    if (combined === null) {
      setState({ kind: "conflict", cartRange: combineRanges(cartRanges), newRange: newRange! });
      return false;
    }
    if (combined) setState({ kind: "notice", range: combined, mixed: items.some((i) => !i.receive_range) || !newRange });
    return true;
  };

  // 화면 안에 그대로 그린다 (fixed) — 매장 색(테마 변수)이 페이지 최상단 요소에 걸려 있어 body 로 옮기면 색이 빠진다
  const element = !state
    ? null
    : state.kind === "notice" ? (
            <div className="fixed inset-x-0 bottom-6 z-60 flex justify-center px-4 pointer-events-none">
              <p role="status" className="max-w-sm px-4 py-3 rounded-2xl bg-gray-900/90 text-white text-sm text-center leading-relaxed break-keep shadow-lg">
                {state.mixed ? `시즌 상품이 함께 있어 ${rangePhrase(state.range)} 받을 수 있어요` : `시즌 상품이라 ${rangePhrase(state.range)} 받을 수 있어요`}
              </p>
            </div>
          ) : (
            <div className="fixed inset-0 z-60 flex items-center justify-center p-4 bg-black/40" onClick={(e) => { e.stopPropagation(); setState(null); }}>
              <div role="dialog" aria-label="함께 주문할 수 없어요" className="bg-white rounded-2xl shadow-xl w-full max-w-sm p-6 space-y-4" onClick={(e) => e.stopPropagation()}>
                <div className="space-y-1.5">
                  <p className="text-base font-semibold text-gray-900">받는 날이 달라 함께 주문할 수 없어요</p>
                  <p className="text-sm text-gray-500 leading-relaxed break-keep">
                    {state.cartRange ? `장바구니의 시즌 상품은 ${rangePhrase(state.cartRange)}, ` : ""}
                    이 상품은 {rangePhrase(state.newRange)} 받을 수 있어요. 따로 주문해 주세요.
                  </p>
                </div>
                <div className="flex gap-2">
                  <button
                    type="button"
                    onClick={() => { setState(null); router.push(`/${slug}/cart`); }}
                    className="flex-1 py-3 rounded-xl border border-gray-200 text-sm font-medium text-gray-700 hover:border-gray-300 transition-colors"
                  >
                    장바구니 보기
                  </button>
                  <button
                    type="button"
                    onClick={() => setState(null)}
                    className="flex-1 py-3 rounded-xl bg-gold-500 text-white text-sm font-medium hover:bg-gold-600 transition-colors"
                  >
                    닫기
                  </button>
                </div>
              </div>
            </div>
          );

  return { check, element };
}
