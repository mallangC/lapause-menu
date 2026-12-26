import type { SupabaseClient } from "@supabase/supabase-js";
import { createAdminClient } from "@/lib/supabase/admin";
import { RESERVED_SLUGS } from "@/lib/constants";
import { purgeMenuCache } from "@/lib/menuCache";

// 매장 주소(slug) 바꾸기 — 사장님은 한 번(/api/company/slug), 운영자는 제한 없이(/api/operator/slug) (서버 전용)
// 옛 주소는 company_slug_history 에 남겨 두고, 옛 주소로 들어오면 새 주소로 보낸다 (/[slug] layout → findMovedSlug)
// 데이터(주문·상품·사진·네이버 메일 연결)는 모두 매장 id로 이어져 있어 주소만 바뀐다

const SLUG_RE = /^[a-z0-9-]+$/;

/** 주소 형식 확인 — 문제 있으면 안내 문구 */
export function slugFormatError(slug: string): string | null {
  if (!slug) return "매장 주소를 입력해 주세요.";
  if (!SLUG_RE.test(slug) || slug.startsWith("pending-")) return "영문 소문자, 숫자, 하이픈(-)만 쓸 수 있어요.";
  if (RESERVED_SLUGS.has(slug)) return "사이트에서 쓰는 주소라 사용할 수 없어요.";
  return null;
}

/** 다른 매장이 쓰고 있거나 예전에 썼던 주소인지 (옛 주소는 그 매장 예전 링크가 새 주소로 이어지도록 남겨 둔다) */
export async function isSlugTaken(db: SupabaseClient, slug: string, companyId: string | null): Promise<boolean> {
  const [{ data: company }, { data: old, error: oldError }] = await Promise.all([
    db.from("companies").select("id").eq("slug", slug).maybeSingle(),
    db.from("company_slug_history").select("company_id").eq("old_slug", slug).maybeSingle(),
  ]);
  if (company && company.id !== companyId) return true;
  // 표가 아직 없으면(SQL 실행 전) 옛 주소 확인은 건너뛴다
  if (!oldError && old && old.company_id !== companyId) return true;
  return false;
}

export type SlugChangeResult =
  | { ok: true; oldSlug: string; slug: string }
  | { ok: false; error: string; status: number };

/** 주소 바꾸기 — by: owner 는 한 번만(slug_changed_at), operator 는 제한 없음 */
export async function changeSlug(companyId: string, rawSlug: string, by: "owner" | "operator"): Promise<SlugChangeResult> {
  const slug = rawSlug.trim().toLowerCase();
  const formatError = slugFormatError(slug);
  if (formatError) return { ok: false, error: formatError, status: 400 };

  const db = createAdminClient();
  const { data: company, error: readError } = await db
    .from("companies")
    .select("id, slug, slug_changed_at")
    .eq("id", companyId)
    .maybeSingle();
  if (readError) return { ok: false, error: "지금은 주소를 바꿀 수 없어요. 잠시 후 다시 시도해 주세요.", status: 503 };
  if (!company) return { ok: false, error: "매장을 찾을 수 없어요.", status: 404 };
  if (company.slug.startsWith("pending-")) return { ok: false, error: "매장 정보를 먼저 입력해 주세요.", status: 400 };
  if (company.slug === slug) return { ok: false, error: "지금 쓰는 주소와 같아요.", status: 400 };
  if (by === "owner" && company.slug_changed_at) return { ok: false, error: "매장 주소는 이미 한 번 바꿨어요. 더 바꾸려면 카카오톡 채널로 문의해 주세요.", status: 403 };
  if (await isSlugTaken(db, slug, companyId)) return { ok: false, error: "이미 사용 중인 주소예요.", status: 409 };

  const oldSlug = company.slug;
  // 같은 매장이 예전 주소로 돌아가는 경우 — 그 기록은 지운다 (지금 주소가 기록에 남아 있으면 안 된다)
  await db.from("company_slug_history").delete().eq("old_slug", slug).eq("company_id", companyId);
  // 옛 주소 먼저 남기고 바꾼다 — 바꾸는 사이에도 옛 주소를 다른 매장이 가져가지 못하게
  const { error: historyError } = await db
    .from("company_slug_history")
    .upsert({ old_slug: oldSlug, company_id: companyId, changed_by: by, changed_at: new Date().toISOString() }, { onConflict: "old_slug" });
  if (historyError) {
    console.error("[slugChange] 옛 주소 기록 실패:", historyError.message);
    return { ok: false, error: "지금은 주소를 바꿀 수 없어요. 잠시 후 다시 시도해 주세요.", status: 503 };
  }

  const { error: updateError } = await db
    .from("companies")
    .update(by === "owner" ? { slug, slug_changed_at: new Date().toISOString() } : { slug })
    .eq("id", companyId);
  if (updateError) {
    // 못 바꿨으면 방금 남긴 기록도 지운다 (지금 주소가 옛 주소 기록에 남지 않게)
    await db.from("company_slug_history").delete().eq("old_slug", oldSlug).eq("company_id", companyId);
    if (updateError.code === "23505") return { ok: false, error: "이미 사용 중인 주소예요.", status: 409 };
    if (updateError.code === "23514") return { ok: false, error: "사이트에서 쓰는 주소라 사용할 수 없어요.", status: 400 };
    console.error("[slugChange] 주소 바꾸기 실패:", updateError.message);
    return { ok: false, error: "지금은 주소를 바꿀 수 없어요. 잠시 후 다시 시도해 주세요.", status: 500 };
  }

  // 메뉴판 캐시 — 옛 주소 캐시가 남아 있으면 옛 주소에서 메뉴판이 계속 보인다
  await Promise.all([purgeMenuCache(oldSlug), purgeMenuCache(slug)]);
  return { ok: true, oldSlug, slug };
}

/** 옛 주소 → 지금 주소 (바꾼 적 없는 주소면 null) — 매장을 못 찾았을 때만 부른다 */
export async function findMovedSlug(oldSlug: string): Promise<string | null> {
  // 주소 형식이 아니면(봇이 찌르는 /wp-admin 등) DB를 보지 않는다
  if (!oldSlug || oldSlug.length > 100 || !SLUG_RE.test(oldSlug)) return null;
  try {
    const db = createAdminClient();
    const { data: row, error } = await db.from("company_slug_history").select("company_id").eq("old_slug", oldSlug).maybeSingle();
    if (error || !row) return null;
    const { data: company } = await db.from("companies").select("slug").eq("id", row.company_id).maybeSingle();
    if (!company?.slug || company.slug === oldSlug || company.slug.startsWith("pending-")) return null;
    return company.slug;
  } catch {
    return null;
  }
}
