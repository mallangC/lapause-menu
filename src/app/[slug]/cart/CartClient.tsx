"use client";

import { discountAmount } from "@/lib/discount";
import { cartLineKey } from "@/lib/productOptions";
import PriceTag from "@/components/PriceTag";
import { MESSAGE_CARD_PLACEHOLDER, MessageCardCount } from "@/components/order/MessageCardSuggest";
import { MESSAGE_CARD_MAX } from "@/lib/constants";
import { useState, useEffect } from "react";
import StoreImage from "@/components/StoreImage";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import StoreHeader from "@/components/main/StoreHeader";
import { useCart } from "@/hooks/useCart";
import FlowerNoticeModal, { type ColorRule } from "@/components/FlowerNoticeModal";
import { combineRanges, rangePhrase, type ReceiveRange } from "@/lib/seasonReceive";

interface CartClientProps {
  slug: string;
  companyName: string;
  logoImage: string | null;
  themeVars: Record<string, string>;
  consultEnabled: boolean;
  shoppingBagEnabled: boolean;
  shoppingBagPrice: number;
  preservativeEnabled: boolean;
  preservativePrice: number;
  messageCardEnabled: boolean;
  messageCardPrice: number;
  /** 생화 안내 팝업의 색감 조건 (색을 고르지 않는 매장은 null) */
  colorRule?: ColorRule | null;
  /** 색을 고르지 않는 상품 id (시즌·바로 구매) */
  noColorProductIds?: string[];
  /** 시즌 받는 날 { 상품 id: 범위 } — 지금 설정 (선택한 상품이 함께 받을 수 있는 날 안내) */
  receiveRanges?: Record<string, ReceiveRange>;
}

