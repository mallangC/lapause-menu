import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { changeSlug, isSlugTaken, slugFormatError } from "@/lib/slugChange";

export const dynamic = "force-dynamic";

// 사장님 매장 주소 바꾸기 (한 번만)
// GET            → 지금 주소 · 바꿀 수 있는지
// GET ?check=주소 → 그 주소를 쓸 수 있는지 (다른 매장이 쓰는 주소·예전에 쓰던 주소는 못 쓴다)
// POST {slug}    → 바꾸기

async function myCompany() {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return null;
  const { data: company } = await supabase.from("companies").select("id, slug").eq("owner_id", user.id).maybeSingle();
  return company;
}

export async function GET(request: NextRequest) {
  const company = await myCompany();
  if (!company) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const db = createAdminClient();

  const check = request.nextUrl.searchParams.get("check");
  if (check !== null) {
    const slug = check.trim().toLowerCase();
    const formatError = slugFormatError(slug);
    if (formatError) return NextResponse.json({ available: false, reason: "format", error: formatError });
    if (slug === company.slug) return NextResponse.json({ available: false, reason: "same", error: "지금 쓰는 주소와 같아요." });
    const taken = await isSlugTaken(db, slug, company.id);
    return NextResponse.json(taken ? { available: false, reason: "taken", error: "이미 사용 중인 주소예요." } : { available: true });
  }

  // 바꾼 때 칸은 사장님 키로 읽지 않는다 (서버 키로) — SQL 실행 전이면 칸이 없어 바꾸기를 막아 둔다
  const { data, error } = await db.from("companies").select("slug_changed_at").eq("id", company.id).maybeSingle();
  if (error) return NextResponse.json({ slug: company.slug, canChange: false, ready: false });
  return NextResponse.json({ slug: company.slug, canChange: !data?.slug_changed_at, changedAt: data?.slug_changed_at ?? null, ready: true });
}

export async function POST(request: NextRequest) {
  const company = await myCompany();
  if (!company) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const body = (await request.json().catch(() => null)) as { slug?: unknown } | null;
  const slug = typeof body?.slug === "string" ? body.slug : "";

  const result = await changeSlug(company.id, slug, "owner");
  if (!result.ok) return NextResponse.json({ error: result.error }, { status: result.status });
  return NextResponse.json({ ok: true, slug: result.slug, oldSlug: result.oldSlug });
}
