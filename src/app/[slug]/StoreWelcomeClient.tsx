"use client";

import { formatPhone } from "@/lib/format";
import PriceTag from "@/components/PriceTag";
import { getVisitorId } from "@/lib/visitor";
import { applyOptions } from "@/lib/productOptions";
import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import Image from "next/image";
import StoreImage from "@/components/StoreImage";
import { BASE_MOODS, recommendOrderHref, photoOrderKey, PHOTO_MOOD_SAME, STYLE_AVOID_MAX, STYLE_MOODS, STYLE_MOOD_TRUST, styleOrderHref, makeStyleProduct, readPhotoOrder, styleOrderRequests, PHOTO_PRODUCT_ID, type StyleKind } from "@/lib/styleOrder";
import FlowerNoticeModal from "@/components/FlowerNoticeModal";
import IntroProductViewer, { type IntroProduct } from "@/components/IntroProductViewer";
import ChatCheckout, { type CheckoutSettings } from "./ChatCheckout";
import type { Done, SingleOrder } from "@/components/order/useOrderCheckout";
import { EMPTY_FORM } from "@/components/order/orderTypes";
import { FLOWER_COLOR_MAP } from "@/lib/constants";
import StoreFooter, { type StoreFooterProps } from "@/components/main/StoreFooter";
import VolumeRefs, { type VolumeRef } from "@/components/VolumeRefs";
import ColorMinPriceHint from "@/components/ColorMinPriceHint";
import { volumeJudgeRefs, volumeRefsForType, type SizeConfig } from "@/lib/sizeTiers";
import { recommendProducts } from "@/lib/recommend";
import { colorPriceAnswer, deliveryAnswer, deliveryAvailable, hasBusinessHours, placeAnswer, placeQuestion, telHref, pickupTimesAnswer, type FaqKey, type StoreFaqData } from "@/lib/storeFaq";

interface Props {
  slug: string;
  companyName: string;
  logoImage: string | null;
  themeVars: Record<string, string>;
  consultEnabled: boolean;
  /** 첫 인사에 곁들일 매장 작품 사진 (최대 3장) */
  photos: string[];
  /** 첫 인사 사진의 상품 (photos와 같은 순서) — 있으면 사진을 눌러 크게 보고 바로 주문 */
  photoProducts?: IntroProduct[];
  /** 인기·추천 상품 — 있으면 첫 인사 사진을 이 중 무작위 3장으로 (화면마다 달라지게 브라우저에서 고른다) */
  photoPoolProducts?: IntroProduct[];
  /** 메뉴판과 같은 푸터 */
  footer: StoreFooterProps;
  /** 볼륨감 참고 이미지 (기본 + 유형별) — 추천에서 희망 금액을 정하기 전에 보여준다 */
  sizeConfig: SizeConfig;
  /** 색 맞춤 최소 금액 — 예산 칸 위에 '이 금액 이상이면 색 지정 가능' 안내 (0이면 안내 없음) */
  colorMinPrice?: number;
  /** 사진 주문 최소 금액 ('색·사진 맞춤 최소 금액') — 이보다 낮은 금액으로는 사진 주문을 받지 않는다 (0이면 제한 없음) */
  photoMinPrice?: number;
  /** 매장 상품 유형 (손님에게 보이는 것만) — 형태 질문의 답 */
  productTypes: string[];
  /** 대화형 추천에 쓸 상품 (맞춤주문을 켠 매장만) */
  products: RecProduct[];
  /** 메뉴판 등에서 '맞춤 상담'을 눌러 왔는지 — 인사·매장 사진 없이 주문 방식 질문부터, '사진 보고 직접 고를게요'는 뺀다 */
  fromMenu?: boolean;
  /** 로고 이미지 대신 직접 그릴 로고 (미리보기용) */
  logoNode?: React.ReactNode;
  /** 모바일에서 대화 끝을 화면 바닥에서 얼마나 띄울지(px) — 미리보기는 아래 이동 바에 가리지 않게 더 띄운다 */
  mobileBottomGap?: number;
  /** 대화 주문을 결제·완료까지 대화 안에서 (없으면 예전처럼 주문 페이지로 넘어간다 — 미리보기) */
  checkout?: CheckoutSettings;
  /** 매장 전화 (완료 후 문의 버튼) */
  storePhone?: string | null;
  /** 결제창에서 돌아옴 — 보관해 둔 대화를 되살려 결제를 마무리한다 */
  returningFromPayment?: boolean;
  /** '궁금한 게 있어요' — 매장 설정으로 바로 답하는 질문 (없으면 버튼 없음) */
  faq?: StoreFaqData;
  /** '궁금한 게 있어요'에서 직접 질문 → AI 답변 · 못 답하면 연락처 받아 사장님에게
   *  "preview" — 미리보기: AI를 부르지 않고 어떻게 동작하는지 안내만 */
  inquiry?: boolean | "preview";
}

/** 대화형 추천 상품 카드에 필요한 것만 */
export interface RecProduct {
  id: string;
  name: string;
  price: number;
  /** 할인 전 정가 (있으면 할인 중) */
  original_price?: number | null;
  image_url: string | null;
  product_type: string;
  mood: string | null;
  is_recommended: boolean;
  is_popular: boolean;
  bag_included?: boolean;
  message_card_unavailable?: boolean;
  preservative_unavailable?: boolean;
  /** 상품 옵션 묶음 — 주문할 때 기본 선택 금액을 더한다 */
  options?: unknown;
}

/** 대화 주문 종류 — 사장님 스타일 / 찾아본 사진 / 추천 */
// intro — 첫 인사 사진에서 상품을 바로 고른 주문 (선물 정보만 묻고 주문으로)
type Flow = StyleKind | "recommend" | "intro";

type Option = {
  // 손님 말투로 — 누르면 그대로 손님 말풍선이 된다
  text: string;
  // 가게가 이어서 하는 말
  reply: string;
  // 답한 뒤 넘어갈 곳
  href?: string;
  // 이동 없이 이 대화창에서 질문을 이어가는 주문 (사장님 스타일 / 찾아본 사진 / 추천)
  flow?: Flow;
  // 선택지 구분 (미리보기 설명이 버튼을 찾을 때)
  key: "style" | "recommend" | "photo" | "menu" | "intro";
};

type Question = {
  key: string;
  // 요약 카드에 쓰는 이름
  label: string;
  ask: string;
  options?: string[];
  // 버튼에 짧게 보일 이름 (저장 값은 options 그대로)
  short?: Record<string, string>;
  // 건너뛸 수 있는 질문 (맞춤주문 1단계처럼 선택)
  skippable?: boolean;
  // 예산 — 버튼으로 금액을 쌓아 정확히 정한다
  budget?: boolean;
  // 찾아본 사진 보내기 — 답 대신 앨범에서 사진을 고른다 (ask는 앞에서 고른 형태를 넣어 만든다)
  photo?: boolean;
  // 여러 개 골라 '다 골랐어요'로 보낸다 (답은 ', '로 이어 저장)
  multi?: boolean;
  // 답을 글로 쓴다 (입력칸 + 보내기) — placeholder는 입력칸 안내
  text?: boolean;
  placeholder?: string;
  // 답을 보낼 때 손님 말 — 고른 것 뒤에 붙인다 (예: '을 참고해 주세요', 여러 개면 '·'로 이어서)
  multiSay?: string;
  // 건너뛰기 버튼 글자 (기본 '넘어갈게요')
  skipLabel?: string;
  // 묻기 전에 볼륨감 참고 이미지를 보여준다 (희망 금액 정하기 전)
  volume?: boolean;
  // 답을 글자 대신 매장 상품 사진으로 고른다 (분위기)
  moodPhotos?: boolean;
  // 여러 개 고르기를 컬러칩으로 (선택지 이름이 꽃 색 이름 — 색 동그라미를 함께 보여준다)
  colorChips?: boolean;
  // 답을 한 줄로 밀어 보지 않고 줄바꿈해 모두 한눈에 보여준다 (분위기처럼 다 보고 골라야 하는 질문)
  wrap?: boolean;
};

const SKIP = "넘어갈게요";

// 상품 없이 하는 주문 — 맞춤주문 1·2단계(선물 정보 → 취향·예산)를 대화로 묻는다
const GIFT_QUESTIONS: Question[] = [
  { key: "purpose", label: "선물 목적", ask: "어떤 날 드릴 꽃이에요?", options: ["기념", "축하", "감사", "위로", "데이트", "기타"], skippable: true },
  { key: "gender", label: "받는 분", ask: "받는 분은 성별이 어떻게 되세요?", options: ["여성", "남성"], skippable: true },
  { key: "age", label: "연령대", ask: "연령대도 알려주시겠어요?", options: ["10대 이하", "10대", "20대", "30대", "40대", "50대 이상"], short: { "10대 이하": "10대↓", "50대 이상": "50대↑" }, skippable: true },
];

// 금액 질문 — 세 흐름 모두 묻기 전에 볼륨감 참고 이미지를 보여준다 (사장님이 그 형태에 넣어 둔 경우만)
const BUDGET_Q: Question = { key: "budget", label: "희망 금액", ask: "얼마에 맞춰서 제작해드릴까요?", budget: true, volume: true };

// 형태 질문의 답은 매장 유형 목록 + 기타 (매장마다 다르다)
const makeQuestions = (TYPE_OPTIONS: string[]): Record<Flow, Question[]> => ({
  // 사장님 스타일 — 형태 → 희망 금액 → 분위기 → 피하고 싶은 색
  // 분위기는 그 금액대에 상품이 있는 분위기만 보여주고, 하나도 없으면 묻지 않고 '사장님에게 맡길게요'로 (컴포넌트에서 거른다)
  style: [
    ...GIFT_QUESTIONS,
    { key: "type", label: "상품 형태", ask: "어떤 형태로 만들어드릴까요?", options: TYPE_OPTIONS },
    BUDGET_Q,
    { key: "mood", label: "분위기", ask: "원하시는 분위기가 있을까요?", options: STYLE_MOODS, wrap: true },
    // 색은 사장님께 맡기는 대신 피하고 싶은 색감을 글로 받는다 (입력하거나 '없어요', 결제 화면 요청 사항 맨 위에 글로)
    { key: "avoid", label: "피하고 싶은 색", ask: "피하고 싶은 색감이 있다면 알려주세요.", text: true, placeholder: "예) 빨간색, 너무 진한 색", skippable: true, skipLabel: "없어요" },
  ],
  // 찾아본 사진 — 형태 → 사진 받기(같은 형태의 비슷한 우리 상품 가격대 안내) → 희망 금액(볼륨감 참고 이미지를 먼저) → 선물 정보 → 특히 참고할 부분
  // 형태를 먼저 묻고(그 형태 사진을 골라 오게) 사진을 받는다. 분위기는 보낸 사진 분위기로 정해져 묻지 않는다
  // 형태를 먼저 묻고(그 형태 사진을 골라 오게) 사진을 받는다
  photo: [
    { key: "type", label: "상품 형태", ask: "어떤 형태로 준비해드릴까요?", options: TYPE_OPTIONS },
    { key: "photo", label: "사진", ask: "", photo: true },
    BUDGET_Q,
    ...GIFT_QUESTIONS,
    // 사진에서 꼭 살리고 싶은 부분 (결제 화면 요청 사항 맨 위에 글로)
    // 딱 하나만 고르게 — 사장님이 가장 신경 쓸 한 가지
    { key: "similar", label: "특히 참고할 부분", ask: "사진에서 특히 참고해야 할 부분이\n있다면 알려주세요.", text: true, placeholder: "예) 포장지 색감, 풍성한 느낌" },
  ],
  // 추천 — 상품 형태 → 희망 금액(볼륨감 참고 이미지를 먼저) → 어떤 날 · 성별 · 연령대 → 분위기(사진으로) → 상품 추천
  // 분위기를 마지막에 묻고 바로 상품을 보여준다 — 상품을 고르면 곧바로 주문으로
  // (분위기 다음의 상품 추천은 질문이 아니라 answer에서 끼워 넣는다)
  // 첫 인사 사진에서 고른 상품 — 상품은 정해졌으니 선물 정보만 (어떤 날 · 성별 · 연령대, 모두 건너뛸 수 있다)
  intro: [...GIFT_QUESTIONS],
  recommend: [
    { key: "type", label: "상품 형태", ask: "어떤 형태로 찾으세요?", options: TYPE_OPTIONS },
    { ...BUDGET_Q, label: "희망 금액", ask: "희망 금액은 어느 정도로 생각하세요?", volume: true },
    ...GIFT_QUESTIONS,
    { key: "mood", label: "분위기", ask: "어떤 분위기가 마음에 드세요?\n사진을 보고 골라주세요.", options: BASE_MOODS, moodPhotos: true },
  ],
});
// 요약 카드에서 분위기를 맡긴 답은 짧게
const SUMMARY_MOOD: Record<string, string> = { [STYLE_MOOD_TRUST]: "사장님 스타일", [PHOTO_MOOD_SAME]: "보낸 사진 분위기" };

// 보낼 사진을 줄여 data URL로 — 긴 변 1600px JPEG(화질 85%). 휴대폰 원본은 너무 커서 줄인다
// 주문을 마칠 때까지 이 탭에만 보관하므로(저장소에 올리지 않음) 보관이 안 될 만큼 크면 1200px로 한 번 더 줄인다
async function shrinkToDataUrl(file: File, maxSide = 1600, quality = 0.85): Promise<string | null> {
  try {
    const bmp = await createImageBitmap(file);
    const scale = Math.min(1, maxSide / Math.max(bmp.width, bmp.height));
    const canvas = document.createElement("canvas");
    canvas.width = Math.round(bmp.width * scale);
    canvas.height = Math.round(bmp.height * scale);
    canvas.getContext("2d")!.drawImage(bmp, 0, 0, canvas.width, canvas.height);
    return canvas.toDataURL("image/jpeg", quality);
  } catch {
    return null;
  }
}

// 예산 버튼 — 눌러서 금액을 더한다 (직접 입력 없이 클릭만으로)
const BUDGET_STEPS = [10000, 50000, 100000];
// 희망 금액 '가격대' — 희망 금액부터 20% 위까지 (아래로는 보지 않는다). 예) 5만 원 → 5~6만 원, 10만 원 → 10~12만 원
const inBudgetRange = (price: number, budget: number) => price >= budget && price <= budget * 1.2;
// 대화형 추천 — 한 번에 보여줄 상품 수 (그 뒤에 '새로 추천받기' 카드)
const REC_COUNT = 5;
// 직접 입력 범위 — 1만 원 ~ 1,000만 원 (서버 검사와 같다)
const BUDGET_MIN = 10000;
const BUDGET_MAX = 10_000_000;
const won = (n: number) => `${n.toLocaleString("ko-KR")}원`;
// 버튼 안 짧은 금액 — 만 원 단위면 '5만원', 아니면 '55,000원'
const manwon = (n: number) => (n % 10000 === 0 ? `${n / 10000}만원` : won(n));

