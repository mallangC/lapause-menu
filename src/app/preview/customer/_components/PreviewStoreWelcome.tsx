"use client";

import { useEffect, useRef, useState } from "react";
import { AFTER_HOURS_OFF } from "@/lib/afterHours";
import StoreWelcomeClient from "@/app/[slug]/StoreWelcomeClient";
import type { StoreFooterProps } from "@/components/main/StoreFooter";
import type { RecProduct } from "@/app/[slug]/StoreWelcomeClient";
import type { SizeConfig } from "@/lib/sizeTiers";
import {
  PREVIEW_BUSINESS_HOURS,
  PREVIEW_CLOSED_DATES,
  PREVIEW_COLOR_MIN_PRICE,
  PREVIEW_DATE_OVERRIDES,
  PREVIEW_DELIVERY_FEES,
  PREVIEW_MIN_LEAD_TIMES,
  PREVIEW_STORE_ADDRESS,
} from "../../_mockStore";
import { DEFAULT_COLOR_LEAD_DAYS } from "@/lib/todayColors";
import { STORE_FAQ_ENABLED } from "@/lib/storeFaq";

// 손님 화면 미리보기 — 매장 첫 화면(대화형 상담). 실제 화면 컴포넌트를 목업 매장 값으로 그린다.
// · 주소가 /preview/customer 라서 메뉴판·맞춤주문 이동도 미리보기 안으로 이어진다
// · 찾아본 사진은 실제처럼 이 탭에만 보관하고, 미리보기라 어디에도 올리지 않는다
// · 푸터 링크는 이동하지 않고 안내만 띄운다 (메뉴판 미리보기와 같은 안내)

interface Props {
  logoNode: React.ReactNode;
  themeVars: Record<string, string>;
  photos: string[];
  sizeConfig: SizeConfig;
  productTypes: string[];
  products: RecProduct[];
  footer: Omit<StoreFooterProps, "onLinkClick">;
  /** 미리보기 메뉴판에서 '맞춤 상담'을 눌러 왔는지 */
  fromMenu?: boolean;
}

export default function PreviewStoreWelcome({ logoNode, themeVars, photos, sizeConfig, productTypes, products, footer, fromMenu = false }: Props) {
  const [linkNotice, setLinkNotice] = useState<string | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(() => () => { if (timer.current) clearTimeout(timer.current); }, []);

  const showLinkNotice = (label: string) => {
    setLinkNotice(label);
    if (timer.current) clearTimeout(timer.current);
    timer.current = setTimeout(() => setLinkNotice(null), 2500);
  };

  return (
    <>
      <StoreWelcomeClient
        slug="preview/customer"
        companyName="Brand Name"
        logoImage={null}
        logoNode={logoNode}
        themeVars={themeVars}
        consultEnabled
        photos={photos}
        sizeConfig={sizeConfig}
        // 예시 매장은 '색·사진 맞춤 최소 금액' 6만 원 — 금액 고를 때 색 지정 안내, 사진 주문 '6만원부터' 꼬리표가 보인다
        colorMinPrice={PREVIEW_COLOR_MIN_PRICE}
        photoMinPrice={PREVIEW_COLOR_MIN_PRICE}
        fromMenu={fromMenu}
        productTypes={productTypes}
        products={products}
        footer={{ ...footer, onLinkClick: showLinkNotice }}
        // '궁금한 게 있어요' — 예시 매장 설정으로 답한다 (문의 버튼은 미리보기라 예시 전화만)
        // 숨겨 둔 기능 — STORE_FAQ_ENABLED 가 false 면 미리보기에서도 보이지 않는다
        // 직접 물어보기 — 미리보기는 AI를 부르지 않고 동작 안내만
        inquiry={STORE_FAQ_ENABLED ? "preview" : false}
        faq={!STORE_FAQ_ENABLED ? undefined : {
          colorPickEnabled: true,
          colorMinPrice: PREVIEW_COLOR_MIN_PRICE,
          colorLeadDays: DEFAULT_COLOR_LEAD_DAYS,
          todayColors: ["핑크색", "흰색", "노란색", "보라색"],
          businessHours: PREVIEW_BUSINESS_HOURS,
          closedDates: PREVIEW_CLOSED_DATES,
          dateOverrides: PREVIEW_DATE_OVERRIDES,
          minLeadTimes: PREVIEW_MIN_LEAD_TIMES,
          afterHours: AFTER_HOURS_OFF,
          deliveryEnabled: true,
          deliveryFees: PREVIEW_DELIVERY_FEES,
          address: PREVIEW_STORE_ADDRESS,
          locationUrl: null,
          parking: "잠시 주차 가능",
          phone: "02-123-4567",
          kakaoChannelUrl: null,
        }}
        // 아래 이동 바(< 처음 · 손님 홈)에 가리지 않게 모바일 대화 끝을 조금 더 위에
        mobileBottomGap={100}
      />
      {/* 푸터 링크 안내 토스트 — 이동 바(아래) 위에 */}
      {linkNotice && (
        <div
          className="fixed left-1/2 -translate-x-1/2 z-[47] w-[calc(100%-32px)] max-w-sm px-4 py-3 rounded-2xl text-center text-[13px] leading-relaxed text-white shadow-xl"
          style={{ bottom: "calc(env(safe-area-inset-bottom, 0px) + 84px)", background: "rgba(24,19,14,0.92)" }}
          role="status"
        >
          실제 매장 화면에서는 {linkNotice} 연결돼요.
          <br />
          <span className="text-white/60">미리보기라 이동하지 않아요.</span>
        </div>
      )}
    </>
  );
}
