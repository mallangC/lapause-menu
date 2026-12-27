import { cache } from "react";
import { getCloudflareContext } from "@opennextjs/cloudflare";
import { createClient } from "@supabase/supabase-js";
import type { Product } from "@/types";
import { menuCacheKey } from "@/lib/menuCacheKey";
import { closedSeasonNames, isSeasonClosedProduct, productDeadline, readSeasonDeadlines } from "@/lib/seasonDeadline";
import { productReceiveRange, rangeOverSeasonNames, readSeasonReceiveRanges } from "@/lib/seasonReceive";

// 공개 메뉴판(/[slug])·상품 상세·장바구니·결제 페이지 공용 데이터 캐시 — Cloudflare KV(MENU_CACHE)에 매장별로 저장.
// 손님이 메뉴판을 열 때마다 DB를 5번씩 조회하던 것을 캐시가 있으면 0번으로 줄인다.
// 사장님이 메뉴 관련 정보를 수정하면 purgeMenuCache*()로 바로 비우고, 놓친 경우에도 TTL이 지나면 자동으로 최신화된다.
// 로컬 `next dev`처럼 KV 바인딩이 없는 환경에서는 캐시 없이 DB를 바로 조회한다.

// KV 무료 플랜 쓰기 한도(하루 1천 회)를 고려해 1시간 — 수정 시에는 즉시 비우므로 길게 잡아도 된다
const TTL_SECONDS = 60 * 60;

interface KVNamespace {
  get(key: string, type: "json"): Promise<unknown>;
  put(key: string, value: string, options?: { expirationTtl?: number }): Promise<void>;
  delete(key: string): Promise<void>;
}

export interface MenuData {
  company: {
    id: string;
    name: string | null;
    phone: string | null;
    owner_id: string;
    is_demo: boolean;
  };
  settings: Record<string, unknown>;
  plan: string | null;
  ownerName: string | null;
  products: Product[];
  categories: { category_type: string; name: string; hidden: boolean }[];
}

function adminClient() {
  return createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.SUPABASE_SERVICE_ROLE_KEY!);
}

function getKV(): { kv: KVNamespace; waitUntil: (p: Promise<unknown>) => void } | null {
  try {
    const { env, ctx } = getCloudflareContext();
    const kv = (env as unknown as { MENU_CACHE?: KVNamespace }).MENU_CACHE;
    if (!kv) return null;
    return { kv, waitUntil: (p) => (ctx as { waitUntil(p: Promise<unknown>): void }).waitUntil(p) };
  } catch {
    return null;
  }
}

async function loadMenuData(slug: string): Promise<MenuData | null> {
  // 공개 데이터지만 구독(plan)·대표자명은 RLS상 익명 조회가 안 되므로 서비스 롤로 한 번에 조회
  const db = adminClient();
  const { data: raw } = await db
    .from("companies")
    .select(`
      id, name, phone, owner_id, is_demo,
      settings:company_settings(
        logo_image, theme_bg, theme_accent,
        location_url, kakao_channel_url, instagram_url, youtube_url, parking,
        hidden_product_types, hidden_seasons, season_deadlines, season_receive_ranges, product_type_order, season_order, consult_enabled,
        business_number, mail_order_number, address,
        shopping_bag_enabled, shopping_bag_price,
        preservative_enabled, preservative_price,
        message_card_enabled, message_card_price,
        delivery_enabled, delivery_fees,
        business_hours, closed_dates, date_overrides,
        notification_email, min_lead_times, consult_notice,
        today_colors, today_colors_date, today_colors_enabled, color_lead_days, color_min_price,
        after_hours_enabled, after_hours_start, after_hours_end, after_hours_note,
        instant_menu_name, instant_menu_hidden, unattended_note,
        size_tiers,
        bank_name, bank_account, bank_holder
      )
    `)
    .eq("slug", slug)
    .maybeSingle();

  if (!raw) return null;

  // 매장 조회 이후의 쿼리는 서로 의존하지 않으므로 한 번에 병렬로 보낸다
  const [{ data: sub }, { data: ownerProfile }, { data: products }, { data: categories }] = await Promise.all([
    db.from("company_subscriptions").select("plan").eq("company_id", raw.id).maybeSingle(),
    db.from("profiles").select("name").eq("user_id", raw.owner_id).maybeSingle(),
    db.from("products")
      .select("*")
      .eq("company_id", raw.id)
      // 품절 상품도 메뉴에는 '품절'로 보여 준다 (주문은 막힌다). 비활성화 상품만 뺀다
      .in("status", ["active", "soldout"])
      .order("product_type", { ascending: true })
      .order("price", { ascending: true }),
    db.from("company_categories").select("category_type, name, hidden").eq("company_id", raw.id),
  ]);

  return {
    company: { id: raw.id, name: raw.name, phone: raw.phone, owner_id: raw.owner_id, is_demo: raw.is_demo ?? false },
    settings: (raw.settings as unknown as Record<string, unknown> | null) ?? {},
    plan: sub?.plan ?? null,
    ownerName: ownerProfile?.name ?? null,
    products: (products as Product[]) ?? [],
    categories: (categories as MenuData["categories"]) ?? [],
  };
}