// 옆으로 넘기는 한 줄 (답 버튼·추천 상품 카드) — 넘치면 줄바꿈 대신 옆으로 밀어 본다
// · 휴대폰: 손가락으로 밀기
// · PC: 마우스 휠을 돌려도 옆으로 넘어가고(끝에 닿으면 화면 스크롤로), 양옆 화살표 버튼으로도 넘긴다
function ChipRow({ children, align = "end", innerClassName = "gap-2" }: { children: React.ReactNode; align?: "end" | "start"; innerClassName?: string }) {
  const ref = useRef<HTMLDivElement>(null);
  const [canLeft, setCanLeft] = useState(false);
  const [canRight, setCanRight] = useState(false);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const check = () => {
      setCanLeft(el.scrollLeft > 2);
      setCanRight(el.scrollLeft + el.clientWidth < el.scrollWidth - 2);
    };
    // 세로 휠 → 가로로 (넘길 게 남아 있을 때만, 끝이면 원래대로 화면이 움직이게)
    const onWheel = (e: WheelEvent) => {
      if (Math.abs(e.deltaY) <= Math.abs(e.deltaX)) return;
      const max = el.scrollWidth - el.clientWidth;
      if (max <= 0) return;
      const next = el.scrollLeft + e.deltaY;
      if ((e.deltaY > 0 && el.scrollLeft >= max - 1) || (e.deltaY < 0 && el.scrollLeft <= 0)) return;
      e.preventDefault();
      el.scrollLeft = Math.max(0, Math.min(max, next));
    };
    check();
    const ro = new ResizeObserver(check);
    ro.observe(el);
    el.addEventListener("scroll", check, { passive: true });
    el.addEventListener("wheel", onWheel, { passive: false });
    return () => {
      ro.disconnect();
      el.removeEventListener("scroll", check);
      el.removeEventListener("wheel", onWheel);
    };
  }, []);
  const go = (dir: 1 | -1) => ref.current?.scrollBy({ left: dir * ref.current.clientWidth * 0.7, behavior: "smooth" });
  const arrowCls =
    "hidden md:flex absolute top-1/2 -translate-y-1/2 z-10 w-8 h-8 items-center justify-center rounded-full bg-white border border-beige-200 shadow-sm text-gray-500 hover:text-gold-600 hover:border-gold-400 transition-colors";
  return (
    <div className="relative">
      <div
        ref={ref}
        className="no-scrollbar -mx-4 md:-mx-5 px-4 md:px-5 overflow-x-auto"
      >
        {/* 다 들어가면 오른쪽(손님 쪽)에 붙고, 넘치면 왼쪽부터 시작해 밀어서 본다 */}
        <div className={`flex w-max ${align === "end" ? "ml-auto" : ""} ${innerClassName}`}>{children}</div>
      </div>
      {/* PC — 양옆 넘기기 버튼 */}
      {canLeft && (
        <button type="button" onClick={() => go(-1)} aria-label="왼쪽으로 넘기기" className={`${arrowCls} -left-3`}>
          <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2.2}><path strokeLinecap="round" strokeLinejoin="round" d="M15.75 19.5 8.25 12l7.5-7.5" /></svg>
        </button>
      )}
      {canRight && (
        <button type="button" onClick={() => go(1)} aria-label="오른쪽으로 넘기기" className={`${arrowCls} -right-3`}>
          <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2.2}><path strokeLinecap="round" strokeLinejoin="round" d="m8.25 4.5 7.5 7.5-7.5 7.5" /></svg>
        </button>
      )}
    </div>
  );
}

// 화면에 그릴 말 한 줄
/** 사진 주문 — 사진 확인 결과 (같은 형태의 비슷한 우리 상품 가격대, 없으면 null) */
/** 사진 주문 — 손님 사진의 볼륨이 가장 가까운 우리 매장 볼륨 단계 (above: 가장 큰 단계보다도 큼) */
type PhotoInfo = { volume: { name: string; price: number; above: boolean } | null };

type Item =
  // ai — AI가 답한 말 (아래에 'AI 답변' 책임 표시)
  | { id: string; from: "shop"; text: string; ai?: boolean; inquiryId?: string }
  | { id: string; from: "shop"; photos: string[] }
  | { id: string; from: "shop"; summary: { label: string; value: string }[]; image?: string }
  | { id: string; from: "shop"; volume: VolumeRef[] }
  // 바로가기 버튼 (카카오톡으로 문의하기 · 전화하기 · 매장 위치 보기)
  | { id: string; from: "shop"; link: { href: string; label: string; kind?: "kakao" | "chat" | "tel" | "map" } }
  // 오늘 꽃 색상 — 색 동그라미와 이름
  | { id: string; from: "shop"; colors: string[] }
  | { id: string; from: "me"; text: string; onEdit?: () => void; tight?: boolean }
  | { id: string; from: "me"; image: string };

// 매장 첫 화면 — 꽃집과 메시지 나누듯 "어떤 방식으로 주문할지"부터 고른다.
// 추천은 맞춤주문, 직접 고르기·사진 주문은 메뉴판으로 넘어가고, '사장님 스타일'은 이 대화창에서 질문을 이어간다
/** 주문 정보 대화로 넘어갈 때 앞 대화가 위로 접히는 시간 */
const FOLD_MS = 420;

/** 첫 인사 사진에서 고른 상품으로 시작하는 대화 (손님 말 · 가게 대답) */
const introOption = (name: string): Option => ({
  text: `‘${name}’ 이걸로 할게요`,
  reply: "좋아요! 선물하실 분에 대해\n몇 가지만 여쭤볼게요.",
  flow: "intro",
  key: "intro",
});