export default function CartClient({
  slug,
  companyName,
  logoImage,
  themeVars,
  consultEnabled,
  shoppingBagEnabled,
  shoppingBagPrice,
  preservativeEnabled,
  preservativePrice,
  messageCardEnabled,
  messageCardPrice,
  colorRule = null,
  noColorProductIds = [],
  receiveRanges = {},
}: CartClientProps) {
  const router = useRouter();
  // ?direct=1 — 상품 상세에서 수량 2개 이상으로 바로 예약하는 화면. 장바구니와 같은 화면·로직을 쓰지만 저장소가 따로라 담아둔 장바구니는 그대로다
  const direct = useSearchParams().get("direct") === "1";
  const { items, checkedItems, removeItem, updateItem, clearCart } = useCart(slug, direct ? "direct" : "cart");
  const [expandedCard, setExpandedCard] = useState<string | null>(null);
  const [noticeOpen, setNoticeOpen] = useState(false);
  const checkoutPath = `/${slug}/cart/checkout${direct ? "?direct=1" : ""}`;
  // 시즌 받는 날 — 선택한 상품이 함께 받을 수 있는 날 (undefined: 제한 없음, null: 겹치는 날 없음 → 주문 막음)
  const pickRange = combineRanges(checkedItems.map((i) => receiveRanges[i.productId]));
  const rangeMixed = !!pickRange && checkedItems.some((i) => !receiveRanges[i.productId]);
  const goCheckout = () => router.push(checkoutPath);
  // 장바구니 다음 화면은 주문서뿐이라 들어오자마자 미리 받아 둔다 (배포 환경에서만 동작)
  useEffect(() => { router.prefetch(checkoutPath); }, [router, checkoutPath]);

  // 할인 합계 — 정가에서 빠진 금액 (선택한 상품 · 수량만큼)
  const totalDiscount = checkedItems.reduce((s, i) => s + discountAmount(i.price, i.original_price) * i.quantity, 0);
  const totalPrice = checkedItems.reduce((sum, item) => {
    let price = item.price * item.quantity;
    if (!item.bag_included) price += shoppingBagPrice * (item.shoppingBagCount ?? 0);
    price += preservativePrice * (item.preservativeCount ?? 0);
    price += messageCardPrice * (item.messageCardCount ?? 0);
    return sum + price;
  }, 0);

  if (items.length === 0) {
    return (
      <div className="min-h-screen bg-beige-100" style={themeVars}>
        <StoreHeader slug={slug} companyName={companyName} logoImage={logoImage} productTypeList={[]} seasonList={[]} consultEnabled={consultEnabled} />
        <div className="flex flex-col items-center justify-center py-32 px-8 text-center gap-4">
          <svg className="w-16 h-16 text-gray-300" fill="none" stroke="currentColor" strokeWidth={1.5} viewBox="0 0 24 24">
            <path strokeLinecap="round" strokeLinejoin="round" d="M2.25 3h1.386c.51 0 .955.343 1.087.835l.383 1.437M7.5 14.25a3 3 0 00-3 3h15.75m-12.75-3h11.218c1.121-2.3 2.1-4.684 2.924-7.138a60.114 60.114 0 00-16.536-1.84M7.5 14.25L5.106 5.272M6 20.25a.75.75 0 11-1.5 0 .75.75 0 011.5 0zm12.75 0a.75.75 0 11-1.5 0 .75.75 0 011.5 0z" />
          </svg>
          <p className="text-gray-400 text-base">{direct ? "예약할 상품이 없습니다" : "장바구니가 비어있습니다"}</p>
          <Link href={`/${slug}/menu`} className="mt-2 px-6 py-2.5 rounded-full bg-gold-500 text-white text-sm font-medium hover:bg-gold-600 transition-colors">
            상품 보러가기
          </Link>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-beige-100" style={themeVars}>
      <StoreHeader slug={slug} companyName={companyName} logoImage={logoImage} productTypeList={[]} seasonList={[]} consultEnabled={consultEnabled} />

      <div className="max-w-lg mx-auto px-4 py-6 pb-36">
        <div className="flex items-center justify-between mb-4">
          <h1 className="text-lg font-semibold text-gray-900">{direct ? "바로 예약하기" : "장바구니"}</h1>
          {!direct && <button onClick={clearCart} className="text-xs text-gray-400 hover:text-gray-600 transition-colors">전체 삭제</button>}
        </div>

        {/* 시즌 받는 날 안내 — 선택한 상품에 받는 날이 정해진 시즌 상품이 있을 때 */}
        {pickRange === null ? (
          <p className="mb-3 px-4 py-3 rounded-2xl bg-red-50 text-sm text-red-500 leading-relaxed break-keep">
            받는 날이 겹치지 않는 시즌 상품이 함께 선택돼 있어요. 하나씩 선택해 따로 주문해 주세요.
          </p>
        ) : pickRange ? (
          <p className="mb-3 px-4 py-3 rounded-2xl bg-white text-sm text-gold-700 leading-relaxed break-keep">
            {rangeMixed ? `시즌 상품이 함께 있어 ${rangePhrase(pickRange)} 받을 수 있어요` : `시즌 상품이라 ${rangePhrase(pickRange)} 받을 수 있어요`}
          </p>
        ) : null}

        <div className="space-y-3">
          {items.map((item) => {
            const isExpanded = expandedCard === cartLineKey(item);
            const itemTotal = item.price * item.quantity
              + (!item.bag_included ? shoppingBagPrice * (item.shoppingBagCount ?? 0) : 0)
              + preservativePrice * (item.preservativeCount ?? 0)
              + messageCardPrice * (item.messageCardCount ?? 0);

            return (
              <div key={cartLineKey(item)} className="bg-white rounded-2xl overflow-hidden">
                {/* 상품 행 */}
                <div className="flex items-center gap-3 px-4 py-4">
                  {/* 체크박스 */}
                  <input
                    type="checkbox"
                    checked={item.checked}
                    onChange={(e) => updateItem(cartLineKey(item), { checked: e.target.checked })}
                    className="w-4 h-4 accent-gold-500 shrink-0"
                  />

                  {/* 이미지 */}
                  {item.image_url ? (
                    <StoreImage thumb src={item.image_url} alt={item.name} width={64} height={64} className="w-16 h-16 rounded-xl object-cover shrink-0" />
                  ) : (
                    <div className="w-16 h-16 rounded-xl bg-gray-100 shrink-0" />
                  )}

                  {/* 정보 */}
                  <div className="flex-1 min-w-0">
                    <p className="text-xs text-gray-400">{item.product_type}</p>
                    <p className="text-sm font-medium text-gray-900 leading-snug">{item.name}</p>
                    {item.optionsLabel && <p className="text-xs text-gray-500 mt-0.5 break-keep">{item.optionsLabel}</p>}
                    {/* 할인 중이면 정가(취소선) · 할인율 · 할인가 (수량만큼) */}
                    <p className="mt-0.5">
                      <PriceTag price={itemTotal} original={item.original_price ? item.original_price * item.quantity : null} size="sm" />
                    </p>
                  </div>

                  {/* 수량 + 삭제 */}
                  <div className="flex flex-col items-end gap-2 shrink-0">
                    <button onClick={() => removeItem(cartLineKey(item))} className="text-gray-300 hover:text-gray-500 transition-colors">
                      <svg className="w-4 h-4" fill="none" stroke="currentColor" strokeWidth={2} viewBox="0 0 24 24">
                        <path strokeLinecap="round" strokeLinejoin="round" d="M6 18L18 6M6 6l12 12" />
                      </svg>
                    </button>
                    <div className="flex items-center gap-2">
                      <button
                        onClick={() => {
                          if (item.quantity > 1) {
                            const newQty = item.quantity - 1;
                            const newCardCount = Math.min(item.messageCardCount ?? 0, newQty);
                            updateItem(cartLineKey(item), {
                              quantity: newQty,
                              shoppingBagCount: Math.min(item.shoppingBagCount ?? 0, newQty),
                              preservativeCount: Math.min(item.preservativeCount ?? 0, newQty),
                              messageCardCount: newCardCount,
                              messageCardContents: (item.messageCardContents ?? []).slice(0, newCardCount),
                            });
                          } else {
                            removeItem(cartLineKey(item));
                          }
                        }}
                        className="w-7 h-7 rounded-full border border-gray-200 flex items-center justify-center text-gray-500 hover:border-gray-400 transition-colors"
                      >
                        <svg className="w-3 h-3" fill="none" stroke="currentColor" strokeWidth={2.5} viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" d="M5 12h14" /></svg>
                      </button>
                      <span className="text-sm font-medium w-5 text-center">{item.quantity}</span>
                      <button
                        onClick={() => updateItem(cartLineKey(item), { quantity: item.quantity + 1 })}
                        className="w-7 h-7 rounded-full border border-gray-200 flex items-center justify-center text-gray-500 hover:border-gray-400 transition-colors"
                      >
                        <svg className="w-3 h-3" fill="none" stroke="currentColor" strokeWidth={2.5} viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" d="M12 5v14m-7-7h14" /></svg>
                      </button>
                    </div>
                  </div>
                </div>

                {/* 옵션 (쇼핑백, 수명연장제, 메시지카드) */}
                {(shoppingBagEnabled || preservativeEnabled || messageCardEnabled || item.bag_included) && (
                  <>
                    <button
                      onClick={() => setExpandedCard(isExpanded ? null : cartLineKey(item))}
                      className="w-full flex items-center justify-between px-4 py-2.5 border-t border-gray-50 text-xs text-gray-400 hover:text-gray-600 transition-colors"
                    >
                      <span>옵션 추가</span>
                      <svg className={`w-3.5 h-3.5 transition-transform ${isExpanded ? "rotate-180" : ""}`} fill="none" stroke="currentColor" strokeWidth={2} viewBox="0 0 24 24">
                        <path strokeLinecap="round" strokeLinejoin="round" d="M19 9l-7 7-7-7" />
                      </svg>
                    </button>

                    {isExpanded && (
                      <div className="px-4 pb-4 space-y-4 border-t border-gray-50 pt-3">
                        {/* 쇼핑백 */}
                        {(shoppingBagEnabled || item.bag_included) && (
                          <div className="flex items-center justify-between">
                            <div>
                              <p className={`text-sm ${item.bag_included ? "text-gray-400" : "text-gray-700"}`}>
                                {item.bag_included ? "쇼핑백 포함 제품" : "쇼핑백"}
                              </p>
                              {!item.bag_included && <p className="text-xs text-gray-400">+{shoppingBagPrice.toLocaleString()}원 / 개</p>}
                            </div>
                            <div className="flex items-center gap-2">
                              <button
                                onClick={() => updateItem(cartLineKey(item), { shoppingBagCount: Math.max(0, (item.shoppingBagCount ?? 0) - 1) })}
                                className="w-7 h-7 rounded-full border border-gray-200 flex items-center justify-center text-gray-500 hover:border-gray-400 transition-colors disabled:opacity-30"
                                disabled={item.bag_included || (item.shoppingBagCount ?? 0) === 0}
                              >
                                <svg className="w-3 h-3" fill="none" stroke="currentColor" strokeWidth={2.5} viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" d="M5 12h14" /></svg>
                              </button>
                              <span className="text-sm font-medium w-4 text-center">{item.shoppingBagCount ?? 0}</span>
                              <button
                                onClick={() => updateItem(cartLineKey(item), { shoppingBagCount: Math.min(item.quantity, (item.shoppingBagCount ?? 0) + 1) })}
                                className="w-7 h-7 rounded-full border border-gray-200 flex items-center justify-center text-gray-500 hover:border-gray-400 transition-colors disabled:opacity-30"
                                disabled={item.bag_included || (item.shoppingBagCount ?? 0) >= item.quantity}
                              >
                                <svg className="w-3 h-3" fill="none" stroke="currentColor" strokeWidth={2.5} viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" d="M12 5v14m-7-7h14" /></svg>
                              </button>
                            </div>
                          </div>
                        )}

                        {/* 생화 수명연장제 — 추가 불가 상품은 안내만 */}
                        {preservativeEnabled && item.preservative_unavailable && (
                          <div>
                            <p className="text-sm text-gray-400">생화 수명연장제 추가 불가 상품</p>
                          </div>
                        )}
                        {preservativeEnabled && !item.preservative_unavailable && (
                          <div className="flex items-center justify-between">
                            <div>
                              <p className="text-sm text-gray-700">생화 수명연장제</p>
                              <p className="text-xs text-gray-400">+{preservativePrice.toLocaleString()}원 / 개</p>
                            </div>
                            <div className="flex items-center gap-2">
                              <button
                                onClick={() => updateItem(cartLineKey(item), { preservativeCount: Math.max(0, (item.preservativeCount ?? 0) - 1) })}
                                className="w-7 h-7 rounded-full border border-gray-200 flex items-center justify-center text-gray-500 hover:border-gray-400 transition-colors disabled:opacity-30"
                                disabled={(item.preservativeCount ?? 0) === 0}
                              >
                                <svg className="w-3 h-3" fill="none" stroke="currentColor" strokeWidth={2.5} viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" d="M5 12h14" /></svg>
                              </button>
                              <span className="text-sm font-medium w-4 text-center">{item.preservativeCount ?? 0}</span>
                              <button
                                onClick={() => updateItem(cartLineKey(item), { preservativeCount: Math.min(item.quantity, (item.preservativeCount ?? 0) + 1) })}
                                className="w-7 h-7 rounded-full border border-gray-200 flex items-center justify-center text-gray-500 hover:border-gray-400 transition-colors disabled:opacity-30"
                                disabled={(item.preservativeCount ?? 0) >= item.quantity}
                              >
                                <svg className="w-3 h-3" fill="none" stroke="currentColor" strokeWidth={2.5} viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" d="M12 5v14m-7-7h14" /></svg>
                              </button>
                            </div>
                          </div>
                        )}

                        {/* 메시지카드 — 추가 불가 상품은 안내만 (쇼핑백 포함 상품과 같은 방식) */}
                        {messageCardEnabled && item.message_card_unavailable && (
                          <div>
                            <p className="text-sm text-gray-400">메시지 카드 추가 불가 상품</p>
                          </div>
                        )}
                        {messageCardEnabled && !item.message_card_unavailable && (
                          <div className="space-y-2">
                            <div className="flex items-center justify-between">
                              <div>
                                <p className="text-sm text-gray-700">메시지 카드</p>
                                <p className="text-xs text-gray-400">+{messageCardPrice.toLocaleString()}원 / 장</p>
                              </div>
                              <div className="flex items-center gap-2">
                                <button
                                  onClick={() => {
                                    const next = Math.max(0, (item.messageCardCount ?? 0) - 1);
                                    updateItem(cartLineKey(item), { messageCardCount: next, messageCardContents: (item.messageCardContents ?? []).slice(0, next) });
                                  }}
                                  className="w-7 h-7 rounded-full border border-gray-200 flex items-center justify-center text-gray-500 hover:border-gray-400 transition-colors disabled:opacity-30"
                                  disabled={(item.messageCardCount ?? 0) === 0}
                                >
                                  <svg className="w-3 h-3" fill="none" stroke="currentColor" strokeWidth={2.5} viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" d="M5 12h14" /></svg>
                                </button>
                                <span className="text-sm font-medium w-4 text-center">{item.messageCardCount ?? 0}</span>
                                <button
                                  onClick={() => {
                                    const next = Math.min(item.quantity, (item.messageCardCount ?? 0) + 1);
                                    const contents = [...(item.messageCardContents ?? [])];
                                    if (contents.length < next) contents.push("");
                                    updateItem(cartLineKey(item), { messageCardCount: next, messageCardContents: contents });
                                  }}
                                  className="w-7 h-7 rounded-full border border-gray-200 flex items-center justify-center text-gray-500 hover:border-gray-400 transition-colors disabled:opacity-30"
                                  disabled={(item.messageCardCount ?? 0) >= item.quantity}
                                >
                                  <svg className="w-3 h-3" fill="none" stroke="currentColor" strokeWidth={2.5} viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" d="M12 5v14m-7-7h14" /></svg>
                                </button>
                              </div>
                            </div>
                            {(item.messageCardCount ?? 0) > 0 && (
                              <div className="space-y-2 pt-1">
                                {Array.from({ length: item.messageCardCount ?? 0 }).map((_, idx) => (
                                  <div key={idx}>
                                    {(item.messageCardCount ?? 0) > 1 && (
                                      <p className="text-xs text-gray-400 mb-1">{idx + 1}번 카드</p>
                                    )}
                                    <textarea
                                      value={(item.messageCardContents ?? [])[idx] ?? ""}
                                      maxLength={MESSAGE_CARD_MAX}
                                      onChange={(e) => {
                                        const next = Array.from({ length: item.messageCardCount ?? 0 }, (_, i) => (item.messageCardContents ?? [])[i] ?? "");
                                        next[idx] = e.target.value.slice(0, MESSAGE_CARD_MAX);
                                        updateItem(cartLineKey(item), { messageCardContents: next });
                                      }}
                                      placeholder={MESSAGE_CARD_PLACEHOLDER}
                                      rows={2}
                                      className="w-full text-sm border border-gray-200 rounded-xl px-3 py-2 resize-none focus:outline-none focus:border-gold-400"
                                    />
                                    {/* 글자 수 — 입력칸 오른쪽 아래 */}
                                    <MessageCardCount text={(item.messageCardContents ?? [])[idx] ?? ""} />
                                  </div>
                                ))}
                              </div>
                            )}
                          </div>
                        )}
                      </div>
                    )}
                  </>
                )}
              </div>
            );
          })}
        </div>
      </div>

      {/* 하단 결제 바 */}
      <div className="fixed bottom-0 left-0 right-0 bg-white border-t border-gray-100 px-4 py-4 safe-area-bottom">
        <div className="max-w-lg mx-auto flex items-center gap-4">
          <div className="flex-1 min-w-0">
            <p className="text-xs text-gray-400">
              선택 {checkedItems.length}개
              {totalDiscount > 0 && <span className="ml-1.5 text-red-500">{totalDiscount.toLocaleString()}원 할인</span>}
            </p>
            <p className="text-lg font-bold text-gray-900">{totalPrice.toLocaleString()}원</p>
          </div>
          <button
            disabled={checkedItems.length === 0 || pickRange === null}
            // 장바구니 주문은 여기서 생화 안내를 확인받는다 (바로 예약은 상품 상세에서 이미 확인함)
            onClick={() => {
              if (direct) return goCheckout();
              setNoticeOpen(true);
            }}
            className="px-8 py-3 rounded-full bg-gold-500 text-white font-medium text-sm hover:bg-gold-600 transition-colors disabled:opacity-40 disabled:pointer-events-none"
          >
            주문하기
          </button>
        </div>
      </div>

      {noticeOpen && (
        <FlowerNoticeModal
          onConfirm={goCheckout}
          onClose={() => setNoticeOpen(false)}
          orderGuide
          // 고른 상품 중 색을 고를 수 있는 상품이 있을 때만 색감 조건 카드
          colorRule={checkedItems.some((i) => !noColorProductIds.includes(i.productId)) ? colorRule : null}
        />
      )}
    </div>
  );
}
