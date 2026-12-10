import { NextRequest, NextResponse } from "next/server";
import { cleanCategory } from "@/app/announcements/announcementShared";
import { createClient as createServerAuthClient } from "@/lib/supabase/server";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";

async function verifyOperator() {
  const supabase = await createServerAuthClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return false;
  const { data: profile } = await supabase.from("profiles").select("role").eq("user_id", user.id).single();
  return profile?.role === "operator";
}

// 공지 사진 파일 지우기 — 공개 주소에서 저장소 경로만 뽑는다 (실패해도 공지 저장·삭제는 그대로)
const BUCKET_PREFIX = "/storage/v1/object/public/announcements/";
async function removeImages(adminClient: SupabaseClient, urls: string[]) {
  const paths = urls.map((u) => (u.includes(BUCKET_PREFIX) ? decodeURIComponent(u.split(BUCKET_PREFIX)[1]) : null)).filter((p): p is string => !!p);
  if (paths.length === 0) return;
  const { error } = await adminClient.storage.from("announcements").remove(paths);
  if (error) console.warn("[announcements] 사진 지우기 실패:", error.message);
}

export async function PATCH(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  if (!(await verifyOperator())) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const { id } = await params;
  const { title, body, imageUrls, pinned, category } = await request.json();
  if (!title?.trim()) return NextResponse.json({ error: "제목을 입력해주세요." }, { status: 400 });

  const adminClient = createClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.SUPABASE_SERVICE_ROLE_KEY!
  );

  // 고치기 전 사진 — 이번에 뺀 사진은 저장소에서도 지운다
  const { data: before } = await adminClient.from("announcements").select("image_urls").eq("id", id).single();

  const { error } = await adminClient
    .from("announcements")
    .update({
      title: title.trim(),
      body: body || null,
      image_urls: Array.isArray(imageUrls) ? imageUrls : [],
      pinned: pinned === true,
      category: cleanCategory(category),
      updated_at: new Date().toISOString(),
    })
    .eq("id", id);

  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  const kept = new Set(Array.isArray(imageUrls) ? imageUrls : []);
  await removeImages(adminClient, ((before?.image_urls as string[] | null) ?? []).filter((u) => !kept.has(u)));
  return NextResponse.json({ ok: true });
}

export async function DELETE(
  _request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  if (!(await verifyOperator())) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const { id } = await params;

  const adminClient = createClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.SUPABASE_SERVICE_ROLE_KEY!
  );

  const { data: before } = await adminClient.from("announcements").select("image_urls").eq("id", id).single();
  const { error } = await adminClient.from("announcements").delete().eq("id", id);
  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  // 공지를 지우면 사진도 저장소에서 지운다
  await removeImages(adminClient, (before?.image_urls as string[] | null) ?? []);
  return NextResponse.json({ ok: true });
}