export default function StoreWelcomeClient({ slug, companyName, logoImage, themeVars, consultEnabled, photos: basePhotos, photoProducts, photoPoolProducts = [], footer, sizeConfig, colorMinPrice = 0, photoMinPrice = 0, productTypes, products, logoNode, mobileBottomGap = 24, fromMenu = false, checkout, storePhone = null, returningFromPayment = false, faq, inquiry = false }: Props) {
  const router = useRouter();

  const menuHref = `/${slug}/menu`;
  const options: Option[] = [
    // 맞춤주문을 꺼 둔 매장은 사장님 스타일·추천·사진 주문을 받지 않는다 (모두 맞춤주문 결제 화면으로 이어진다)
    ...(consultEnabled
      ? [
          {
            text: "사장님 스타일로 예쁘게 부탁드려요",
            reply: "네! 가장 예쁜 꽃들로\n신경 써서 제작해드릴게요 💐\n몇 가지만 여쭤볼게요.",
            flow: "style" as const,
            key: "style" as const,
          },
          { text: "잘 모르겠어요, 추천해주세요", reply: "네, 좋아요! 몇 가지만 여쭤보고\n딱 맞는 꽃으로 추천해드릴게요 💐", flow: "recommend" as const, key: "recommend" as const },
          {
            text: "찾아본 사진이랑 비슷하게 하고 싶어요",
            reply: "좋아요! 찾아보신 사진의 분위기와\n비슷하게 만들어드릴게요 📷",
            flow: "photo" as const,
            key: "photo" as const,
          },
        ]
      : [
          // 맞춤주문을 꺼 둔 매장은 사진 주문도 결제 화면이 없어 메뉴판으로 안내
          {
            text: "찾아본 사진이랑 비슷하게 하고 싶어요",
            reply: "사진으로 주문하는 방법은 곧 열릴 예정이에요!\n메뉴에서 비슷한 분위기를 먼저 찾아봐 주세요 📷",
            href: menuHref,
            key: "photo" as const,
          },
        ]),
    // 메뉴판에서 '맞춤 상담'을 눌러 온 손님은 방금 메뉴판을 봤으니 빼고 (아래에서 거른다)
    { text: "사진 보고 직접 고를게요", reply: "네, 알겠습니다!\n참고할 수 있는 이미지 보여드릴게요!\n확인 후 주문해주세요 🌷", href: menuHref, key: "menu" as const },
  ].filter((o) => !(fromMenu && o.key === "menu"));

  // ── 대화 진행 상태 ──
  // 첫 인사가 몇 줄 나왔는지 (인사 → 사진 → 질문)
  // 첫 인사 사진 — 인기·추천 상품이 있으면 그중 무작위 3장 (모자라면 기본 순서 사진으로 채운다)
  // 첫 화면은 캐시되므로 서버가 아니라 여기(브라우저)에서 고른다 · 첫 그림은 기본 순서(서버와 같게), 바로 무작위로 바꾼다 (사진 말풍선은 0.45초 뒤에 나온다)
  const [introProducts, setIntroProducts] = useState<IntroProduct[] | null>(photoProducts ?? null);
  const photos = introProducts ? introProducts.map((p) => p.image_url) : basePhotos;
  useEffect(() => {
    if (photoPoolProducts.length === 0) return;
    const pool = photoPoolProducts.filter((p, i, a) => a.findIndex((x) => x.image_url === p.image_url) === i);
    for (let i = pool.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [pool[i], pool[j]] = [pool[j], pool[i]];
    }
    const picked = pool.slice(0, 3);
    for (const p of photoProducts ?? []) if (picked.length < 3 && !picked.some((x) => x.id === p.id)) picked.push(p);
    setIntroProducts(picked);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  // 첫 인사 사진 크게 보기 (몇 번째) · 사진에서 바로 주문할 상품 (생화 안내를 확인하면 주문 정보로)
  const [viewerIdx, setViewerIdx] = useState<number | null>(null);
  const [introPick, setIntroPick] = useState<IntroProduct | null>(null);

  // 첫 인사 순서: 인사 → (매장 작품 사진) → 주문 방식 질문
  // 메뉴판에서 '맞춤 상담'으로 온 손님은 인사·사진을 이미 봤으니 질문부터
  const intro: Item[] = fromMenu
    ? [{ id: "how", from: "shop", text: "예약·주문은 어떤 방식으로 하시겠어요?" }]
    : [
        { id: "hi", from: "shop", text: `안녕하세요, ${companyName}입니다.` },
        ...(photos.length > 0 ? [{ id: "photos", from: "shop" as const, photos }] : []),
        { id: "how", from: "shop", text: "예약·주문은 어떤 방식으로 하시겠어요?" },
      ];
  const introTotal = intro.length;
  const [introShown, setIntroShown] = useState(0);
  const [choice, setChoice] = useState<Option | null>(null);
  const [replied, setReplied] = useState(false);
  // 사장님 스타일 — 지금까지 물어본 질문 수와 받은 답
  const [asked, setAsked] = useState(0);
  const [answers, setAnswers] = useState<string[]>([]);
  const [budget, setBudget] = useState(0);
  // 금액을 눌러 직접 입력하는 중인지 (버튼으로 쌓는 것과 함께 쓴다)
  const [budgetTyping, setBudgetTyping] = useState(false);
  // 여러 개 고르는 질문에서 지금 골라 둔 것
  const [multiSel, setMultiSel] = useState<string[]>([]);
  // 글로 쓰는 질문에 지금 써 둔 답
  const [textAns, setTextAns] = useState("");
  // 요약 카드는 가게가 '입력 중'을 마친 뒤에 한 번만 나타난다 (답하자마자 떴다 사라지지 않게)
  const [summaryShown, setSummaryShown] = useState(false);
  // 입력 중 말풍선에 함께 보일 말 (예: '크기 확인 중')
  const [typingLabel, setTypingLabel] = useState<string | null>(null);
  // 요약을 보고 '이대로 주문할게요'를 눌렀는지 — 누른 뒤엔 답을 고칠 수 없다 (곧 결제 화면으로 넘어간다)
  const [confirmed, setConfirmed] = useState(false);
  const [typing, setTyping] = useState(true);
  // 찾아본 사진 — 보낸 사진(줄인 data URL, 이 탭에 보관)과 진행 상태
  const [refPreview, setRefPreview] = useState<string | null>(null);
  const [refFailed, setRefFailed] = useState(false);
  // 가게가 사진을 받았다고 답했는지 — 입력 중을 마친 뒤에만 보이게 (떴다 사라지지 않게)
  const [refAck, setRefAck] = useState(false);
  // 사진 주문 — 같은 매장·같은 형태의 비슷한 작품 가격대 (모르면 null)
  const [photoInfo, setPhotoInfo] = useState<PhotoInfo | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  // 생화 안내 — 사진 주문은 '이대로 주문할게요' 전에 한 번 보여준다
  const [showFlowerNotice, setShowFlowerNotice] = useState(false);
  const flow: Flow = choice?.flow ?? "style";
  // 추천 — 상품 카드를 보여줬는지, 고른 상품
  const [recShown, setRecShown] = useState(false);
  const [pickedRec, setPickedRec] = useState<RecProduct | null>(null);
  // 고른 상품을 생화 안내까지 확인했는지 — 확인하면 선물 용도를 묻는다
  const [recPicked, setRecPicked] = useState(false);
  // '새로 추천받기'로 이미 보여준 추천 상품 — 다음 추천에서 뺀다
  const [seenRecIds, setSeenRecIds] = useState<string[]>([]);
  // ── 대화 주문 (받는 정보·결제·완료) ──
  const [checkoutOrder, setCheckoutOrder] = useState<SingleOrder | null>(null);
  const [checkoutRequests, setCheckoutRequests] = useState("");
  // 결제창에서 돌아와 결제 단계부터 이어서 · 새로고침으로 되살린 완료
  const [checkoutResume, setCheckoutResume] = useState(false);
  const [restoredDone, setRestoredDone] = useState<Done | null>(null);
  // 받는 정보를 묻는 동안 앞 대화는 접어 둔다 (정리 카드만 보이게)
  const [showHistory, setShowHistory] = useState(false);
  const inCheckout = !!checkoutOrder || checkoutResume || !!restoredDone;
  // [이대로 주문할게요]를 누른 직후 — 앞 대화가 접히는 동안 (그다음 정리 카드만 남는다)
  const [folding, setFolding] = useState(false);
  const histRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!checkoutOrder || checkoutResume) return;
    setFolding(true);
    // 앞 대화를 위로 접는다 — 지금 보이는 화면 맨 위를 축으로 대화 전체가 위로 납작하게 접히며 사라진다
    const el = histRef.current;
    let anim: Animation | undefined;
    if (el && !window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      const axis = Math.max(0, window.scrollY + 64 - (el.getBoundingClientRect().top + window.scrollY));
      el.style.transformOrigin = `50% ${axis}px`;
      anim = el.animate(
        [
          { transform: "none", opacity: 1 },
          { transform: "translateY(-24px) scaleY(.04)", opacity: 0 },
        ],
        { duration: FOLD_MS, easing: "cubic-bezier(.55,0,.75,.4)", fill: "forwards" },
      );
    }
    const t = setTimeout(() => {
      setFolding(false);
      // 접힌 모양을 풀어 둔다 (이전 대화 보기로 펼치면 원래대로 보이게)
      anim?.cancel();
      if (el) el.style.transformOrigin = "";
      // 다 접혔으면 붙잡아 둔 대화 높이를 놓는다 (접는 동안 놓으면 페이지가 짧아져 화면이 튄다)
      if (colRef.current) colRef.current.style.minHeight = "";
      // 앞 대화가 사라졌다 — 새 장처럼 대화 맨 위에서 시작 (화면이 비어 있는 순간이라 튀어 보이지 않는다)
      window.scrollTo({ top: 0, behavior: "instant" });
    }, FOLD_MS);
    return () => { clearTimeout(t); anim?.cancel(); };
  }, [checkoutOrder, checkoutResume]);
  const BASE_QS = makeQuestions([...productTypes, "기타"])[flow];
  // 사장님 스타일·추천 — 희망 금액대(금액 ~ +20%)에 상품이 있는 분위기만 선택지로
  // 하나도 없으면 분위기를 묻지 않는다 (사장님 스타일은 '사장님에게 맡길게요'로 저장, 추천은 분위기 없이 추천)
  const moodBudget = flow === "photo" ? 0 : Number((answers[BASE_QS.findIndex((q) => q.key === "budget")] ?? "").replace(/\D/g, "")) || 0;
  // 사장님 스타일은 '색·사진 맞춤 최소 금액' 이상일 때만 분위기를 고른다 (모자라면 분위기도 사장님께)
  const styleMoodLocked = flow === "style" && photoMinPrice > 0 && moodBudget < photoMinPrice;
  const budgetMoods = styleMoodLocked ? [] : BASE_MOODS.filter((m) => products.some((p) => p.mood === m && inBudgetRange(p.price, moodBudget)));
  const QS = moodBudget > 0
    ? BASE_QS.flatMap((q) =>
        q.key !== "mood" ? [q] : budgetMoods.length === 0 ? [] : [{ ...q, options: flow === "style" ? [STYLE_MOOD_TRUST, ...budgetMoods] : budgetMoods }]
      )
    : BASE_QS;

  const timers = useRef<ReturnType<typeof setTimeout>[]>([]);
  const later = (ms: number, fn: () => void) => {
    timers.current.push(setTimeout(fn, ms));
  };
  const clearLater = () => {
    timers.current.forEach(clearTimeout);
    timers.current = [];
  };

  // 가게가 잠깐 입력하다 말을 보낸다
  const shopSays = (fn: () => void, wait = 650, label: string | null = null) => {
    setTyping(true);
    setTypingLabel(label);
    later(wait, () => {
      setTyping(false);
      setTypingLabel(null);
      fn();
    });
  };

  useEffect(() => {
    // 결제창에서 돌아왔거나 이미 주문을 마친 대화 — 인사 없이 보관해 둔 대화를 되살린다
    if (checkout && restoreChat()) return clearLater;
    // 한 줄씩 이어서 — 첫 말은 0.45초 뒤, 그다음부터 0.6초 간격
    for (let i = 1; i <= introTotal; i++) {
      later(450 + (i - 1) * 600, () => {
        setIntroShown(i);
        if (i === introTotal) setTyping(false);
      });
    }
    // 넘어갈 화면을 미리 받아 둔다
    router.prefetch(menuHref);
    if (consultEnabled) router.prefetch(`/${slug}/consult`);
    return clearLater;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // ── 대화 보관·되살리기 (결제창에 다녀오는 동안 · 주문을 마친 뒤 새로고침) ──
  const chatKey = `chat_state_${slug}`;
  const doneKey = `chat_done_${slug}`;
  type Snapshot = {
    v: 1;
    // 질문 없이 첫 화면 사진에서 바로 주문했으면 null
    choiceKey: Option["key"] | null;
    answers: string[];
    asked: number;
    photoInfo: PhotoInfo | null;
    pickedRec: RecProduct | null;
    recShown: boolean;
    seenRecIds: string[];
    order: SingleOrder;
    requests: string;
  };
  const makeSnap = (): Snapshot | null => {
    if (!checkoutOrder) return null;
    return {
      v: 1,
      choiceKey: choice?.key ?? null,
      answers,
      asked,
      photoInfo,
      pickedRec,
      recShown,
      seenRecIds,
      // 손님 사진(data URL)은 커서 따로 보관한 것을 쓴다
      order: { ...checkoutOrder, product: { ...checkoutOrder.product, image_url: checkoutOrder.product.id === PHOTO_PRODUCT_ID ? null : checkoutOrder.product.image_url } },
      requests: checkoutRequests,
    };
  };
  const saveChat = () => {
    const snap = makeSnap();
    if (!snap) return;
    try { sessionStorage.setItem(chatKey, JSON.stringify(snap)); } catch { /* 보관 실패해도 결제는 이어진다 (돌아오면 완료 말만) */ }
  };
  const readJson = <T,>(key: string): T | null => {
    try {
      const raw = sessionStorage.getItem(key);
      return raw ? (JSON.parse(raw) as T) : null;
    } catch {
      return null;
    }
  };
  /** 보관해 둔 대화를 되살린다 — 되살렸으면 true (인사·첫 질문을 건너뛴다) */
  const restoreChat = (): boolean => {
    const doneRec = readJson<{ snap: Snapshot | null; done: Done }>(doneKey);
    const snap = returningFromPayment ? readJson<Snapshot>(chatKey) : doneRec?.snap ?? null;
    if (!returningFromPayment && !doneRec) return false;
    setIntroShown(introTotal);
    setTyping(false);
    if (snap && snap.v === 1) {
      const o = snap.choiceKey === "intro" && snap.pickedRec ? introOption(snap.pickedRec.name) : options.find((x) => x.key === snap.choiceKey) ?? null;
      setChoice(o);
      setReplied(true);
      setAnswers(snap.answers);
      setAsked(snap.asked);
      setPhotoInfo(snap.photoInfo);
      const photo = readPhotoOrder(slug);
      if (o?.flow === "photo") { setRefPreview(photo); setRefAck(true); }
      setPickedRec(snap.pickedRec);
      setRecShown(snap.recShown);
      setRecPicked(!!snap.pickedRec);
      setSeenRecIds(snap.seenRecIds);
      setSummaryShown(true);
      setConfirmed(true);
      setCheckoutOrder({ ...snap.order, product: { ...snap.order.product, image_url: snap.order.product.id === PHOTO_PRODUCT_ID ? photo : snap.order.product.image_url } });
      setCheckoutRequests(snap.requests);
    }
    if (doneRec && !returningFromPayment) setRestoredDone(doneRec.done);
    setCheckoutResume(true);
    return true;
  };
  /** 처음 화면으로 — 보관한 대화·사진을 지우고 새로 시작 */
  const restartChat = () => {
    try {
      sessionStorage.removeItem(chatKey);
      sessionStorage.removeItem(doneKey);
      sessionStorage.removeItem(photoOrderKey(slug));
    } catch { /* 무시 */ }
    window.location.href = `/${slug}`;
  };

  // ── 궁금한 게 있어요 — 주문 방식을 고르기 전에 매장 설정으로 바로 답한다 ──
  // 답할 데이터가 있는 질문만 (배송 기능을 안 쓰면 배송비 질문 없음 등)
  type ShopPart = Item extends infer T ? (T extends { from: "shop" } ? Omit<T, "id"> : never) : never;
  const faqVolumes = productTypes.map((t) => ({ type: t, refs: volumeRefsForType(sizeConfig, t) })).filter((v) => v.refs.length > 0);
  const faqQuestions: { key: FaqKey; text: string; answer: () => ShopPart[] }[] = [];
  if (faq) {
    if (faqVolumes.length > 0) {
      faqQuestions.push({
        key: "volume",
        text: "금액대별 샘플 사진 보고 싶어요",
        answer: () =>
          faqVolumes.length === 1
            ? [{ from: "shop", text: `금액대별 ${faqVolumes[0].type} 볼륨감이에요!\n사진을 누르면 크게 볼 수 있어요.` }, { from: "shop", volume: faqVolumes[0].refs }]
            : [
                { from: "shop", text: "금액대별 볼륨감이에요!\n사진을 누르면 크게 볼 수 있어요." },
                ...faqVolumes.flatMap((v): ShopPart[] => [{ from: "shop", text: v.type }, { from: "shop", volume: v.refs }]),
              ],
      });
    }
    if (faq.colorPickEnabled) faqQuestions.push({ key: "colorPrice", text: "원하는 꽃 색 지정은 가능한가요?", answer: () => [{ from: "shop", text: colorPriceAnswer(faq) }] });
    if (faq.colorPickEnabled && faq.todayColors.length > 0) {
      faqQuestions.push({ key: "todayColors", text: "오늘 무슨 색 꽃 있어요?", answer: () => [{ from: "shop", text: "오늘은 이런 색 꽃이 들어왔어요!" }, { from: "shop", colors: faq.todayColors }] });
    }
    // 오늘 픽업 — 누른 순간의 시각으로 계산
    // 예약 가능한 시간 — 기본 픽업 시간 + 영업시간 외 픽업 시간만 짧게 (다른 날짜는 주문할 때)
    if (hasBusinessHours(faq)) faqQuestions.push({ key: "pickupTimes", text: "예약 가능한 시간 알려주세요", answer: () => [{ from: "shop", text: pickupTimesAnswer(faq) }] });
    // 배송비 — 배송 기능을 쓰는 매장만
    if (deliveryAvailable(faq)) faqQuestions.push({ key: "delivery", text: "배송 가능한가요?", answer: () => [{ from: "shop", text: deliveryAnswer(faq) }] });
    const placeQ = placeQuestion(faq);
    if (placeQ) {
      faqQuestions.push({
        key: "place",
        text: placeQ,
        answer: () => [
          { from: "shop", text: placeAnswer(faq) },
          ...(faq.locationUrl ? [{ from: "shop" as const, link: { href: faq.locationUrl, label: "매장 위치 보기", kind: "map" as const } }] : []),
        ],
      });
    }
    if (faq.kakaoChannelUrl || faq.phone) {
      faqQuestions.push({
        key: "contact",
        text: "이 외에 궁금한 건 어디로 문의해요?",
        answer: () => [
          { from: "shop", text: faq.kakaoChannelUrl && faq.phone ? "카카오톡이나 전화로\n편하게 문의해 주세요!" : faq.kakaoChannelUrl ? "카카오톡으로 편하게 문의해 주세요!" : "전화로 편하게 문의해 주세요!" },
          ...(faq.kakaoChannelUrl ? [{ from: "shop" as const, link: { href: faq.kakaoChannelUrl, label: "카카오톡으로 문의하기", kind: "chat" as const } }] : []),
          ...(faq.phone ? [{ from: "shop" as const, link: { href: telHref(faq.phone), label: `전화하기 ${faq.phone}`, kind: "tel" as const } }] : []),
        ],
      });
    }
  }
  // 질문 목록을 펼쳤는지 · 주고받은 말 · 이미 물어본 질문
  const [faqOpen, setFaqOpen] = useState(false);
  const [faqItems, setFaqItems] = useState<Item[]>([]);
  const [faqAsked, setFaqAsked] = useState<FaqKey[]>([]);
  const faqSeq = useRef(0);
  const faqPush = (parts: (ShopPart | { from: "me"; text: string })[]) => {
    const n = ++faqSeq.current;
    setFaqItems((prev) => [...prev, ...parts.map((p, k) => ({ ...p, id: `faq${n}-${k}` }) as Item)]);
    return `faq${n}-0`;
  };
  // 손님이 누른 뒤 가게 답이 나올 때까지 — 버튼을 감춰 둔다 (눌렀다 → 버튼이 잠깐 보였다 → 사라졌다 → 다시 나오는 깜빡임 없이)
  const [faqBusy, setFaqBusy] = useState(false);
  const faqReply = (parts: () => ShopPart[], wait: number) => {
    setFaqBusy(true);
    later(250, () =>
      shopSays(() => {
        faqPush(parts());
        setFaqBusy(false);
      }, wait)
    );
  };
  const openFaq = () => {
    holdHeight();
    setFaqOpen(true);
    faqPush([{ from: "me", text: "궁금한 게 있어요" }]);
    faqReply(() => [{ from: "shop", text: "네, 어떤 게 궁금하세요?" }], 600);
  };
  const askFaq = (q: (typeof faqQuestions)[number]) => {
    holdHeight();
    pinMsgRef.current = null;
    setFaqAsked((a) => [...a, q.key]);
    faqPush([{ from: "me", text: q.text }]);
    faqReply(q.answer, 750);
  };
  // 이제 주문할게요 — 주고받은 질문은 지우고 첫 화면(인사 · 주문 방식 질문)부터 다시
  const closeFaq = () => {
    clearLater();
    setTyping(false);
    setFaqBusy(false);
    setFaqOpen(false);
    setFaqItems([]);
    setFaqAsked([]);
    setContactOpen(false);
    setLastInquiry(null);
    pinMsgRef.current = null;
    if (colRef.current) colRef.current.style.minHeight = "";
    window.scrollTo({ top: 0, behavior: "smooth" });
  };
  // 직접 물어보기가 있으면 빠른 질문은 사진·색 칩처럼 AI가 글로 못 보여주는 것만 (예약·배송·위치는 AI가 답한다)
  const VISUAL_FAQ: FaqKey[] = ["volume", "colorPrice", "pickupTimes"];
  const faqLeft = faqQuestions.filter((q) => !faqAsked.includes(q.key) && (!inquiry || VISUAL_FAQ.includes(q.key)));

  // ── 직접 물어보기 — AI가 매장 설정·사장님 Q&A로 답할 수 있는 것만 답하고, 못 답하면 연락처를 받아 사장님에게 ──
  const [askText, setAskText] = useState("");
  /** 마지막 질문 (사장님에게 넘길 때) */
  const [lastInquiry, setLastInquiry] = useState<{ id: string; needsOwner: boolean } | null>(null);
  const [contactOpen, setContactOpen] = useState(false);
  const [contact, setContact] = useState({ name: "", phone: "", consent: false });
  const [contactBusy, setContactBusy] = useState(false);
  const [contactError, setContactError] = useState<string | null>(null);
  const [showConsent, setShowConsent] = useState(false);
  /** 넘긴 문의 — 다시 넘기지 않게 */
  const [forwardedIds, setForwardedIds] = useState<string[]>([]);
  const askInquiry = async () => {
    const q = askText.trim();
    if (!q || faqBusy) return;
    holdHeight();
    setAskText("");
    setContactOpen(false);
    // 아래 질문 칸에서 보내면 대화가 빠른 질문 버튼 위에 붙는다 — 방금 질문이 보이게 올린다
    // (대화 끝 기준 자동 스크롤 대신 — 아래 화면 위치 effect가 이 말풍선을 위쪽에 맞춘다)
    pinMsgRef.current = faqPush([{ from: "me", text: q }]);
    setFaqBusy(true);
    setTyping(true);
    let replies: ShopPart[] = [];
    if (inquiry === "preview") {
      await new Promise((r) => setTimeout(r, 700));
      setTyping(false);
      faqPush([{ from: "shop", text: "실제 매장에서는 사장님이 입력한 매장 정보와 저장해 둔 답변으로 AI가 바로 답해요.\n답하기 어려운 질문은 손님 연락처를 받아 사장님께 알림으로 전달해요." }]);
      setFaqBusy(false);
      return;
    }
    try {
      const res = await fetch("/api/inquiry/ask", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ slug, question: q, visitorId: getVisitorId() }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        replies = [{ from: "shop", text: data.error ?? "잠시 후 다시 물어봐 주세요." }];
      } else if (data.offTopic) {
        replies = [{ from: "shop", text: "꽃 주문이나 매장에 관한 질문만 답변드릴 수 있어요." }];
      } else {
        const answers = (data.parts ?? []) as { answer: string }[];
        // 책임 표시·'사장님께 직접 묻기'는 마지막 AI 말 아래에만
        replies = answers.map((p, k) => ({ from: "shop" as const, text: p.answer, ai: k === answers.length - 1, inquiryId: data.needsOwner ? undefined : data.id }));
        if (data.needsOwner) {
          replies.push({
            from: "shop",
            text: answers.length > 0
              ? "나머지는 사장님이 직접 답변드릴게요.\n연락처를 남겨 주시면 답변이 오면 알림톡으로 알려 드려요."
              : "이 질문은 사장님이 직접 답변드릴게요.\n연락처를 남겨 주시면 답변이 오면 알림톡으로 알려 드려요.",
          });
        }
        setLastInquiry({ id: data.id, needsOwner: !!data.needsOwner });
        if (data.needsOwner) setContactOpen(true);
      }
    } catch {
      replies = [{ from: "shop", text: "잠시 후 다시 물어봐 주세요." }];
    }
    setTyping(false);
    faqPush(replies);
    setFaqBusy(false);
  };
  const submitContact = async () => {
    if (!lastInquiry || contactBusy) return;
    setContactError(null);
    if (!contact.name.trim()) { setContactError("이름을 입력해 주세요."); return; }
    if (!/^01\d{8,9}$/.test(contact.phone.replace(/\D/g, ""))) { setContactError("휴대폰 번호를 확인해 주세요."); return; }
    if (!contact.consent) { setContactError("개인정보 수집·이용에 동의해 주세요."); return; }
    setContactBusy(true);
    try {
      const res = await fetch("/api/inquiry/forward", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id: lastInquiry.id, ...contact }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) { setContactError(data.error ?? "잠시 후 다시 시도해 주세요."); return; }
      holdHeight();
      setForwardedIds((ids) => [...ids, lastInquiry.id]);
      setContactOpen(false);
      faqPush([{ from: "shop", text: "문의가 접수됐어요!\n사장님이 답변하면 알림톡으로 알려 드릴게요." }]);
    } catch {
      setContactError("잠시 후 다시 시도해 주세요.");
    } finally {
      setContactBusy(false);
    }
  };

  const pick = (o: Option) => {
    // '사진 보고 직접 고를게요' — 대답 없이 바로 메뉴판으로
    if (o.key === "menu" && o.href) {
      router.push(o.href);
      return;
    }
    holdHeight();
    setChoice(o);
    later(250, () =>
      shopSays(() => {
        setReplied(true);
        // 답을 읽을 틈을 두고 넘어간다
        if (o.href) later(1400, () => router.push(o.href!));
        // 대화로 묻는 주문 — 첫 질문을 이어서
        else if (o.flow) later(500, () => shopSays(() => setAsked(1)));
      }, 750)
    );
  };

  // 찾아본 사진 보내기 — 먼저 손님 말풍선으로 보여 주고, 올라가면 가게가 받아서 질문을 이어간다
  const sendPhoto = async (file: File) => {
    setRefFailed(false);
    setRefAck(false);
    // 저장소에 올리지 않고 이 탭에 보관만 한다 — 결제가 승인되면 그때 서버가 올린다
    let data = await shrinkToDataUrl(file);
    const keep = (d: string) => {
      try {
        sessionStorage.setItem(photoOrderKey(slug), d);
        return true;
      } catch {
        return false;
      }
    };
    if (data && !keep(data)) {
      data = await shrinkToDataUrl(file, 1200, 0.8);
      if (data && !keep(data)) data = null;
    }
    if (!data) {
      later(200, () => shopSays(() => setRefFailed(true), 600));
      return;
    }
    holdHeight();
    // 보낸 사진이 이 질문의 답 — 가게가 사진을 확인(같은 형태의 비슷한 우리 상품 가격대)한 뒤 다음 질문으로
    setRefPreview(data);
    setPhotoInfo(null);
    setAnswers((a) => [...a.slice(0, asked - 1), "사진"]);
    setTyping(true);
    setTypingLabel("사진 확인 중");
    let info: PhotoInfo = { volume: null };
    // 고른 형태의 볼륨 기준이 2장 이상 있어야 비교할 수 있다 — 없으면 사진 확인 자체를 하지 않는다 (기타 포함)
    // (사장님이 사진을 안 넣은 단계는 가격이 맞는 같은 형태 상품 사진으로 대신 — 서버와 같은 규칙)
    const pickedType = ans("type");
    const comparable = volumeJudgeRefs(sizeConfig, pickedType, products).length >= 2;
    if (!comparable) {
      // 가격대를 못 낸 이유 확인용 (브라우저 개발자 도구 콘솔)
      console.info("[사진 가격대] 볼륨 참고 사진이 2장 미만이라 확인하지 않음:", pickedType);
      await new Promise((r) => setTimeout(r, 400));
    } else if (slug.startsWith("preview/")) {
      // 미리보기 — 실제로 사진을 보내지 않고 예시 결과로 (그 형태 볼륨 단계 중 가운데쯤)
      await new Promise((r) => setTimeout(r, 1000));
      const tiers = volumeRefsForType(sizeConfig, pickedType);
      const mid = tiers[Math.floor((tiers.length - 1) / 2)];
      info = { volume: mid ? { name: mid.name, price: mid.price, above: false } : { name: "중형", price: 80000, above: false } };
    } else try {
      // 판단에는 작은 사진이면 충분하다 (빠르게)
      const small = (await shrinkToDataUrl(file, 768, 0.8)) ?? data;
      const res = await fetch("/api/ai/photo-price", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ slug, image: small, productType: pickedType }),
      });
      if (res.ok) {
        const j = await res.json();
        if (j && "volume" in j) info = { volume: j.volume ?? null };
        console.info("[사진 가격대]", j?.reason, j?.volume ?? "가격 없음", j?.debug ?? "");
      }
    } catch (e) {
      /* 확인을 못 해도 주문은 이어진다 — 가격대만 생략 */
      console.info("[사진 가격대] 요청 실패", e);
    }
    setTypingLabel(null);
    setTyping(false);
    setPhotoInfo(info);
    // 다음 질문(희망 금액)의 처음 값 — 사진과 비슷한 볼륨 단계 가격
    if (info.volume) setBudget(Math.max(info.volume.price, photoMinPrice || 0));
    setRefAck(true);
    later(400, () => shopSays(() => setAsked(asked + 1), 650));
  };

  // 지금 질문에 답한다 → 다음 질문 (마지막이면 요약)
  const answer = (v: string) => {
    holdHeight();
    const next = [...answers.slice(0, asked - 1), v];
    setAnswers(next);
    // 추천 — 분위기(마지막 질문)까지 받으면 '어울리는 꽃 찾는 중...' 뒤에 상품 카드 (고르면 바로 주문으로)
    // (분위기를 묻지 않았으면 마지막 질문인 연령대 다음에)
    if (flow === "recommend" && asked >= QS.length) later(200, () => shopSays(() => setRecShown(true), 1300, "어울리는 꽃 찾는 중"));
    else if (asked < QS.length) later(200, () => shopSays(() => setAsked(asked + 1), 550));
    else later(200, () => shopSays(() => setSummaryShown(true), 700));
  };

  // 추천에서 고른 상품 — 생화 안내를 확인하면 사장님 스타일처럼 답을 정리해 보여주고 '이대로 주문할게요'
  const pickRec = () => {
    holdHeight();
    setShowFlowerNotice(false);
    setRecPicked(true);
    later(200, () => shopSays(() => setSummaryShown(true), 700));
  };

  // 첫 인사 사진에서 고른 상품으로 주문 — 선물 정보(어떤 날 · 받는 분 · 연령대)를 묻고 정리 카드 → 받는 정보·결제
  const orderIntroPick = () => {
    const p = introPick;
    setShowFlowerNotice(false);
    setIntroPick(null);
    if (!p) return;
    // 첫 인사가 다 나오기 전에 눌렀어도 인사는 마저 보여 두고 대화를 잇는다
    clearLater();
    setIntroShown(introTotal);
    setTyping(false);
    setPickedRec({
      id: p.id,
      name: p.name,
      price: p.price,
      original_price: p.original_price ?? null,
      image_url: p.image_url,
      product_type: p.product_type,
      mood: p.mood ?? null,
      is_recommended: false,
      is_popular: false,
      bag_included: p.bag_included,
      message_card_unavailable: p.message_card_unavailable,
      preservative_unavailable: p.preservative_unavailable,
      // 상품 옵션 — 채팅 주문에서 '옵션을 골라 주세요' 단계로 고른다
      options: p.options,
    });
    pick(introOption(p.name));
  };

  // 요약대로 주문 — 받은 답을 맞춤주문 마지막 단계(예약 확인·결제)로 넘긴다
  const CONFIRM_TEXT = "이대로 주문할게요";
  // 질문 순서가 주문마다 달라 key로 답을 찾는다
  const ans = (key: string) => {
    const v = answers[QS.findIndex((q) => q.key === key)];
    return v === SKIP ? "" : v ?? "";
  };
  // latest: 방금 받은 답까지 든 목록 (답하자마자 넘어갈 때 — 화면 상태는 아직 바뀌기 전이라)
  const confirm = (latest?: unknown) => {
    setShowFlowerNotice(false);
    setConfirmed(true);
    const list = Array.isArray(latest) ? (latest as string[]) : answers;
    const a = (key: string) => {
      const v = list[QS.findIndex((q) => q.key === key)];
      return v === SKIP ? "" : v ?? "";
    };
    // 추천 — 고른 상품과 대화 답을 맞춤주문 마지막 단계로
    const href = flow === "recommend" && pickedRec
      ? recommendOrderHref(slug, pickedRec.id, {
          purpose: a("purpose"),
          gender: a("gender"),
          age: a("age"),
          productType: a("type"),
          mood: a("mood"),
          budget: Number(a("budget").replace(/\D/g, "")),
        })
      : styleOrderHref(slug, {
      kind: flow === "photo" ? "photo" : "style",
      purpose: a("purpose"),
      gender: a("gender"),
      age: a("age"),
      productType: a("type"),
      // 찾아본 사진은 분위기를 묻지 않고 '보낸 사진 분위기'로 고정
      // 사장님 스타일은 그 금액대에 분위기가 없어 묻지 않았으면 '사장님에게 맡길게요'
      mood: flow === "photo" ? PHOTO_MOOD_SAME : a("mood") || STYLE_MOOD_TRUST,
      budget: Number(a("budget").replace(/\D/g, "")),
      // 사장님 스타일 — 피하고 싶은 것 (결제 화면 요청 사항 맨 위에 글로 들어간다)
      avoid: a("avoid"),
      // 찾아본 사진 — 특히 참고할 부분
      similar: a("similar"),
    });
    // 대화 주문 — 받는 정보·결제·완료까지 이 대화에서 (미리보기 등 매장 설정이 없으면 예전처럼 주문 화면으로)
    if (checkout && !slug.startsWith("preview/")) {
      const budgetN = Number(a("budget").replace(/\D/g, ""));
      // 추천·첫 인사 사진 — 고른 상품으로 주문
      const picked = (flow === "recommend" || flow === "intro") && pickedRec ? pickedRec : null;
      const mood = flow === "photo" ? PHOTO_MOOD_SAME : flow === "intro" ? picked?.mood ?? "" : flow === "recommend" ? a("mood") : a("mood") || STYLE_MOOD_TRUST;
      const taste = {
        ...EMPTY_FORM,
        purpose: a("purpose"),
        purposeCustom: a("purpose") === "기타" ? "기타" : "",
        recipientGender: a("gender"),
        recipientAge: a("age"),
        productType: a("type") || picked?.product_type || "",
        mood,
        // 희망 금액을 묻지 않은 주문(첫 인사 사진)은 비워 둔다
        budget: budgetN > 0 ? "기타" : "",
        budgetCustom: budgetN > 0 ? String(budgetN / 10000) : "",
      };
      const product =
        picked
          ? applyOptions({
              // 상품 옵션은 기본 선택으로 (금액 포함)
              options: picked.options,
              id: picked.id,
              name: picked.name,
              price: picked.price,
              original_price: picked.original_price ?? null,
              product_type: picked.product_type,
              image_url: picked.image_url,
              bag_included: picked.bag_included ?? false,
              message_card_unavailable: picked.message_card_unavailable ?? false,
              preservative_unavailable: picked.preservative_unavailable ?? false,
            })
          : makeStyleProduct({ kind: flow === "photo" ? "photo" : "style", productType: a("type"), mood, budget: budgetN, refImage: flow === "photo" ? readPhotoOrder(slug) : null });
      setCheckoutRequests(picked ? "" : styleOrderRequests({ avoid: a("avoid"), similar: a("similar") }));
      // 접기 시작을 같은 순간에 — 한 박자라도 앞 대화가 먼저 빠지면 페이지가 짧아져 화면이 튄다
      setFolding(true);
      setCheckoutOrder({ kind: "single", product, quantity: 1, taste, orderPath: flow === "intro" ? "intro_photo" : "recommend" });
      return;
    }
    // 멘트 없이 바로 주문 화면으로
    router.push(href);
  };

  // 이미 보낸 답을 눌러 그 질문부터 다시 고른다
  const editFrom = (qIdx: number) => {
    clearLater();
    setTyping(false);
    setAnswers((a) => a.slice(0, qIdx));
    setAsked(qIdx + 1);
    setSummaryShown(false);
    setTypingLabel(null);
    // 추천 상품은 지운다 (추천은 모든 질문 다음이라 어떤 답을 고쳐도 다시 추천) — 첫 인사 사진에서 고른 상품은 그대로
    if (flow !== "intro") {
      setRecShown(false);
      setPickedRec(null);
      setRecPicked(false);
      setSeenRecIds([]);
    }
    if (QS[qIdx].budget) {
      const prev = answers[qIdx];
      setBudget(prev ? Number(prev.replace(/\D/g, "")) : 0);
    }
    if (QS[qIdx].multi) {
      const prev = answers[qIdx];
      setMultiSel(prev && prev !== SKIP ? prev.split(", ") : []);
    }
    if (QS[qIdx].text) {
      const prev = answers[qIdx];
      setTextAns(prev && prev !== SKIP ? prev : "");
    }
    // 사진 질문이나 그 앞부터 다시 고르면 사진도 다시 받는다
    const photoIdx = QS.findIndex((q) => q.photo);
    if (photoIdx >= 0 && qIdx <= photoIdx) {
      setRefPreview(null);
      setRefAck(false);
      setRefFailed(false);
      setPhotoInfo(null);
    }
  };

  // 추천에서 고른 상품을 다시 고른다 — 상품 카드로 돌아간다
  const editRec = () => {
    clearLater();
    setTyping(false);
    setTypingLabel(null);
    // 답은 그대로 두고 추천 카드로 (추천은 마지막 질문 다음)
    setAsked(QS.length);
    setPickedRec(null);
    setRecPicked(false);
    setSummaryShown(false);
  };

  // 볼륨감 참고 이미지 — 고른 형태에 사장님이 넣어 둔 것
  // 사진 주문은 최소 금액보다 싼 단계는 뺀다 (그 금액으로는 주문할 수 없어서)
  const volumeRefs = volumeRefsForType(sizeConfig, ans("type")).filter((r) => flow !== "photo" || !photoMinPrice || r.price >= photoMinPrice);
  // 분위기를 사진으로 — 그 분위기의 매장 상품 중 고른 형태이면서 희망 금액에 가장 가까운 것 한 장
  // (같은 금액대 상품 사진이라 분위기와 함께 크기도 가늠할 수 있다 — 가격은 보여주지 않고 분위기만)
  const moodPick = (mood: string) => {
    const t = ans("type");
    const b = Number(ans("budget").replace(/\D/g, "")) || 0;
    const pool = products.filter((p) => p.mood === mood && p.image_url);
    pool.sort(
      (x, y) =>
        Number(y.product_type === t) - Number(x.product_type === t) ||
        Math.abs(x.price - b) - Math.abs(y.price - b) ||
        // 금액 차이가 같으면 희망 금액을 넘지 않는 쪽
        Number(x.price > b) - Number(y.price > b) ||
        Number(y.is_recommended || y.is_popular) - Number(x.is_recommended || x.is_popular)
    );
    return pool[0] ?? null;
  };
  // 추천 상품 — 고른 분위기의 상품 중에서 형태·희망 금액에 맞는 4개 (모자라면 다른 분위기에서 채운다)
  // 5개 — '새로 추천받기'를 누르면 이미 보여준 상품은 빼고 다시 고른다
  const recommendForChat = () => {
    const opts = { productType: ans("type"), mood: ans("mood"), budget: Number(ans("budget").replace(/\D/g, "")) || 0 };
    const pool = products.filter((p) => !seenRecIds.includes(p.id));
    const first = recommendProducts(pool.filter((p) => p.mood === opts.mood), opts, REC_COUNT);
    if (first.length >= REC_COUNT) return first;
    const rest = recommendProducts(pool.filter((p) => !first.includes(p)), opts, REC_COUNT - first.length);
    return [...first, ...rest];
  };

  const recs = recShown ? recommendForChat() : [];
  // 아직 안 보여준 상품이 남아 있을 때만 '새로 추천받기'
  const canRefreshRecs = recs.length > 0 && products.some((p) => !seenRecIds.includes(p.id) && !recs.some((r) => r.id === p.id));
  const refreshRecs = () => {
    const shown = recs.map((r) => r.id);
    shopSays(() => setSeenRecIds((prev) => [...prev, ...shown]), 900, "다른 꽃 찾는 중");
  };
  // 사진 주문 — 최소 금액보다 낮으면 금액을 보낼 수 없다
  const photoBudgetShort = flow === "photo" && photoMinPrice > 0 && budget > 0 && budget < photoMinPrice;
  // 직접 입력한 금액 — 1만 원 이상, 천 원 단위만 받는다 (저장·통계가 '5.5만원'처럼 만 원 단위로 다룬다)
  const budgetTooSmall = budget > 0 && budget < BUDGET_MIN;
  const budgetNotRound = budget > 0 && budget % 1000 !== 0;

  // ── 화면에 그릴 대화 ──
  const items: Item[] = [];
  items.push(...intro.slice(0, introShown));
  // 주문 방식을 고르기 전에 주고받은 '궁금한 게 있어요'
  items.push(...faqItems);
  if (choice) items.push({ id: "choice", from: "me", text: choice.text });
  if (choice && replied) items.push({ id: "reply", from: "shop", text: choice.reply });
  for (let i = 0; i < asked; i++) {
    const q = QS[i];
    if (q.photo) {
      // 찾아본 사진 — 앞에서 고른 형태로 부탁하고, 보낸 사진 → 가게 답 (못 보냈으면 다시 부탁)
      const t = ans("type");
      items.push({ id: `q${i}`, from: "shop", text: `좋아요! 찾아보신 ${t && t !== "기타" ? t : "꽃"} 사진을 보내주세요 📷` });
      if (refPreview && answers[i] !== undefined) items.push({ id: "ref", from: "me", image: refPreview });
      if (refFailed) items.push({ id: "ref-fail", from: "shop", text: "사진을 불러오지 못했어요 😢\n다른 사진으로 다시 보내주시겠어요?" });
      if (refAck) {
        // 사진을 보고 → 볼륨으로 가늠한 가격 → 분위기 약속(마지막 말이 다음 질문 '얼마에 맞춰서'로 이어진다)
        const v = photoInfo?.volume;
        const mood = "사진과 비슷한 분위기로 준비해 드릴게요.";
        if (v) {
          // 단계 이름에 형태가 없으면 붙인다 (예: 중대형 → 중대형 꽃다발)
          const t = ans("type");
          const label = t && !v.name.includes(t) ? `${v.name} ${t}` : v.name;
          const price = v.above ? `${label}(${manwon(v.price)}) 이상이에요.` : `${label}(${manwon(v.price)}) 정도예요.`;
          // 그 단계가 사진 주문 최소 금액보다 낮으면 — 금액 칸이 최소 금액부터 시작하니 같은 말풍선에 덧붙인다
          const min = photoMinPrice && v.price < photoMinPrice ? `\n사진 주문은 ${manwon(photoMinPrice)}부터 가능해요.` : "";
          items.push({ id: "ref-ok", from: "shop", text: `예쁜 사진이네요!\n볼륨만 보면 ${price}${min}` });
          items.push({ id: "ref-mood", from: "shop", text: mood });
        } else {
          // 볼륨을 가늠하지 못했으면 — 약속을 먼저, 카카오 채널이 있을 때만 문의 안내 (없으면 말없이 다음 질문)
          items.push({ id: "ref-ok", from: "shop", text: `예쁜 사진이네요!\n${mood.replace("\n", " ")}` });
          if (footer.kakaoChannelUrl) {
            items.push({ id: "ref-price", from: "shop", text: "가격이 궁금하시면 매장에 문의해 주세요." });
            items.push({ id: "ref-kakao", from: "shop", link: { href: footer.kakaoChannelUrl, label: "카카오톡으로 문의하기" } });
          }
        }
      }
      continue;
    }
    // 희망 금액을 묻기 전에 — 볼륨감 참고 이미지 (사장님이 넣어 둔 경우만)
    if (q.volume && volumeRefs.length > 0) {
      items.push({ id: `vol-intro${i}`, from: "shop", text: "금액 정하실 때 참고하시라고\n볼륨감 참고 이미지 보여드릴게요!" });
      items.push({ id: `vol${i}`, from: "shop", volume: volumeRefs });
    }
    items.push({ id: `q${i}`, from: "shop", text: q.ask });
    if (answers[i] !== undefined) items.push({ id: `a${i}`, from: "me", text: q.budget
          ? // 추천은 예산을 묻는 말이라 '생각하고 있어요', 사장님 스타일·사진 주문은 제작 금액이라 '맞춰주세요'
            flow === "recommend" ? `${answers[i]} 정도 생각하고 있어요` : `${answers[i]}에 맞춰주세요`
          : (q.multi || q.multiSay) && answers[i] !== SKIP
            ? `${answers[i].replace(/, /g, "·")}${q.multiSay ?? ""}`
            : answers[i] === SKIP && q.skipLabel
              ? q.skipLabel
              : (q.short?.[answers[i]] ?? answers[i]), onEdit: confirmed ? undefined : () => editFrom(i) });
    // 추천 — 마지막 질문(분위기, 분위기를 안 물었으면 연령대) 다음에 상품 카드 안내, 고른 상품
    if (flow === "recommend" && i === QS.length - 1 && recShown) {
      items.push({
        id: "rec-intro",
        from: "shop",
        text: recs.length > 0 ? "이런 꽃은 어떠세요? 💐\n마음에 드는 걸 골라주세요." : "아직 추천해드릴 상품이 없어요 😢\n메뉴에서 직접 둘러봐 주시겠어요?",
      });
      if (recPicked && pickedRec) {
        // 고른 상품은 글로만 — 사진은 아래 요약 카드('이렇게 준비해드릴게요!')에 넣는다
        items.push({ id: "rec-pick", from: "me", text: `‘${pickedRec.name}’ 이걸로 할게요`, onEdit: confirmed ? undefined : editRec });
      }
    }
  }
  if (summaryShown) {
    items.push({
      id: "summary",
      from: "shop",
      // 분위기를 맡겼으면 요약에는 짧게 ('사장님 스타일' / '보낸 사진 분위기')
      summary: [
        // 사진은 요약 카드 위에 그대로 보여 줘서 줄에서는 뺀다
        ...QS.flatMap((q, i) => (q.photo ? [] : [{
          label: q.label,
          value: answers[i] === SKIP ? (q.skipLabel === "없어요" ? "없음" : q.key === "similar" ? "전체 느낌" : "-") : SUMMARY_MOOD[answers[i]] ?? answers[i],
        }])),
        // 찾아본 사진 — 묻지 않은 분위기도 요약에는 보여 준다 (예산 앞에)
      ]
        .flatMap((r) => (flow === "photo" && r.label === "희망 금액" ? [{ label: "분위기", value: SUMMARY_MOOD[PHOTO_MOOD_SAME] }, r] : [r]))

        // 추천 — 고른 상품을 맨 아래에
        .concat((flow === "recommend" || flow === "intro") && pickedRec ? [{ label: "고른 상품", value: pickedRec.name }] : []),
      // 요약 카드 위 사진 — 사진 주문은 보낸 사진, 추천은 고른 상품 사진
      image: flow === "photo" ? refPreview ?? undefined : flow === "recommend" || flow === "intro" ? pickedRec?.image_url ?? undefined : undefined,
    });
  }
  // 요약을 보고 주문
  if (confirmed) items.push({ id: "confirm", from: "me", text: CONFIRM_TEXT });

  // 받는 정보를 묻는 동안은 앞 대화를 모두 접는다 (고른 내용은 위 요약 줄에 있다 · 이전 대화 보기로 펼친다)
  const shownItems = inCheckout && !showHistory && !folding ? [] : items;

  // 지금 답을 기다리는 질문
  const current = !typing && asked > 0 && answers.length < asked && !inCheckout ? QS[asked - 1] : null;
  // 사진을 기다리는 중 (가게가 부탁한 뒤 · 아직 못 받았을 때)
  const waitingPhoto = !!current?.photo;
  const showLanding = !typing && !faqBusy && introShown >= introTotal && !choice && !inCheckout;

  // ── 화면 위치: 위로만, 한 번만 (주문 정보 대화와 같게) ──
  // 답을 고르면 답 버튼이 사라진 자리는 빈 공간으로 남기고(대화 높이를 붙잡아 둔다 — 페이지가 짧아져 화면이 끌려 내려가지 않게)
  // 내 답 · 입력 중 · 다음 질문이 그 자리에 이어 붙는다. 대화 끝이 기준선(PC 위에서 2/3 · 모바일 화면 아래)을 넘을 때만 위로 올린다.
  const endRef = useRef<HTMLDivElement>(null);
  const colRef = useRef<HTMLDivElement>(null);
  /** 직접 물어본 질문 말풍선 — 있으면 대화 끝 대신 이 말풍선이 화면 위쪽에 오게 */
  const pinMsgRef = useRef<string | null>(null);
  const holdHeight = () => {
    const col = colRef.current;
    if (col) col.style.minHeight = `${col.offsetHeight}px`;
  };
  useEffect(() => {
    const el = endRef.current;
    // 주문 방식을 고르기 전에도 '궁금한 게 있어요'를 주고받았으면 같은 규칙으로
    if ((!choice && faqItems.length === 0) || !el || inCheckout) return;
    const pinned = pinMsgRef.current ? document.querySelector(`[data-msg-id="${pinMsgRef.current}"]`) : null;
    if (pinned) {
      // 직접 물어본 질문 — 그 말풍선을 화면 위쪽(상단 띠 아래)에
      window.scrollTo({ top: window.scrollY + pinned.getBoundingClientRect().top - 120, behavior: "smooth" });
    } else {
      const line = window.innerWidth < 768 ? window.innerHeight - mobileBottomGap : window.innerHeight * (2 / 3);
      const d = el.getBoundingClientRect().top - line;
      if (d > 2) window.scrollTo({ top: window.scrollY + d, behavior: "smooth" });
    }
    // 다음 질문까지 붙어 붙잡아 둔 높이를 채웠으면 놓는다
    const col = colRef.current;
    if (col && col.style.minHeight && !typing) {
      const natural = el.getBoundingClientRect().bottom - col.getBoundingClientRect().top;
      if (natural >= parseFloat(col.style.minHeight)) col.style.minHeight = "";
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [items.length, typing, current, choice, faqOpen]);

  // 가게 프로필 — 로고가 있으면 로고, 없으면 가게 이름 첫 글자
  const avatar = (
    <span className="shrink-0 w-10 h-10 md:w-11 md:h-11 rounded-full bg-white border border-beige-200 overflow-hidden flex items-center justify-center">
      {logoImage ? (
        <Image src={logoImage} alt="" width={44} height={44} className="w-full h-full object-contain p-1" />
      ) : (
        <span className="text-gold-600 font-semibold text-base">{companyName.slice(0, 1)}</span>
      )}
    </span>
  );
  const avatarGap = <span className="shrink-0 w-10 md:w-11" />;

  // 가게 말이 연달아 오면 프로필·이름은 첫 말풍선에만
  const isFirstOfRun = (i: number) => shownItems[i].from === "shop" && (i === 0 || shownItems[i - 1].from !== "shop");
  const lastIsShop = shownItems.length > 0 && shownItems[shownItems.length - 1].from === "shop";

  const bubbleText = "text-[16px] md:text-[17px] leading-relaxed";
  // 손님 답장 후보 (오른쪽, 테두리만)
  const replyBtn = `welcome-in break-keep px-4 py-2.5 rounded-2xl rounded-br-md bg-white border border-gold-400 text-gold-600 font-medium ${bubbleText} hover:bg-gold-500 hover:border-gold-500 hover:text-white active:scale-[0.97] transition-colors`;

  return (
    <div className="min-h-dvh flex flex-col bg-beige-100" style={themeVars as React.CSSProperties}>
      <style>{`
        @keyframes welcome-in { from { opacity: 0; transform: translateY(6px); } to { opacity: 1; transform: none; } }
        .welcome-in { animation: welcome-in .28s ease-out both; }
        @keyframes welcome-dot { 0%, 80%, 100% { opacity: .25; } 40% { opacity: 1; } }
        .welcome-dot { animation: welcome-dot 1.2s infinite; }
        /* ③ 고른 내용이 요약 줄로 모인다 — 요약 줄이 금빛으로 커졌다 제자리로 */
        @keyframes summary-gather {
          0% { opacity: 0; transform: translateY(-6px) scale(1.06); background-color: rgb(226 205 160 / 0.9); }
          45% { opacity: 1; transform: none; background-color: rgb(236 220 186 / 0.95); }
          100% { opacity: 1; transform: none; }
        }
        .summary-gather { animation: summary-gather .9s cubic-bezier(.2,.8,.2,1) both; transform-origin: center top; }
        /* 새 대화는 아래에서 부드럽게 올라온다 */
        @keyframes chat-rise { from { opacity: 0; transform: translateY(18px); } to { opacity: 1; transform: none; } }
        .chat-rise { animation: chat-rise .45s cubic-bezier(.2,.8,.2,1) both; }
        @media (prefers-reduced-motion: reduce) { .summary-gather, .chat-rise { animation-duration: .01s; } }
        /* 모바일에서 화면을 끝까지 당겼을 때 헤더 위·푸터 아래로 보이는 바탕을 헤더·푸터와 같은 흰색으로 (이 화면에서만) */
        html, body { background-color: #fff; }
      `}</style>

      {/* 상단 로고 */}
      <header className="h-16 md:h-24 flex items-center justify-center bg-white border-b border-gray-100 shrink-0">
        {/* 로고를 누르면 처음부터 다시 상담 (이 화면을 새로 연다) */}
        <a href={`/${slug}`} aria-label="처음부터 다시 상담하기" className="flex items-center">
        {logoNode ?? (logoImage ? (
          <Image src={logoImage} alt={companyName} width={240} height={48} className="object-contain h-12 w-auto md:h-14" priority />
        ) : (
          <span className="font-light tracking-widest text-gold-500 text-2xl md:text-3xl">{companyName}</span>
        ))}
        </a>
      </header>

      {/* 대화 */}
      {/* 모바일 — 대화창처럼 보이도록 푸터는 손님이 직접 끝까지 내려야 보이게:
          대화 칸을 최소 '큰 화면 높이(주소창이 접힌 높이, lvh) - 헤더 + 여유'로 잡고, 아래 여백도 넉넉히 둔다
          (아이폰은 주소창이 접히면 화면이 길어져 dvh 기준이면 푸터가 살짝 보인다) */}
      <main
        className={`flex-1 w-full max-w-lg mx-auto px-4 md:px-5 pt-4 md:pt-8 min-h-[calc(100lvh-4rem+48px)] md:min-h-0 pb-[var(--chat-pb)] ${choice ? "md:pb-[36dvh]" : "md:pb-16"}`}
        style={{ "--chat-pb": `${mobileBottomGap + 80}px` } as React.CSSProperties}
      >
        <div ref={colRef} className="flex flex-col gap-1.5">
          {/* 받는 정보를 묻는 동안 — 앞 대화 펼치기/접기 */}
          {inCheckout && items.length > 0 && !folding && (
            <button type="button" onClick={() => setShowHistory((v) => !v)} className="welcome-in self-center mb-2 px-3 py-1.5 rounded-full bg-white/70 text-[13px] text-gray-500 hover:text-gray-700">
              {showHistory ? "이전 대화 접기 ▴" : "이전 대화 보기 ▾"}
            </button>
          )}
          <div ref={histRef} className="flex flex-col gap-1.5">
          {shownItems.map((m, i) => (
            <div key={m.id} data-msg-id={m.id}>
            {m.from === "shop" ? (
              <div key={m.id} className={`welcome-in flex items-start gap-2.5 ${isFirstOfRun(i) && i > 0 ? "mt-4" : ""}`}>
                {isFirstOfRun(i) ? avatar : avatarGap}
                <div className="min-w-0 flex-1">
                  {isFirstOfRun(i) && <p className="text-[13px] text-gray-500 mb-1">{companyName}</p>}
                  {"photos" in m ? (
                    // 매장 작품 사진 — 메시지로 사진을 보내온 것처럼
                    <div className="flex gap-1 w-full max-w-[300px] rounded-2xl overflow-hidden">
                      {m.photos.map((src, pi) =>
                        introProducts ? (
                          // 누르면 크게 보며 상품 정보 · 바로 주문
                          <button
                            key={src}
                            type="button"
                            onClick={() => setViewerIdx(pi)}
                            aria-label={`${introProducts[pi]?.name ?? "작품"} 크게 보기`}
                            className="group relative flex-1 aspect-[4/5] bg-beige-200 overflow-hidden"
                          >
                            {/* 첫 화면에서 가장 먼저 보이는 그림이라 먼저 불러온다 (작은 사진 3장) */}
                            <StoreImage thumb src={src} alt="" fill sizes="120px" priority className="object-cover group-hover:scale-[1.03] transition-transform" />
                            {/* 누를 수 있다는 작은 표시 */}
                            <span aria-hidden className="absolute right-1.5 bottom-1.5 w-5 h-5 rounded-full bg-black/35 text-white flex items-center justify-center">
                              <svg className="w-3 h-3" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2.5}>
                                <path strokeLinecap="round" strokeLinejoin="round" d="m21 21-5.2-5.2M10.5 18a7.5 7.5 0 1 0 0-15 7.5 7.5 0 0 0 0 15ZM10.5 7.5v6m3-3h-6" />
                              </svg>
                            </span>
                          </button>
                        ) : (
                          <div key={src} className="relative flex-1 aspect-[4/5] bg-beige-200">
                            <StoreImage thumb src={src} alt="" fill sizes="120px" priority className="object-cover" />
                          </div>
                        ),
                      )}
                    </div>
                  ) : "volume" in m ? (
                    // 볼륨감 참고 이미지 — 한 줄로 옆으로 밀어 본다 (누르면 크게)
                    <ChipRow align="start" innerClassName="gap-2 pr-1">
                      <VolumeRefs refs={m.volume} />
                    </ChipRow>
                  ) : "link" in m ? (
                    (m.link.kind ?? "kakao") === "kakao" ? (
                      // 카카오톡 문의 바로가기 — 카카오 노란 버튼
                      <a
                        href={m.link.href}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-2 px-4 py-2.5 rounded-2xl rounded-tl-md bg-[#FEE500] text-[#191919] font-medium text-[15px] hover:brightness-95 transition"
                      >
                        <svg width="16" height="16" viewBox="0 0 24 24" fill="#191919" aria-hidden><path d="M12 3C6.477 3 2 6.477 2 10.832c0 2.838 1.793 5.325 4.5 6.774L5.5 21l3.868-2.06C10.2 19.3 11.09 19.5 12 19.5c5.523 0 10-3.477 10-7.832C22 6.477 17.523 3 12 3z" /></svg>
                        {m.link.label}
                      </a>
                    ) : (
                      // 궁금한 게 있어요의 카카오톡 문의 · 전화하기 · 매장 위치 보기 — 다른 말풍선과 어울리는 흰 버튼 (카카오톡은 로고 없이)
                      <a
                        href={m.link.href}
                        {...(m.link.kind === "tel" ? {} : { target: "_blank", rel: "noopener noreferrer" })}
                        className="inline-flex items-center gap-2 px-4 py-2.5 rounded-2xl rounded-tl-md bg-white border border-gold-400 text-gold-600 font-medium text-[15px] hover:bg-gold-500 hover:text-white transition-colors"
                      >
                        {m.link.kind === "chat" ? (
                          // 카카오톡 말풍선 모양 — 전화 아이콘처럼 글자색 한 가지로 (마우스를 올리면 함께 흰색)
                          <svg className="w-4 h-4" viewBox="0 0 24 24" fill="currentColor" aria-hidden><path d="M12 3C6.477 3 2 6.477 2 10.832c0 2.838 1.793 5.325 4.5 6.774L5.5 21l3.868-2.06C10.2 19.3 11.09 19.5 12 19.5c5.523 0 10-3.477 10-7.832C22 6.477 17.523 3 12 3z" /></svg>
                        ) : m.link.kind === "tel" ? (
                          <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2} aria-hidden><path strokeLinecap="round" strokeLinejoin="round" d="M2.25 6.75c0 8.284 6.716 15 15 15h2.25a2.25 2.25 0 0 0 2.25-2.25v-1.372c0-.516-.351-.966-.852-1.091l-4.423-1.106c-.44-.11-.902.055-1.173.417l-.97 1.293c-.282.376-.769.542-1.21.38a12.035 12.035 0 0 1-7.143-7.143c-.162-.441.004-.928.38-1.21l1.293-.97c.363-.271.527-.734.417-1.173L6.963 3.102a1.125 1.125 0 0 0-1.091-.852H4.5A2.25 2.25 0 0 0 2.25 4.5v2.25Z" /></svg>
                        ) : (
                          <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2} aria-hidden><path strokeLinecap="round" strokeLinejoin="round" d="M15 10.5a3 3 0 1 1-6 0 3 3 0 0 1 6 0Z" /><path strokeLinecap="round" strokeLinejoin="round" d="M19.5 10.5c0 7.142-7.5 11.25-7.5 11.25S4.5 17.642 4.5 10.5a7.5 7.5 0 1 1 15 0Z" /></svg>
                        )}
                        {m.link.label}
                      </a>
                    )
                  ) : "colors" in m ? (
                    // 오늘 꽃 색상 — 색 동그라미와 이름 (흰색은 테두리로 보이게)
                    <div className="inline-flex flex-wrap gap-x-3 gap-y-2 max-w-[300px] px-4 py-3 rounded-2xl rounded-tl-md bg-white">
                      {m.colors.map((c) => (
                        <span key={c} className="inline-flex items-center gap-1.5 text-[15px] text-gray-800">
                          <span
                            className={`w-4 h-4 rounded-full shrink-0 border ${c === "흰색" ? "border-gray-300" : "border-black/5"}`}
                            style={{ backgroundColor: FLOWER_COLOR_MAP[c] ?? "#a8a29e" }}
                          />
                          {c}
                        </span>
                      ))}
                    </div>
                  ) : "summary" in m ? (
                    // 받은 답 정리 — 사장님이 주문 내용을 받아 적은 메모처럼
                    <div className="w-full max-w-[300px] rounded-2xl rounded-tl-md bg-white px-4 py-3.5">
                      <p className={`font-semibold text-gray-900 mb-2 ${bubbleText}`}>이렇게 준비해드릴게요!</p>
                      {m.image && (
                        // 찾아본 사진 주문 — 보낸 사진을 함께
                        // eslint-disable-next-line @next/next/no-img-element -- 방금 고른 사진(data URL)
                        <img src={m.image} alt="보낸 사진" className="w-16 h-16 rounded-lg object-cover mb-2.5" />
                      )}
                      <dl className="space-y-1.5">
                        {m.summary.map((r) => (
                          <div key={r.label} className="flex justify-between gap-3 text-[15px]">
                            <dt className="text-gray-500 shrink-0">{r.label}</dt>
                            <dd className="text-gray-900 font-medium text-right break-keep">{r.value}</dd>
                          </div>
                        ))}
                      </dl>
                    </div>
                  ) : (
                    <>
                      <p className={`inline-block whitespace-pre-line break-keep px-4 py-2.5 rounded-2xl rounded-tl-md bg-white text-gray-800 ${bubbleText}`}>
                        {m.text}
                      </p>
                      {/* AI가 답한 말 — 책임 표시 */}
                      {"ai" in m && m.ai && (
                        <p className="mt-1 ml-1 text-[12px] text-gray-400 break-keep">
                          AI 답변이에요
                          {/* AI 답으로 부족하면 — 이 문의를 사장님께 (연락처 칸이 열린다) */}
                          {m.inquiryId && !forwardedIds.includes(m.inquiryId) && (
                            <>
                              {" · "}
                              <button
                                type="button"
                                onClick={() => { setLastInquiry({ id: m.inquiryId!, needsOwner: false }); setContactError(null); setContactOpen(true); }}
                                className="underline underline-offset-2 text-gray-500 hover:text-gray-700"
                              >
                                사장님께 직접 묻기
                              </button>
                            </>
                          )}
                        </p>
                      )}
                    </>
                  )}
                </div>
              </div>
            ) : (
              <div key={m.id} className={`welcome-in flex justify-end ${"tight" in m && m.tight ? "mt-1" : "mt-4"}`}>
                {"image" in m ? (
                  // 손님이 보낸 사진
                  <div className="w-[200px] md:w-[240px] rounded-2xl rounded-br-md overflow-hidden bg-beige-200">
                    {/* eslint-disable-next-line @next/next/no-img-element -- 방금 고른 사진(data URL)이라 next/image가 필요 없다 */}
                    <img src={m.image} alt="보낸 사진" className="block w-full h-auto" />
                  </div>
                ) : m.onEdit ? (
                  // 보낸 답을 누르면 그 질문부터 다시 고를 수 있다
                  <button
                    type="button"
                    onClick={m.onEdit}
                    title="다시 고르기"
                    className={`max-w-[85%] text-right break-keep px-4 py-2.5 rounded-2xl rounded-br-md bg-gold-500 text-white hover:bg-gold-600 transition-colors ${bubbleText}`}
                  >
                    {m.text}
                  </button>
                ) : (
                  <p className={`max-w-[85%] break-keep px-4 py-2.5 rounded-2xl rounded-br-md bg-gold-500 text-white ${bubbleText}`}>{m.text}</p>
                )}
              </div>
            )}
            </div>
          ))}
          </div>

          {/* 가게가 입력 중 */}
          {typing && (
            <div className={`welcome-in flex items-start gap-2.5 ${lastIsShop ? "" : "mt-4"}`}>
              {lastIsShop ? avatarGap : avatar}
              <span className="inline-flex items-center gap-1 px-4 py-4 rounded-2xl rounded-tl-md bg-white">
                {/* 무엇을 하는 중인지 함께 (예: 크기 확인 중) */}
                {typingLabel && <span className={`text-gray-500 mr-1 -my-1 ${bubbleText}`}>{typingLabel}</span>}
                {[0, 0.2, 0.4].map((d) => (
                  <span key={d} className="welcome-dot w-1.5 h-1.5 rounded-full bg-gray-400" style={{ animationDelay: `${d}s` }} />
                ))}
              </span>
            </div>
          )}

          {/* 첫 질문 — 주문 방식 고르기 */}
          {/* 궁금한 게 있어요 — 남은 질문 버튼, 맨 아래 '이제 주문할게요' */}
          {showLanding && faqOpen && (
            <div className="flex flex-col items-end gap-2 mt-6">
              {inquiry && contactOpen && lastInquiry && !forwardedIds.includes(lastInquiry.id) && (
                // 사장님에게 넘기기 — 연락처 + 개인정보 동의
                <div className="welcome-in self-stretch ml-10 rounded-2xl bg-white border border-gray-200 p-4 space-y-2.5">
                  <p className="text-[15px] font-medium text-gray-800">사장님께 문의 남기기</p>
                  <input
                    value={contact.name}
                    onChange={(e) => setContact((c) => ({ ...c, name: e.target.value.slice(0, 20) }))}
                    placeholder="이름"
                    className="w-full rounded-xl border border-gray-200 px-3 py-2.5 text-[16px] focus:outline-none focus:border-gold-400"
                  />
                  <input
                    value={contact.phone}
                    onChange={(e) => setContact((c) => ({ ...c, phone: formatPhone(e.target.value) }))}
                    placeholder="휴대폰 번호 (답변 받을 번호)"
                    inputMode="tel"
                    className="w-full rounded-xl border border-gray-200 px-3 py-2.5 text-[16px] focus:outline-none focus:border-gold-400"
                  />
                  <label className="flex items-start gap-2 text-[13px] text-gray-600 cursor-pointer">
                    <input type="checkbox" checked={contact.consent} onChange={(e) => setContact((c) => ({ ...c, consent: e.target.checked }))} className="mt-0.5 w-4 h-4 accent-gold-500 shrink-0" />
                    <span className="break-keep">
                      개인정보 수집·이용에 동의해요 (필수){" "}
                      <button type="button" onClick={(e) => { e.preventDefault(); setShowConsent((v) => !v); }} className="underline underline-offset-2 text-gray-400">
                        {showConsent ? "접기" : "보기"}
                      </button>
                    </span>
                  </label>
                  {showConsent && (
                    <div className="rounded-xl bg-gray-50 px-3 py-2.5 text-[12px] text-gray-500 leading-relaxed break-keep">
                      · 수집 항목: 이름, 휴대폰 번호, 문의 내용<br />
                      · 이용 목적: 문의 답변과 답변 도착 안내(알림톡·문자)<br />
                      · 보관 기간: 답변 후 30일이 지나면 지워요<br />
                      · 동의하지 않으면 문의를 남길 수 없어요. 전화나 매장 방문으로도 문의할 수 있어요.
                    </div>
                  )}
                  {contactError && <p className="text-[13px] text-red-500">{contactError}</p>}
                  <button
                    type="button"
                    onClick={submitContact}
                    disabled={contactBusy}
                    className="w-full rounded-xl bg-gold-500 text-white py-2.5 text-[15px] font-medium hover:bg-gold-600 disabled:opacity-50"
                  >
                    {contactBusy ? "보내는 중..." : "사장님께 보내기"}
                  </button>
                </div>
              )}
              {/* 남은 빠른 질문 — 방금 대화(연락처 칸) 아래 */}
              <div className="self-stretch pl-10 flex flex-wrap justify-end gap-2">
                {faqLeft.map((q, i) => (
                  <button key={q.key} type="button" onClick={() => askFaq(q)} className={`whitespace-nowrap ${replyBtn}`} style={{ animationDelay: `${i * 0.04}s` }}>
                    {q.text}
                  </button>
                ))}
              </div>
              {inquiry && (
                // 직접 물어보기
                <form
                  onSubmit={(e) => { e.preventDefault(); askInquiry(); }}
                  className="self-stretch ml-10 flex items-center gap-2 rounded-2xl bg-white border border-gold-400/60 pl-4 pr-1.5 py-1.5"
                >
                  <input
                    value={askText}
                    onChange={(e) => setAskText(e.target.value.slice(0, 300))}
                    placeholder="궁금한 걸 물어보세요"
                    className="flex-1 min-w-0 bg-transparent text-[16px] focus:outline-none"
                    enterKeyHint="send"
                  />
                  <button type="submit" disabled={!askText.trim()} className="shrink-0 px-3.5 py-2 rounded-xl bg-gold-500 text-white text-[14px] font-medium disabled:opacity-40">
                    보내기
                  </button>
                </form>
              )}
              <button type="button" onClick={closeFaq} className={`mt-1 whitespace-nowrap ${replyBtn} !bg-gold-500 !border-gold-500 !text-white hover:!bg-gold-600 hover:!border-gold-600`}>
                이제 주문할게요
              </button>
            </div>
          )}

          {showLanding && !faqOpen && (
            <div className="flex flex-col items-end gap-2 mt-6">
              {options.map((o, i) => {
                // 사진 주문 — 고르기 전에 최소 금액을 알린다 (위쪽 테두리에 걸친 연한 라벨 — 홍보처럼 튀지 않게)
                const note = o.flow === "photo" && photoMinPrice > 0 ? `${manwon(photoMinPrice)}부터` : null;
                const btn = (
                  <button
                    key={o.text}
                    type="button"
                    data-coach={`welcome-opt-${o.key}`}
                    onClick={() => pick(o)}
                    className={`relative z-10 text-right ${note ? "" : "max-w-[85%]"} ${replyBtn}`}
                    style={{ animationDelay: `${i * 0.07}s` }}
                  >
                    {o.text}
                  </button>
                );
                if (!note) return btn;
                return (
                  // 가격 꼬리표가 말풍선 뒤에서 살짝 빠져나온 것처럼 — 오른쪽 끝을 버튼 밑으로 넣는다
                  <div key={o.text} className="relative isolate max-w-[85%] welcome-in" style={{ animationDelay: `${i * 0.07}s` }}>
                    <span
                      className="absolute z-0 right-[calc(100%-14px)] top-1/2 -translate-y-1/2 pl-[18px] pr-[20px] py-1.5 bg-[color-mix(in_srgb,var(--color-gold-500)_16%,#fff)] text-gold-600 text-[12.5px] font-semibold leading-none whitespace-nowrap"
                      // 왼쪽 끝은 리본 끝처럼 가운데가 안으로 파인 모양 (위·아래 끝이 길게 뻗는다)
                      style={{ clipPath: "polygon(0 0, 100% 0, 100% 100%, 0 100%, 10px 50%)" }}
                    >
                      {note}
                    </span>
                    {btn}
                  </div>
                );
              })}
              {/* 주문 전에 궁금한 것 — 답할 수 있는 질문이 남아 있을 때만 (주문 방법과 섞이지 않게 점선 테두리) */}
              {(faqLeft.length > 0 || inquiry) && (
                <button
                  type="button"
                  data-coach="welcome-faq"
                  onClick={openFaq}
                  className={`inline-flex items-center gap-1.5 !border-dashed !bg-white/60 hover:!bg-gold-500 hover:!border-solid ${replyBtn}`}
                  style={{ animationDelay: `${options.length * 0.07}s` }}
                >
                  <svg className="w-[18px] h-[18px]" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.8} aria-hidden>
                    <path strokeLinecap="round" strokeLinejoin="round" d="M9.879 7.519c1.171-1.025 3.071-1.025 4.242 0 1.172 1.025 1.172 2.687 0 3.712-.203.179-.43.326-.67.442-.745.361-1.45.999-1.45 1.827v.75M21 12a9 9 0 1 1-18 0 9 9 0 0 1 18 0Zm-9 5.25h.008v.008H12v-.008Z" />
                  </svg>
                  궁금한 게 있어요
                </button>
              )}
            </div>
          )}

          {/* 사장님 스타일 — 지금 질문의 답 고르기 */}
          {/* 분위기를 사진으로 고르기 — 그 분위기의 매장 상품 사진 (없으면 글자만) */}
          {current?.moodPhotos && (
            // 옆으로 밀어 보는 큰 카드 — 희망 금액에 맞는 그 분위기 상품 사진이라 크기도 함께 본다
            <div className="welcome-in mt-4">
              <ChipRow align="start" innerClassName="gap-2.5 pl-12 pr-1">
                {current.options!.map((v) => {
                  const pick = moodPick(v);
                  return (
                    <button
                      key={v}
                      type="button"
                      onClick={() => answer(v)}
                      className="group w-36 md:w-40 shrink-0 bg-white rounded-2xl overflow-hidden text-left border border-transparent hover:border-gold-400 active:scale-[0.97] transition-all"
                    >
                      <div className="relative w-full aspect-[4/5] bg-beige-200">
                        {pick?.image_url ? (
                          <StoreImage thumb src={pick.image_url} alt="" fill sizes="160px" className="object-cover" />
                        ) : (
                          <span className="absolute inset-0 flex items-center justify-center text-3xl">💐</span>
                        )}
                      </div>
                      <p className="px-3 py-2.5 text-sm font-medium text-gray-800 break-keep group-hover:text-gold-600">{v}</p>
                    </button>
                  );
                })}
              </ChipRow>
            </div>
          )}

          {/* 글로 쓰기 — 입력칸 + 보내기, 아래에 '없어요' */}
          {current?.text && (
            <div className="flex flex-col items-end gap-2 mt-5">
              {/* 글자 수(100자까지)는 입력칸 밖 왼쪽 아래에 */}
              <div className="welcome-in self-stretch flex items-end justify-end gap-2">
              <span className="shrink-0 pb-1 text-[11px] text-gray-400 tabular-nums">{textAns.length}/{STYLE_AVOID_MAX}</span>
              <form
                className="w-full max-w-[320px] flex items-end gap-2 rounded-2xl rounded-br-md bg-white border border-gold-400 p-2 pl-4"
                onSubmit={(e) => {
                  e.preventDefault();
                  const v = textAns.replace(/\s+/g, " ").trim();
                  if (!v) return;
                  setTextAns("");
                  answer(v);
                }}
              >
                <textarea
                  value={textAns}
                  onChange={(e) => setTextAns(e.target.value.slice(0, STYLE_AVOID_MAX))}
                  onKeyDown={(e) => {
                    // 엔터로 보내기 (한글 조합 중에는 보내지 않는다), 줄바꿈은 Shift+엔터
                    if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) {
                      e.preventDefault();
                      e.currentTarget.form?.requestSubmit();
                    }
                  }}
                  rows={2}
                  maxLength={STYLE_AVOID_MAX}
                  placeholder={current.placeholder}
                  aria-label={current.label}
                  className={`flex-1 min-w-0 resize-none py-1.5 bg-transparent text-gray-800 placeholder:text-gray-300 focus:outline-none ${bubbleText}`}
                />
                <button
                  type="submit"
                  disabled={!textAns.trim()}
                  className="shrink-0 px-4 py-2 rounded-xl bg-gold-500 text-white font-medium text-[15px] hover:bg-gold-600 disabled:opacity-40 disabled:cursor-not-allowed transition-colors"
                >
                  보내기
                </button>
              </form>
              </div>
              {current.skippable && (
                <button
                  type="button"
                  onClick={() => { setTextAns(""); answer(SKIP); }}
                  className={`shrink-0 whitespace-nowrap ${replyBtn}`}
                >
                  {current.skipLabel ?? SKIP}
                </button>
              )}
            </div>
          )}

          {current && !current.budget && !current.photo && !current.multi && !current.moodPhotos && !current.text && (
            <div className="flex flex-col items-end gap-2 mt-5">
              {/* 고를 답은 한 줄로 — 많으면 옆으로 밀어서 본다 (wrap이면 줄바꿈해 모두 보이게) */}
              {current.wrap || current.colorChips ? (
                // 컬러칩은 3열 격자, 그 외는 줄바꿈해 오른쪽 정렬
                <div className={`self-stretch pl-10 ${current.colorChips ? "grid grid-cols-3 gap-2" : "flex flex-wrap justify-end gap-2"}`}>
                  {current.options!.map((v, i) => (
                    <button key={v} type="button" onClick={() => answer(v)} className={`whitespace-nowrap inline-flex items-center gap-1.5 ${current.colorChips ? "justify-center !px-2" : ""} ${replyBtn}`} style={{ animationDelay: `${i * 0.04}s` }}>
                      {/* 컬러칩 — 색 동그라미 (흰색은 테두리로 보이게) */}
                      {current.colorChips && (
                        <span
                          className={`w-4 h-4 rounded-full shrink-0 border ${v === "흰색" ? "border-gray-300" : "border-black/5"}`}
                          style={{ backgroundColor: FLOWER_COLOR_MAP[v] ?? "#a8a29e" }}
                        />
                      )}
                      {current.short?.[v] ?? v}
                    </button>
                  ))}
                </div>
              ) : (
              <div className="self-stretch">
                <ChipRow>
                  {current.options!.map((v, i) => (
                    <button key={v} type="button" onClick={() => answer(v)} className={`shrink-0 whitespace-nowrap ${replyBtn}`} style={{ animationDelay: `${i * 0.04}s` }}>
                      {current.short?.[v] ?? v}
                    </button>
                  ))}
                </ChipRow>
              </div>
              )}
              {/* 건너뛰기는 답과 섞이지 않게 아래 줄에 따로 */}
              {current.skippable && (
                current.colorChips ? (
                  // 컬러칩 질문의 '없어요' — 컬러칩과 같은 크기로, 아래 줄 오른쪽 칸에
                  <div className="self-stretch pl-10 grid grid-cols-3 gap-2">
                    <button type="button" onClick={() => answer(SKIP)} className={`col-start-3 whitespace-nowrap inline-flex items-center justify-center !px-2 ${replyBtn}`}>
                      {current.skipLabel ?? SKIP}
                    </button>
                  </div>
                ) : (
                  <button type="button" onClick={() => answer(SKIP)} className="welcome-in px-2 py-1 text-[15px] text-gray-400 hover:text-gray-600">
                    {current.skipLabel ?? SKIP}
                  </button>
                )
              )}
            </div>
          )}

          {/* 여러 개 고르기 — 눌러서 켜고 끈 뒤 '다 골랐어요'로 보낸다 */}
          {current?.multi && (
            <div className="flex flex-col items-end gap-2 mt-5">
              {(() => {
                const chips = current.options!.map((v, i) => {
                  const on = multiSel.includes(v);
                  return (
                    <button
                      key={v}
                      type="button"
                      aria-pressed={on}
                      onClick={() => setMultiSel((s) => (on ? s.filter((x) => x !== v) : [...s, v]))}
                      className={`shrink-0 whitespace-nowrap inline-flex items-center gap-1.5 ${replyBtn} ${on ? "!bg-gold-500 !border-gold-500 !text-white" : ""}`}
                      style={{ animationDelay: `${i * 0.04}s` }}
                    >
                      {current.colorChips ? (
                        // 컬러칩 — 색 동그라미 (흰색은 테두리로 보이게)
                        <span
                          className={`w-4 h-4 rounded-full shrink-0 border ${on ? "border-white/80" : v === "흰색" ? "border-gray-300" : "border-black/5"}`}
                          style={{ backgroundColor: FLOWER_COLOR_MAP[v] ?? "#a8a29e" }}
                        />
                      ) : (
                        on && <span>✓</span>
                      )}
                      {v}
                    </button>
                  );
                });
                // 컬러칩은 줄바꿈해 한눈에, 그 외는 한 줄로 밀어서
                return current.colorChips || current.wrap ? (
                  <div className="self-stretch flex flex-wrap justify-end gap-2 pl-10">{chips}</div>
                ) : (
                  <div className="self-stretch"><ChipRow>{chips}</ChipRow></div>
                );
              })()}
              {/* 하나라도 고르면 보내기 버튼이 나온다 (안 골랐을 땐 아래 건너뛰기만) */}
              {multiSel.length > 0 && (
                <button
                  type="button"
                  onClick={() => {
                    // 보기 순서대로 이어서 저장
                    const picked = current.options!.filter((o) => multiSel.includes(o));
                    setMultiSel([]);
                    answer(picked.join(", "));
                  }}
                  className="welcome-in px-5 py-2.5 rounded-2xl rounded-br-md bg-gold-500 text-white font-medium text-[15px] hover:bg-gold-600 transition-colors"
                >
                  다 골랐어요
                </button>
              )}
              {current.skippable && (
                <button
                  type="button"
                  onClick={() => {
                    setMultiSel([]);
                    answer(SKIP);
                  }}
                  className={`shrink-0 whitespace-nowrap ${replyBtn}`}
                >
                  {current.skipLabel ?? SKIP}
                </button>
              )}
            </div>
          )}

          {/* 예산 — 금액 버튼을 눌러 쌓는다 */}
          {current?.budget && (
            <div className="welcome-in self-end w-full max-w-[320px] mt-5 rounded-2xl rounded-br-md bg-white border border-gold-400 p-4">
              {/* 금액을 정하기 전에 — 이 금액 이상이면 원하는 꽃 색을 지정할 수 있다는 안내 */}
              {flow === "photo" && photoMinPrice > 0 ? (
                // 사진 주문 — 최소 금액 이상만 받는다
                <ColorMinPriceHint
                  minPrice={photoMinPrice}
                  amount={budget}
                  text={`사진 주문은 ${photoMinPrice.toLocaleString("ko-KR")}원 이상부터 가능해요`}
                  okText="사진 주문이 가능한 금액이에요"
                  className="mb-2 pb-2.5 border-b border-gray-100"
                />
              ) : (
                flow === "style" ? (
                  // 사장님 스타일 — 최소 금액 이상이면 분위기도 고를 수 있다 (오늘 꽃 색상을 꺼 둔 매장은 분위기만)
                  colorMinPrice > 0 ? (
                    <ColorMinPriceHint
                      minPrice={colorMinPrice}
                      amount={budget}
                      text={`${colorMinPrice.toLocaleString("ko-KR")}원↑ 꽃 색상, 분위기를 지정할 수 있어요`}
                      okText="원하는 꽃 색상과 분위기를 지정할 수 있어요"
                      className="mb-2 pb-2.5 border-b border-gray-100"
                    />
                  ) : (
                    <ColorMinPriceHint
                      minPrice={photoMinPrice}
                      amount={budget}
                      text={`${photoMinPrice.toLocaleString("ko-KR")}원↑ 분위기를 지정할 수 있어요`}
                      okText="원하는 분위기를 지정할 수 있어요"
                      className="mb-2 pb-2.5 border-b border-gray-100"
                    />
                  )
                ) : (
                  <ColorMinPriceHint minPrice={colorMinPrice} amount={budget} className="mb-2 pb-2.5 border-b border-gray-100" />
                )
              )}
              {/* 금액은 오른쪽 끝에, 되돌리기 아이콘은 왼쪽에 */}
              <div className="flex items-center justify-between gap-3 mb-3">
                {budget > 0 ? (
                  // 0원으로 되돌리기 — 새로고침 모양 아이콘
                  <button
                    type="button"
                    onClick={() => setBudget(0)}
                    aria-label="금액 다시 정하기"
                    title="다시"
                    className="-ml-1.5 p-1.5 rounded-full text-gray-400 hover:text-gray-600 hover:bg-beige-100 transition-colors"
                  >
                    <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.8}>
                      <path strokeLinecap="round" strokeLinejoin="round" d="M16.023 9.348h4.992v-.001M2.985 19.644v-4.992m0 0h4.992m-4.993 0 3.181 3.183a8.25 8.25 0 0 0 13.803-3.7M4.031 9.865a8.25 8.25 0 0 1 13.803-3.7l3.181 3.182m0-4.991v4.99" />
                    </svg>
                  </button>
                ) : (
                  <span />
                )}
                {/* 금액 — 누르면 직접 입력 (버튼으로 더한 금액에서 고쳐도 된다) */}
                {budgetTyping ? (
                  <span className="flex items-baseline gap-1 min-w-0">
                    <input
                      type="text"
                      inputMode="numeric"
                      autoFocus
                      aria-label="희망 금액 직접 입력"
                      value={budget > 0 ? budget.toLocaleString("ko-KR") : ""}
                      placeholder="0"
                      onChange={(e) => {
                        const n = Number(e.target.value.replace(/\D/g, "")) || 0;
                        setBudget(Math.min(n, BUDGET_MAX));
                      }}
                      onFocus={(e) => e.currentTarget.select()}
                      onBlur={() => setBudgetTyping(false)}
                      onKeyDown={(e) => { if (e.key === "Enter") e.currentTarget.blur(); }}
                      // 전역 입력칸 글자 크기(iOS 확대 방지)보다 우선해서 표시된 금액과 같은 28px로
                      className="w-[150px] min-w-0 text-right !text-[28px] font-semibold text-gray-900 tabular-nums bg-transparent border-b-2 border-gold-400 focus:outline-none placeholder:text-gray-300"
                    />
                    <span className="text-[28px] font-semibold text-gray-900">원</span>
                  </span>
                ) : (
                  <button
                    type="button"
                    onClick={() => setBudgetTyping(true)}
                    aria-label="희망 금액 직접 입력하기"
                    className="group flex items-center gap-1.5 text-[28px] font-semibold text-gray-900 tabular-nums"
                  >
                    <svg className="w-4 h-4 text-gray-300 group-hover:text-gold-500 transition-colors" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                      <path strokeLinecap="round" strokeLinejoin="round" d="m16.862 4.487 1.687-1.688a1.875 1.875 0 1 1 2.652 2.652L10.582 16.07a4.5 4.5 0 0 1-1.897 1.13L6 18l.8-2.685a4.5 4.5 0 0 1 1.13-1.897l8.932-8.931Z" />
                    </svg>
                    <span className="border-b border-dashed border-gray-300 group-hover:border-gold-400">{won(budget)}</span>
                  </button>
                )}
              </div>
              <div className="grid grid-cols-3 gap-2">
                {BUDGET_STEPS.map((s) => (
                  <button
                    key={s}
                    type="button"
                    onClick={() => { setBudgetTyping(false); setBudget((b) => Math.min(b + s, BUDGET_MAX)); }}
                    className="py-2.5 rounded-xl bg-beige-100 text-gold-600 font-semibold text-[15px] hover:bg-gold-500 hover:text-white active:scale-[0.96] transition-colors"
                  >
                    +{s / 10000}만
                  </button>
                ))}
              </div>
              <button
                type="button"
                disabled={budget === 0 || photoBudgetShort || budgetTooSmall || budgetNotRound}
                onClick={() => { setBudgetTyping(false); answer(won(budget)); }}
                className="mt-3 w-full py-3 rounded-xl bg-gold-500 text-white font-medium text-[15px] hover:bg-gold-600 disabled:opacity-40 disabled:cursor-not-allowed transition-colors"
              >
                {budget === 0
                  ? "금액을 눌러 정해주세요"
                  : budgetTooSmall
                  ? `${won(BUDGET_MIN)} 이상으로 정해주세요`
                  : budgetNotRound
                  ? "천 원 단위로 정해주세요"
                  : photoBudgetShort
                  ? `${won(photoMinPrice)} 이상으로 정해주세요`
                  : `${won(budget)}으로 부탁드려요`}
              </button>
            </div>
          )}
          {/* 찾아본 사진 보내기 — 앨범에서 고른다 */}
          {waitingPhoto && (
            <div className="flex justify-end mt-5">
              <input
                ref={fileRef}
                type="file"
                accept="image/*"
                className="hidden"
                onChange={(e) => {
                  const f = e.target.files?.[0];
                  e.target.value = "";
                  if (f) sendPhoto(f);
                }}
              />
              <button type="button" onClick={() => fileRef.current?.click()} className={`inline-flex items-center gap-2 ${replyBtn}`}>
                <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.8}>
                  <path strokeLinecap="round" strokeLinejoin="round" d="m2.25 15.75 5.159-5.159a2.25 2.25 0 0 1 3.182 0l5.159 5.159m-1.5-1.5 1.409-1.409a2.25 2.25 0 0 1 3.182 0l2.909 2.909m-18 3.75h16.5a1.5 1.5 0 0 0 1.5-1.5V6a1.5 1.5 0 0 0-1.5-1.5H3.75A1.5 1.5 0 0 0 2.25 6v12a1.5 1.5 0 0 0 1.5 1.5Zm10.5-11.25h.008v.008h-.008V8.25Zm.375 0a.375.375 0 1 1-.75 0 .375.375 0 0 1 .75 0Z" />
                </svg>
                사진 보내기
              </button>
            </div>
          )}

          {/* 추천 상품 — 옆으로 밀어서 보고, 고르면 생화 안내 후 주문으로 */}
          {recShown && !typing && !recPicked && !confirmed && recs.length > 0 && (
            <div className="welcome-in mt-3">
              <ChipRow key={seenRecIds.length} align="start" innerClassName="gap-3 pl-12 pr-1">
                {recs.map((p) => (
                  <div key={p.id} className="w-40 md:w-44 shrink-0 bg-white rounded-2xl overflow-hidden">
                    <div className="relative w-full aspect-[4/5] bg-beige-200">
                      {p.image_url && <StoreImage thumb src={p.image_url} alt={p.name} fill sizes="176px" className="object-cover" />}
                    </div>
                    <div className="p-3">
                      <p className="text-xs text-gray-400">{p.product_type}</p>
                      <p className="text-sm font-medium text-gray-900 truncate">{p.name}</p>
                      <p className="mt-0.5"><PriceTag price={p.price} original={p.original_price} size="sm" /></p>
                      <button
                        type="button"
                        onClick={() => {
                          setPickedRec(p);
                          setShowFlowerNotice(true);
                        }}
                        className="mt-2.5 w-full py-2 rounded-xl bg-gold-500 text-white text-sm font-medium hover:bg-gold-600 active:scale-[0.97] transition-all"
                      >
                        이걸로 할게요
                      </button>
                    </div>
                  </div>
                ))}
                {/* 마지막 카드 — 방금 보여준 상품은 빼고 다시 추천 */}
                {canRefreshRecs && (
                  <button
                    type="button"
                    onClick={refreshRecs}
                    className="group w-40 md:w-44 shrink-0 rounded-2xl border-2 border-dashed border-gold-400/60 bg-white/60 flex flex-col items-center justify-center gap-3 text-gold-600 hover:bg-white hover:border-gold-400 active:scale-[0.97] transition-all"
                  >
                    <span className="w-12 h-12 rounded-full bg-beige-100 flex items-center justify-center group-hover:bg-gold-500 group-hover:text-white transition-colors">
                      <svg className="w-6 h-6" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.8}>
                        <path strokeLinecap="round" strokeLinejoin="round" d="M16.023 9.348h4.992v-.001M2.985 19.644v-4.992m0 0h4.992m-4.993 0 3.181 3.183a8.25 8.25 0 0 0 13.803-3.7M4.031 9.865a8.25 8.25 0 0 1 13.803-3.7l3.181 3.182m0-4.991v4.99" />
                      </svg>
                    </span>
                    <span className="text-[15px] font-medium">새로 추천받기</span>
                  </button>
                )}
              </ChipRow>
            </div>
          )}
          {recShown && !typing && !recPicked && !confirmed && (
            <div className="flex flex-col items-end gap-2 mt-4">
              {recs.length > 0 ? (
                <p className="welcome-in text-[13px] text-gray-400">보낸 답을 누르면 다시 고를 수 있어요</p>
              ) : (
                // 추천할 상품이 없을 때만 메뉴판으로
                <a href={`/${slug}/menu`} className={replyBtn}>
                  메뉴 볼게요
                </a>
              )}
            </div>
          )}

          {/* 요약을 보고 주문으로 넘어가기 — 사진 주문은 생화 안내를 먼저 */}
          {summaryShown && !confirmed && !typing && (
            <div className="flex flex-col items-end gap-2 mt-5">
              <button type="button" onClick={flow === "photo" ? () => setShowFlowerNotice(true) : confirm} className={replyBtn}>
                {CONFIRM_TEXT}
              </button>
              <p className="welcome-in text-[13px] text-gray-400">보낸 답을 누르면 다시 고를 수 있어요</p>
            </div>
          )}
          {/* 받는 정보 · 결제 · 완료 — 대화 안에서 */}
          {inCheckout && checkout && (
            <ChatCheckout
              slug={slug}
              companyName={companyName}
              order={checkoutOrder}
              settings={checkout}
              returning={returningFromPayment}
              resumeAtPay={checkoutResume}
              restoredDone={restoredDone}
              initialRequests={checkoutRequests}
              onBeforePay={saveChat}
              onDone={(done) => {
                // 새로고침해도 같은 완료 대화 — 결제가 두 번 확인되지 않게 결과를 보관하고, 결제 중 보관한 대화는 지운다
                try {
                  sessionStorage.setItem(doneKey, JSON.stringify({ snap: readJson(chatKey) ?? makeSnap(), done }));
                  sessionStorage.removeItem(chatKey);
                } catch { /* 무시 */ }
              }}
              onRestart={restartChat}
              kakaoChannelUrl={footer.kakaoChannelUrl}
              storePhone={storePhone}
              avatar={avatar}
              avatarGap={avatarGap}
              bubbleText={bubbleText}
              replyBtn={replyBtn}
              mobileBottomGap={mobileBottomGap}
            />
          )}
          <div ref={endRef} />
        </div>
      </main>

      {/* 푸터 — 메뉴판과 같은 바로가기 버튼·정책 링크·사업자 정보 */}
      <StoreFooter {...footer} />

      {/* 생화 안내 — 사진과 똑같이는 어렵다는 것 (맞춤주문 상품 선택 뒤와 같은 안내) */}
      {showFlowerNotice && (
        <FlowerNoticeModal
          // 첫 화면 사진에서 고른 상품은 그 상품으로, 추천은 고른 상품으로, 사진 주문은 받은 사진으로 바로 주문
          onConfirm={introPick ? orderIntroPick : flow === "recommend" ? pickRec : confirm}
          photoOrder={!introPick && flow === "photo"}
          onClose={() => {
            setShowFlowerNotice(false);
            setPickedRec(null);
            setIntroPick(null);
          }}
        />
      )}

      {/* 첫 인사 사진 크게 보기 — 상품 정보 · 이 상품으로 주문 (대화 주문을 받는 매장만) */}
      {viewerIdx != null && introProducts && (
        <IntroProductViewer
          products={introProducts}
          start={viewerIdx}
          onClose={() => setViewerIdx(null)}
          onOrder={
            // 주문 방식을 고르기 전에만 (이미 대화를 시작했으면 보기만)
            checkout && !slug.startsWith("preview/") && !choice && !inCheckout
              ? (p) => {
                  setViewerIdx(null);
                  setIntroPick(p);
                  setShowFlowerNotice(true);
                }
              : undefined
          }
        />
      )}
    </div>
  );
}
