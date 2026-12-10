import { redirect } from "next/navigation";
import { getAuthUser } from "@/lib/supabase/authUser";
import Link from "next/link";
import Image from "next/image";
import { createClient } from "@/lib/supabase/server";
import { createClient as createAdminClient } from "@supabase/supabase-js";
import AnnouncementsBoardClient from "./AnnouncementsBoardClient";
import { cleanCategory } from "./announcementShared";

// ?id=공지번호 — 공지마다 주소가 달라 뒤로가기·링크 공유가 된다
// ?write=new 새 공지 작성 / ?edit=공지번호 수정 (운영자만)
export default async function AnnouncementsPage({ searchParams }: { searchParams: Promise<{ id?: string; write?: string; edit?: string }> }) {
  const { id: initialId, write, edit } = await searchParams;
  const supabase = await createClient();
  const user = await getAuthUser(supabase);
  if (!user) redirect("/login");

  const { data: profile } = await supabase
    .from("profiles")
    .select("role")
    .eq("user_id", user.id)
    .single();

  const isOperator = profile?.role === "operator";

  const adminClient = createAdminClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.SUPABASE_SERVICE_ROLE_KEY!
  );

  let { data: announcements } = await adminClient
    .from("announcements")
    .select("id, created_at, updated_at, title, body, image_urls, view_count, pinned, category")
    .order("created_at", { ascending: false });
  // 고정·분류 칸(20261210c)을 아직 안 만든 DB — 예전 칸만 읽는다
  if (!announcements) {
    const { data } = await adminClient
      .from("announcements")
      .select("id, created_at, updated_at, title, body, image_urls, view_count")
      .order("created_at", { ascending: false });
    announcements = (data ?? []).map((a) => ({ ...a, pinned: false, category: null }));
  }

  return (
    <div className="min-h-screen bg-gray-100">
      <header className="border-b border-beige-200 bg-white/80 backdrop-blur-sm sticky top-0 z-10">
        <div className="max-w-3xl mx-auto px-5 py-4 flex items-center justify-between">
          <Image src="/logo-light.png" alt="Flo.Aide" width={80} height={28} className="object-contain" />
          <Link href="/" className="text-xs text-gray-400 hover:text-gray-700 transition-colors">
            ← 홈
          </Link>
        </div>
      </header>

      <main className="max-w-3xl mx-auto px-5 py-10">
        <div className="mb-8 pb-6 border-b border-gray-200">
          <p className="text-xs font-semibold tracking-[0.2em] text-gold-500 uppercase mb-3">Announcements</p>
          <h1 className="text-2xl font-light text-gray-900">공지사항</h1>
          <p className="text-sm text-gray-500 mt-2">Flo.Aide 서비스 소식과 업데이트를 알려드려요.</p>
        </div>

        <AnnouncementsBoardClient
          announcements={(announcements ?? []).map((a) => ({ ...a, image_urls: a.image_urls ?? [], pinned: !!a.pinned, category: cleanCategory(a.category) }))}
          canEdit={isOperator}
          initialId={initialId ?? null}
          initialEditor={write === "new" ? "new" : edit ?? null}
        />
      </main>
    </div>
  );
}
