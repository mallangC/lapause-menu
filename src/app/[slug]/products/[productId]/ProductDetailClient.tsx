"use client";

import PriceTag from "@/components/PriceTag";
import ProductOptionPicker from "@/components/ProductOptionPicker";
import { applyOptions, defaultSelection, missingRequired, normalizeOptions } from "@/lib/productOptions";
import ProductGallery from "@/components/ProductGallery";
import { useEffect, useRef, useState } from "react";
import StoreImage from "@/components/StoreImage";
import Image from "next/image";
import { useRouter } from "next/navigation";
import { Product } from "@/types";
import { useDetailImageFollow } from "@/hooks/useDetailImageFollow";
import { FLOWER_COLOR_MAP, BADGE_COLORS, PRODUCT_TYPES, SEASONS } from "@/lib/constants";
import FlowerNoticeModal, { type ColorRule } from "@/components/FlowerNoticeModal";
import StoreHeader from "@/components/main/StoreHeader";
import { sortByOrder } from "@/lib/productTypes";
import { useCart, startDirectOrder } from "@/hooks/useCart";
import { formatDeadline, isDeadlinePassed, unavailableLabel } from "@/lib/seasonDeadline";
import { formatRange, isRangeOver, seasonBannerText } from "@/lib/seasonReceive";
import { useCartRangeGuard } from "@/components/main/CartRangeGuard";

interface ProductDetailClientProps {
  slug: string;
  companyName: string;
  logoImage: string | null;
  themeVars: Record<string, string>;
  product: Product;
  allProducts: Product[];
  consultEnabled: boolean;
  hiddenProductTypes: string[];
  hiddenSeasons: string[];
  customProductTypes: string[];
  customSeasons: string[];
  /** 사장님이 정한 상품 유형·시즌 순서 */
  productTypeOrder?: string[];
  seasonOrder?: string[];
  /** 바로 구매 메뉴 이름 (숨겼거나 상품이 없으면 null) — 메뉴 서랍에 */
  instantMenu?: string | null;
  /** 시즌 예약 마감 시각 { 시즌 이름: 값 } — 메뉴 서랍 표시 */
  seasonDeadlines?: Record<string, string>;
  /** 생화 안내 팝업의 꽃·색상 지정 조건 (색을 고르지 않는 매장·상품은 null) */
  colorRule?: ColorRule | null;
}

