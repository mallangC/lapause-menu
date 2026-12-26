import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { changeSlug } from "@/lib/slugChange";

export const dynamic = "force-dynamic";

// 운영자 매장 주소 바꾸기 — 횟수 제한 없음 (사장님이 한 번 바꾼 기록은 그대로 둔다)
async function verifyOperator() {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return null;
  const { data: profile } = await supabase.from("profiles").select("role").eq("user_id", user.id).single();
  return profile?.role === "operator" ? user.id : null;
}

export async function POST(request: NextRequest) {
  if (!(await verifyOperator())) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const body = (await request.json().catch(() => null)) as { companyId?: unknown; slug?: unknown } | null;
  const companyId = typeof body?.companyId === "string" ? body.companyId : "";
  const slug = typeof body?.slug === "string" ? body.slug : "";
  if (!companyId) return NextResponse.json({ error: "companyId가 필요합니다." }, { status: 400 });

  const result = await changeSlug(companyId, slug, "operator");
  if (!result.ok) return NextResponse.json({ error: result.error }, { status: result.status });
  return NextResponse.json({ ok: true, slug: result.slug, oldSlug: result.oldSlug });
}