/**
 * 시즌 주문 마감·받는 날 — 캐시에는 정한 값만 들어 있고, 마감 여부는 조회할 때마다 지금 시각으로 계산한다
 * (캐시가 남아 있어도 마감 시각·받는 날 끝이 지나면 바로 '예약 마감').
 * 상품마다 season_deadline(언제까지 주문할 수 있는지)·receive_range(언제 받을 수 있는지),
 * 붙은 시즌이 모두 마감(주문 마감이 지났거나 받는 날 끝이 지남)이면 season_closed 표시.
 */
function withSeasonRules(data: MenuData): MenuData {
  const deadlines = readSeasonDeadlines(data.settings.season_deadlines);
  const ranges = readSeasonReceiveRanges(data.settings.season_receive_ranges);
  if (Object.keys(deadlines).length === 0 && Object.keys(ranges).length === 0) return data;
  const now = Date.now();
  const closed = [...closedSeasonNames(deadlines, now), ...rangeOverSeasonNames(ranges, now)];
  return {
    ...data,
    products: data.products.map((p) => {
      const deadline = productDeadline(p.seasons, deadlines);
      const range = productReceiveRange(p.seasons, ranges);
      if (!deadline && !range) return p;
      return {
        ...p,
        ...(deadline ? { season_deadline: deadline } : {}),
        ...(range ? { receive_range: range } : {}),
        ...(isSeasonClosedProduct(p.seasons, closed) ? { season_closed: true } : {}),
      };
    }),
  };
}

/** 메뉴판 데이터 조회 (캐시 우선). 같은 요청 안에서 layout·page가 함께 불러도 한 번만 실행된다. */
export const getMenuData = cache(async (slug: string): Promise<MenuData | null> => {
  const data = await getCachedMenuData(slug);
  return data ? withSeasonRules(data) : null;
});

async function getCachedMenuData(slug: string): Promise<MenuData | null> {
  const store = getKV();
  const key = menuCacheKey(slug);

  if (store) {
    try {
      const cached = await store.kv.get(key, "json");
      if (cached) return cached as MenuData;
    } catch (err) {
      console.error("[menuCache] KV 읽기 실패:", err);
    }
  }

  const data = await loadMenuData(slug);

  // 없는 매장은 캐시하지 않는다 (가입 직후 slug가 생기는 경우 바로 보여야 함)
  if (store && data) {
    store.waitUntil(
      store.kv.put(key, JSON.stringify(data), { expirationTtl: TTL_SECONDS })
        .catch((err) => console.error("[menuCache] KV 쓰기 실패:", err))
    );
  }
  return data;
}

/** slug로 메뉴판 캐시 비우기 */
export async function purgeMenuCache(slug: string | null | undefined) {
  if (!slug) return;
  const store = getKV();
  if (!store) return;
  try {
    await store.kv.delete(menuCacheKey(slug));
  } catch (err) {
    console.error("[menuCache] KV 삭제 실패:", err);
  }
}

/** company_id로 메뉴판 캐시 비우기 (서버 API에서 구독·설정 변경 후 호출) */
export async function purgeMenuCacheByCompanyId(companyId: string | null | undefined) {
  if (!companyId || !getKV()) return;
  const { data } = await adminClient().from("companies").select("slug").eq("id", companyId).maybeSingle();
  await purgeMenuCache(data?.slug);
}
