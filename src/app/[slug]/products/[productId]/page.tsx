import { instantMenuName } from "@/lib/afterHours";
import { notFound, redirect } from "next/navigation";
import { getMenuData } from "@/lib/menuCache";
import { generateThemeVars, DEFAULT_THEME_BG, DEFAULT_THEME_ACCENT } from "@/lib/theme";
import ProductDetailClient from "./ProductDetailClient";
import { readSeasonDeadlines, unavailableLabel } from "@/lib/seasonDeadline";
import { DEFAULT_COLOR_LEAD_DAYS, isTodayColorsEnabled } from "@/lib/todayColors";

interface Props {
  params: Promise<{ slug: string; productId: string }>;
}

export default async function ProductDetailPage({ params }: Props) {
  const { slug, productId } = await params;
  // 메뉴판 캐시 공유 — 활성 상품·카테고리·설정이 모두 들어 있어 캐시 적중 시 DB 조회 0회
  const menu = await getMenuData(slug);
  if (!menu) notFound();

  const raw = menu.company;
  const s = menu.settings;
  if (!menu.plan || menu.plan === "none") notFound();

  const product = menu.products.find((p) => p.id === productId);
  // 공유된 상품 링크인데 상품이 삭제됐거나 판매 중이 아니면 매장 메뉴판으로
  if (!product) redirect(`/${slug}/menu`);

  const allProducts = menu.products.filter((p) => p.id !== productId && !unavailableLabel(p)); // 추천 상품에는 품절·예약 마감 빼고
  const customCats = menu.categories;

  const customProductTypes = (customCats ?? [])
    .filter((c) => c.category_type === "product_type" && !c.hidden)
    .map((c) => c.name as string);
  const customSeasons = (customCats ?? [])
    .filter((c) => c.category_type === "season" && !c.hidden)
    .map((c) => c.name as string);
  const hiddenCustomProductTypes = (customCats ?? [])
    .filter((c) => c.category_type === "product_type" && c.hidden)
    .map((c) => c.name as string);
  const hiddenCustomSeasons = (customCats ?? [])
    .filter((c) => c.category_type === "season" && c.hidden)
    .map((c) => c.name as string);

  const themeVars = generateThemeVars(
    (s.theme_bg as string | null) ?? DEFAULT_THEME_BG,
    (s.theme_accent as string | null) ?? DEFAULT_THEME_ACCENT
  );

  return (
    <ProductDetailClient
      slug={slug}
      companyName={raw.name ?? slug}
      logoImage={(s.logo_image as string | null) ?? null}
      themeVars={themeVars}
      product={product}
      allProducts={allProducts}
      consultEnabled={(s.consult_enabled as boolean) ?? false}
      hiddenProductTypes={[...((s.hidden_product_types as string[] | null) ?? []), ...hiddenCustomProductTypes]}
      hiddenSeasons={[...((s.hidden_seasons as string[] | null) ?? []), ...hiddenCustomSeasons]}
      customProductTypes={customProductTypes}
      customSeasons={customSeasons}
      productTypeOrder={(s.product_type_order as string[] | null) ?? []}
      seasonOrder={(s.season_order as string[] | null) ?? []}
      seasonDeadlines={readSeasonDeadlines(s.season_deadlines)}
      // 생화 안내 팝업의 꽃·색상 지정 조건 — 오늘 꽃 색상 기능을 쓰는 매장만, 색을 고르지 않는 시즌·바로 구매 상품은 빼고
      colorRule={
        isTodayColorsEnabled(s as { today_colors_enabled?: boolean | null }) && !product.seasons?.length && !product.instant
          ? { minPrice: (s.color_min_price as number | undefined) ?? 0, leadDays: (s.color_lead_days as number | undefined) ?? DEFAULT_COLOR_LEAD_DAYS }
          : null
      }
      instantMenu={!s.instant_menu_hidden && menu.products.some((p) => p.instant) ? instantMenuName(s) : null}
    />
  );
}