export default function ProductDetailClient({
  slug,
  companyName,
  logoImage,
  themeVars,
  product,
  allProducts,
  consultEnabled,
  hiddenProductTypes,
  hiddenSeasons,
  customProductTypes,
  customSeasons,
  productTypeOrder,
  seasonOrder,
  instantMenu = null,
  seasonDeadlines = {},
  colorRule = null,
}: ProductDetailClientProps) {
  const router = useRouter();
  // PC 2단 — 사진은 상단 고정, 오른쪽이 올라와 버튼이 사진 아래 끝과 한 줄이 될 때까지 스크롤할 수 있게 (모자라면 맨 아래 여백)
  const detailRowRef = useRef<HTMLDivElement>(null);
  const detailImageRef = useRef<HTMLDivElement>(null);
  const detailSpacerRef = useRef<HTMLDivElement>(null);
  useDetailImageFollow(detailRowRef, detailImageRef, detailSpacerRef);
  const [noticeOpen, setNoticeOpen] = useState(false);
  const [quantity, setQuantity] = useState(1);
  // 실제로 받은 상품 — 이 상품을 주문한 손님에게 사장님이 보낸 완성 사진 중 공개한 것 (최근 몇 장)
  const [realPhotos, setRealPhotos] = useState<string[]>([]);
  // 크게 보는 사진 번호 (없으면 닫힘)
  const [realIdx, setRealIdx] = useState<number | null>(null);
  const realGo = (d: number) => setRealIdx((i) => (i == null ? i : Math.min(realPhotos.length - 1, Math.max(0, i + d))));
  const [realTouchX, setRealTouchX] = useState<number | null>(null);
  // 키보드 — ←→ 넘기기, Esc 닫기
  useEffect(() => {
    if (realIdx == null) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "ArrowLeft") realGo(-1);
      else if (e.key === "ArrowRight") realGo(1);
      else if (e.key === "Escape") setRealIdx(null);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  });
  useEffect(() => {
    fetch(`/api/products/${product.id}/finished-photos`)
      .then((r) => (r.ok ? r.json() : { photos: [] }))
      .then((d: { photos?: string[] }) => setRealPhotos(d.photos ?? []))
      .catch(() => {});
  }, [product.id]);
  const [added, setAdded] = useState(false);
  // 품절·시즌 예약 마감 — 메뉴에는 보이지만 담기·예약은 막는다 (재고가 0개가 되면 자동으로 품절)
  const unavailable = unavailableLabel(product);
  const { addItem, items: cartItems } = useCart(slug);
  // 시즌 받는 날 — 함께 받을 날이 없으면 담지 않고, 받는 날이 정해지면 짧게 안내
  const rangeGuard = useCartRangeGuard(slug, cartItems);
  // 상품 옵션 — 고른 항목 (처음엔 사장님이 정한 기본 선택), 금액은 상품 값에 더한다
  const optionGroups = normalizeOptions(product.options);
  const [selectedOptions, setSelectedOptions] = useState<string[]>(() => defaultSelection(optionGroups));
  const optioned = applyOptions(product, selectedOptions);
  // 고르지 않은 필수 옵션 — 담기·예약을 누르면 빨갛게 펼쳐 보여 준다
  const [optionInvalid, setOptionInvalid] = useState<string[]>([]);
  const optionsRef = useRef<HTMLDivElement>(null);
  const checkOptions = () => {
    const missing = missingRequired(optionGroups, selectedOptions).map((g) => g.id);
    setOptionInvalid(missing);
    if (missing.length) optionsRef.current?.scrollIntoView({ behavior: "smooth", block: "center" });
    return missing.length === 0;
  };
  /** 장바구니·바로 예약에 넣는 상품 (옵션 금액 포함) */
  const cartProduct = () => ({
    productId: product.id,
    name: product.name,
    price: optioned.price ?? 0,
    original_price: optioned.original_price ?? null,
    image_url: product.image_url ?? null,
    product_type: product.product_type,
    bag_included: product.bag_included ?? false,
    message_card_unavailable: product.message_card_unavailable ?? false,
    preservative_unavailable: product.preservative_unavailable ?? false,
    options: optioned.productOptions,
    optionsLabel: optioned.optionsLabel,
    receive_range: product.receive_range,
  });
  const consultHref = `/${slug}/consult?productId=${product.id}&quantity=${quantity}${optionGroups.length ? `&options=${optioned.productOptions.join(",")}` : ""}`;

  const handleAddToCart = () => {
    if (!checkOptions()) return;
    if (!rangeGuard.check(product.receive_range)) return;
    addItem(cartProduct(), quantity);
    setAdded(true);
    setTimeout(() => setAdded(false), 1500);
  };

  // 사장님이 메뉴 설정에서 정한 순서대로
  const productTypeList = sortByOrder([...PRODUCT_TYPES.filter((t) => !hiddenProductTypes.includes(t)), ...customProductTypes], productTypeOrder);
  const seasonList = sortByOrder([...SEASONS.filter((s) => !hiddenSeasons.includes(s)), ...customSeasons], seasonOrder);

  // 가격 비슷한 상품 2개 (±30%)
  const priceSimilar = product.price
    ? allProducts
        .filter((p) => p.price && Math.abs(p.price - product.price!) / product.price! < 0.3)
        .sort((a, b) => Math.abs((a.price ?? 0) - product.price!) - Math.abs((b.price ?? 0) - product.price!))
        .slice(0, 2)
    : [];

  // 색상 비슷한 상품 2개 (flower_colors 겹치는 것 우선)
  const colorSimilar = allProducts
    .filter((p) => !priceSimilar.find((s) => s.id === p.id))
    .map((p) => ({
      product: p,
      score: p.flower_colors.filter((c) => product.flower_colors.includes(c)).length,
    }))
    .filter(({ score }) => score > 0)
    .sort((a, b) => b.score - a.score)
    .map(({ product }) => product)
    .slice(0, 2);

  const merged = [...priceSimilar, ...colorSimilar];
  const usedIds = new Set(merged.map((p) => p.id));

  // 전체 상품이 5개 초과이면 부족한 자리를 나머지 상품으로 채워 4개 보장
  const suggestedProducts =
    allProducts.length > 4
      ? [
          ...merged,
          ...allProducts.filter((p) => !usedIds.has(p.id)),
        ].slice(0, 4)
      : merged.slice(0, 4);

  return (
    <div className="min-h-screen bg-white" style={themeVars}>
      <StoreHeader
        slug={slug}
        companyName={companyName}
        logoImage={logoImage}
        productTypeList={productTypeList}
        seasonList={seasonList}
        consultEnabled={consultEnabled}
        instantMenu={instantMenu}
        seasonDeadlines={seasonDeadlines}
      />

      {rangeGuard.element}

      {/* 시즌 띠 (주문 마감·받는 날) — 시즌 메뉴와 같은 모양. 헤더 아래에 두고 스크롤하면 함께 올라간다
          (고정하면 PC 사진 고정 위치(헤더 아래)가 띠 높이만큼 어긋난다) */}
      {(product.season_deadline || product.receive_range) && (() => {
        const deadline = product.season_deadline;
        const range = product.receive_range;
        // 여러 시즌이면 마감이 가장 늦은 시즌 (상품 마감 시각과 같은 시즌)
        const season = (deadline && product.seasons.find((s) => seasonDeadlines[s] === deadline)) || product.seasons[0];
        const closed = (!!deadline && isDeadlinePassed(deadline)) || isRangeOver(range);
        return (
          <div className={`px-4 py-2 text-center text-xs md:text-sm font-medium text-white break-keep ${closed ? "bg-gray-500" : "bg-gold-500"}`}>
            {closed ? `${season} 시즌 예약이 마감되었어요` : seasonBannerText(season, deadline ? formatDeadline(deadline) : null, range)}
          </div>
        );
      })()}

      {/* 상품 상세 — 2단 레이아웃
          PC 아래 여백(48px)은 오른쪽 칸이 아니라 두 칸을 감싼 여기에 둔다 — 오른쪽 정보가 올라가다 멈출 때
          버튼 아래 끝과 사진 아래 끝이 딱 맞고, 그 아래 여백도 양쪽이 같게 */}
      <div ref={detailRowRef} className="flex flex-col md:flex-row md:pb-12">

          {/* 왼쪽: 이미지 — PC에서는 헤더 아래 고정, 오른쪽 버튼 아래 끝이 사진 아래 끝과 한 줄이 되면 함께 올라간다 */}
          <div ref={detailImageRef} data-detail-image className="md:w-1/2 shrink-0 w-full md:sticky md:top-[81px] md:self-start">
            <div className="relative aspect-square bg-beige-100 overflow-hidden">
              {product.image_url ? (
                <ProductGallery images={[product.image_url, ...(product.extra_images ?? [])]} alt={product.name} />
              ) : (
                <div className="absolute inset-0 flex items-center justify-center text-beige-300">
                  <svg className="w-16 h-16" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1}
                      d="M12 6.253v13m0-13C10.832 5.477 9.246 5 7.5 5S4.168 5.477 3 6.253v13C4.168 18.477 5.754 18 7.5 18s3.332.477 4.5 1.253m0-13C13.168 5.477 14.754 5 16.5 5c1.747 0 3.332.477 4.5 1.253v13C19.832 18.477 18.247 18 16.5 18c-1.746 0-3.332.477-4.5 1.253" />
                  </svg>
                </div>
              )}
              {/* 뱃지 */}
              <div className="absolute top-3 left-3 flex flex-col gap-1">
                {product.is_popular && (
                  <span className="text-white text-xs px-2 py-0.5 font-medium" style={{ backgroundColor: BADGE_COLORS.popular.bg }}>
                    {BADGE_COLORS.popular.label}
                  </span>
                )}
                {product.is_recommended && (
                  <span className="text-white text-xs px-2 py-0.5 font-medium" style={{ backgroundColor: BADGE_COLORS.recommended.bg }}>
                    {BADGE_COLORS.recommended.label}
                  </span>
                )}
              </div>
            </div>
          </div>

          {/* 오른쪽: 정보 */}
          <div className="md:w-1/2 flex flex-col justify-between px-6 py-6 md:px-8 md:pt-12 md:pb-0">
            <div className="space-y-5 md:space-y-8">
              {/* 이름 & 가격 */}
              <div>
                <p className="text-xs text-gray-400 mb-2 tracking-wider uppercase">{product.product_type}</p>
                <h1 className="text-2xl font-medium text-gray-900 leading-snug mb-4">{product.name}</h1>
                <p>
                  <PriceTag price={product.price} original={product.original_price} size="lg" stack />
                </p>
                {product.description && (
                  <p className="mt-4 text-sm text-gray-600 leading-relaxed whitespace-pre-line break-keep">{product.description}</p>
                )}
              </div>

              {/* 상세 속성 */}
              {(product.flower_colors.length > 0 || product.wrapping_color || product.seasons.length > 0) && (
                <div className="space-y-4 pt-8 border-t border-gray-100">
                  {product.flower_colors.length > 0 && (
                    <div className="flex items-center gap-4">
                      <span className="text-sm text-gray-400 w-16 shrink-0">색상</span>
                      <div className="flex gap-2 flex-wrap">
                        {product.flower_colors.map((color) => (
                          <span
                            key={color}
                            className={`w-6 h-6 rounded-full inline-block shrink-0 border ${color === "흰색" ? "border-gray-300 shadow-sm" : "border-gray-200"}`}
                            style={{ backgroundColor: FLOWER_COLOR_MAP[color] ?? "#a8a29e" }}
                            title={color}
                          />
                        ))}
                      </div>
                    </div>
                  )}
                  {product.wrapping_color && (
                    <div className="flex items-center gap-4">
                      <span className="text-sm text-gray-400 w-16 shrink-0">포장지</span>
                      <span className="text-sm text-gray-700">{product.wrapping_color}</span>
                    </div>
                  )}
                  {product.seasons.length > 0 && (
                    <div className="flex items-center gap-4">
                      <span className="text-sm text-gray-400 w-16 shrink-0">시즌</span>
                      <div className="flex gap-1.5 flex-wrap">
                        {product.seasons.map((s) => (
                          <span key={s} className="text-xs bg-beige-100 text-gray-600 px-3 py-1 rounded-full">{s}</span>
                        ))}
                      </div>
                    </div>
                  )}
                  {product.receive_range && (
                    <div className="flex items-center gap-4">
                      <span className="text-sm text-gray-400 w-16 shrink-0">받는 날</span>
                      <span className="text-sm text-gray-700">{formatRange(product.receive_range)}</span>
                    </div>
                  )}
                </div>
              )}
            </div>

            {/* 수량 + 버튼 */}
            <div className="mt-6 md:mt-10 space-y-4">
              {/* 상품 옵션 */}
              {consultEnabled && optionGroups.length > 0 && (
                <div ref={optionsRef}>
                  <ProductOptionPicker
                    groups={optionGroups}
                    selected={selectedOptions}
                    onChange={(next) => { setSelectedOptions(next); setOptionInvalid((prev) => prev.filter((id) => missingRequired(optionGroups, next).some((g) => g.id === id))); }}
                    cardClassName="bg-white rounded-2xl border border-gray-100"
                    invalid={optionInvalid}
                    // 목록은 다른 내용을 밀지 않고 위에 띄워 연다 — PC 왼쪽 고정 사진이 오르내리지 않게
                    overlay
                  />
                  {optionInvalid.length > 0 && <p className="mt-1.5 text-xs text-red-500">필수 옵션을 골라 주세요.</p>}
                </div>
              )}

              {/* 수량 선택 */}
              {consultEnabled && (
              <div className="flex items-center gap-4">
                <span className="text-sm text-gray-500">수량</span>
                <div className="flex items-center gap-3">
                  <button
                    onClick={() => setQuantity((q) => Math.max(1, q - 1))}
                    className="w-9 h-9 rounded-full border border-gray-200 flex items-center justify-center text-gray-500 hover:border-gray-400 transition-colors"
                  >
                    <svg className="w-3.5 h-3.5" fill="none" stroke="currentColor" strokeWidth={2.5} viewBox="0 0 24 24">
                      <path strokeLinecap="round" strokeLinejoin="round" d="M5 12h14" />
                    </svg>
                  </button>
                  <span className="text-base font-medium w-6 text-center">{quantity}</span>
                  <button
                    onClick={() => setQuantity((q) => q + 1)}
                    className="w-9 h-9 rounded-full border border-gray-200 flex items-center justify-center text-gray-500 hover:border-gray-400 transition-colors"
                  >
                    <svg className="w-3.5 h-3.5" fill="none" stroke="currentColor" strokeWidth={2.5} viewBox="0 0 24 24">
                      <path strokeLinecap="round" strokeLinejoin="round" d="M12 5v14m-7-7h14" />
                    </svg>
                  </button>
                </div>
                {product.price && (
                  <span className="ml-auto text-base font-bold text-gray-900">
                    {(optioned.price * quantity).toLocaleString()}원
                  </span>
                )}
              </div>
              )}

              {/* 버튼 — 품절·예약 마감이면 담기·예약 대신 안내 */}
              {unavailable ? (
                <div className="py-4 rounded-2xl bg-gray-100 text-center text-sm font-medium text-gray-500">
                  {unavailable === "품절"
                    ? "품절된 상품이에요"
                    : `예약이 마감된 상품이에요${
                        product.season_deadline && isDeadlinePassed(product.season_deadline)
                          ? ` (${formatDeadline(product.season_deadline)}까지)`
                          : product.receive_range && isRangeOver(product.receive_range)
                          ? ` (${formatRange(product.receive_range)} 받기)`
                          : ""
                      }`}
                </div>
              ) : (
              <div className="flex gap-3">
                {consultEnabled && (
                  <button
                    onClick={handleAddToCart}
                    className={`flex-1 py-4 rounded-2xl border text-sm font-medium transition-colors ${
                      added
                        ? "border-gold-500 bg-gold-50 text-gold-600"
                        : "border-gray-200 text-gray-700 hover:border-gold-400 hover:text-gold-500"
                    }`}
                  >
                    {added ? "담겼습니다 ✓" : "장바구니 담기"}
                  </button>
                )}
                {consultEnabled && (
                  <button
                    onClick={() => {
                      if (!checkOptions()) return;
                      // 안내를 읽는 동안 다음 화면을 미리 받아 둬서 확인을 누르면 바로 넘어가게 한다
                      router.prefetch(quantity >= 2 ? `/${slug}/cart?direct=1` : consultHref);
                      setNoticeOpen(true);
                    }}
                    className="flex-1 py-4 rounded-2xl bg-gold-500 text-white text-sm font-medium hover:bg-gold-600 transition-colors"
                  >
                    바로 예약하기
                  </button>
                )}
              </div>
              )}
            </div>
          </div>
      </div>

      {/* 실제로 받은 상품 — 사장님이 올린 완성 사진 (공개한 것만, 있을 때만) */}
      {realPhotos.length > 0 && (
        <div className="py-10 border-t border-gray-100 px-4">
          <h2 className="text-base font-medium text-gray-900">실제로 받은 상품</h2>
          <p className="text-xs text-gray-400 mt-1 mb-3 break-keep">해당 상품을 주문한 손님께 보내 드린 실제 사진이에요. 꽃 구성은 계절에 따라 조금씩 달라요.</p>
          <div className="grid grid-cols-3 gap-1.5 max-w-xl">
            {realPhotos.map((url, i) => (
              <button key={url} type="button" onClick={() => setRealIdx(i)} className="relative aspect-square rounded-lg overflow-hidden bg-beige-100" aria-label={`실제 사진 ${i + 1} 크게 보기`}>
                <StoreImage thumb src={url} alt="" fill sizes="(max-width: 768px) 33vw, 190px" className="object-cover" />
                {/* 누르면 크게 볼 수 있다는 작은 표시 (첫 인사 사진·볼륨감 참고 사진과 같은 돋보기) */}
                <span aria-hidden className="absolute right-1.5 bottom-1.5 w-5 h-5 rounded-full bg-black/35 text-white flex items-center justify-center">
                  <svg className="w-3 h-3" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2.5}>
                    <path strokeLinecap="round" strokeLinejoin="round" d="m21 21-5.2-5.2M10.5 18a7.5 7.5 0 1 0 0-15 7.5 7.5 0 0 0 0 15ZM10.5 7.5v6m3-3h-6" />
                  </svg>
                </span>
              </button>
            ))}
          </div>
        </div>
      )}
      {/* 크게 보기 — 닫기(×) · 좌우 넘기기(버튼·밀기·←→) */}
      {realIdx != null && realPhotos[realIdx] && (
        <div
          className="fixed inset-0 z-60 flex items-center justify-center bg-black/80 p-4"
          onClick={() => setRealIdx(null)}
          onTouchStart={(e) => setRealTouchX(e.touches[0].clientX)}
          onTouchEnd={(e) => {
            if (realTouchX == null) return;
            const dx = e.changedTouches[0].clientX - realTouchX;
            setRealTouchX(null);
            if (Math.abs(dx) > 40) realGo(dx < 0 ? 1 : -1);
          }}
        >
          {/* 사진 + 사진 오른쪽 위 닫기(×) */}
          <div className="relative max-w-full" onClick={(e) => e.stopPropagation()}>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img key={realPhotos[realIdx]} src={realPhotos[realIdx]} alt={`실제로 받은 상품 ${realIdx + 1}`} className="block max-w-full max-h-[80vh] rounded-2xl object-contain select-none" />
            <button
              type="button"
              onClick={() => setRealIdx(null)}
              aria-label="닫기"
              className="absolute top-2.5 right-2.5 w-9 h-9 rounded-full bg-white/90 text-gray-800 flex items-center justify-center shadow"
            >
              <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}><path strokeLinecap="round" strokeLinejoin="round" d="M6 18 18 6M6 6l12 12" /></svg>
            </button>
          </div>
          {realIdx > 0 && (
            <button
              type="button"
              onClick={(e) => { e.stopPropagation(); realGo(-1); }}
              aria-label="이전 사진"
              className="absolute left-3 top-1/2 -translate-y-1/2 w-10 h-10 rounded-full bg-white/90 text-gray-800 flex items-center justify-center shadow"
            >
              <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}><path strokeLinecap="round" strokeLinejoin="round" d="M15.75 19.5 8.25 12l7.5-7.5" /></svg>
            </button>
          )}
          {realIdx < realPhotos.length - 1 && (
            <button
              type="button"
              onClick={(e) => { e.stopPropagation(); realGo(1); }}
              aria-label="다음 사진"
              className="absolute right-3 top-1/2 -translate-y-1/2 w-10 h-10 rounded-full bg-white/90 text-gray-800 flex items-center justify-center shadow"
            >
              <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}><path strokeLinecap="round" strokeLinejoin="round" d="m8.25 4.5 7.5 7.5-7.5 7.5" /></svg>
            </button>
          )}
          {realPhotos.length > 1 && (
            <p className="absolute bottom-6 inset-x-0 text-center text-sm text-white/80 tabular-nums">{realIdx + 1} / {realPhotos.length}</p>
          )}
        </div>
      )}

      {/* 이런 상품은 어떠세요? */}
      {suggestedProducts.length > 0 && (
        <div className="py-12 border-t border-gray-100">
          <h2 className="text-base font-medium text-gray-900 mb-3 px-4">이런 상품은 어떠세요?</h2>
          <div className="grid grid-cols-2 md:grid-cols-4 gap-px bg-gray-200 border-b border-gray-200">
            {suggestedProducts.map((p) => (
              <div
                key={p.id}
                className="cursor-pointer group bg-white"
                onClick={() => router.push(`/${slug}/products/${p.id}`)}
              >
                <div className="relative aspect-square bg-beige-100 overflow-hidden">
                  {p.image_url ? (
                    <Image
                      src={p.image_url}
                      alt={p.name}
                      fill
                      className="object-cover group-hover:scale-105 transition-transform duration-500"
                      sizes="(max-width: 768px) 50vw, 25vw"
                    />
                  ) : (
                    <div className="absolute inset-0 flex items-center justify-center text-beige-300">
                      <svg className="w-8 h-8" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1} d="M12 6.253v13m0-13C10.832 5.477 9.246 5 7.5 5S4.168 5.477 3 6.253v13C4.168 18.477 5.754 18 7.5 18s3.332.477 4.5 1.253m0-13C13.168 5.477 14.754 5 16.5 5c1.747 0 3.332.477 4.5 1.253v13C19.832 18.477 18.247 18 16.5 18c-1.746 0-3.332.477-4.5 1.253" />
                      </svg>
                    </div>
                  )}
                </div>
                <div className="px-3 pt-3 pb-5">
                  <p className="text-xs text-gray-400 mb-0.5">{p.product_type}</p>
                  <p className="text-sm text-gray-900 leading-snug">{p.name}</p>
                  <p className="mt-1.5">
                    <PriceTag price={p.price} original={p.original_price} size="sm" />
                  </p>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {noticeOpen && (
        <FlowerNoticeModal
          onConfirm={() => {
            // 1개는 기존처럼 맞춤주문 화면에서 예약, 2개 이상은 장바구니 주문 로직(상품별 수량·옵션)을 쓰는 바로 예약 화면으로
            // — 바로 예약은 장바구니와 다른 저장소를 써서 담아둔 장바구니에는 영향이 없다
            if (quantity >= 2) {
              startDirectOrder(slug, cartProduct(), quantity);
              router.push(`/${slug}/cart?direct=1`);
            } else {
              router.push(consultHref);
            }
          }}
          onClose={() => setNoticeOpen(false)}
          orderGuide
          colorRule={colorRule}
        />
      )}

      {/* 맨 아래 여백 — 버튼이 사진과 한 줄이 되기 전에 페이지가 끝나는 경우에만 높이가 생긴다 (useDetailImageFollow) */}
      <div ref={detailSpacerRef} aria-hidden />
    </div>
  );
}
