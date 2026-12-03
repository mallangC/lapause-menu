import { NextRequest, NextResponse } from "next/server";
import { getAuthUser } from "@/lib/supabase/authUser";
import { createAdminClient } from "@/lib/supabase/admin";
import { createClient } from "@/lib/supabase/server";
import { normalizeTrafficSource } from "@/lib/trafficSource";
import { ipAllowed } from "@/lib/transferRateLimit";

export const dynamic = "force-dynamic";

// 검색엔진·미리보기 봇은 방문 수에서 제외 (대부분 JS를 실행하지 않지만, 실행하는 봇도 있어 한 번 더 거른다)
const BOT_UA = /bot|crawl|spider|slurp|preview|facebookexternalhit|headless|lighthouse|pingdom|monitor/i;

// 메뉴판 방문 1회 기록 — 매장·날짜·유입 출처별 숫자만 올린다 (개인정보 저장 없음)
export async function POST(req: NextRequest) {
  if (BOT_UA.test(req.headers.get("user-agent") ?? "")) return new NextResponse(null, { status: 204 });
  // 개발 서버(localhost)도 운영 DB를 쓰므로, 개발하며 연 메뉴판은 운영 통계에 세지 않는다
  if (process.env.NODE_ENV !== "production") return new NextResponse(null, { status: 204 });

  const { slug, source } = await req.json().catch(() => ({}));
  if (typeof slug !== "string" || !slug || slug.length > 100) return new NextResponse(null, { status: 204 });

  const db = createAdminClient();
  // 서로 기다릴 필요 없는 일은 동시에 (예전엔 차례로 4번 왕복)
  // · 방문 수 부풀리기 막기 — IP별 1분 20회·하루 200회 (넘으면 조용히 세지 않는다)
  // · 매장 찾기 — 주소(slug)로 바로 (get_company_id_by_slug와 같은 조건: slug가 같은 매장 1곳)
  // · 로그인했는지 — 서버 안에서 확인 (손님은 로그인하지 않는다)
  const [allowed, { data: company }, user] = await Promise.all([
    ipAllowed(db, req, "visit", 20, 200),
    db.from("companies").select("id, is_demo, owner_id").eq("slug", slug).limit(1).maybeSingle(),
    createClient().then((c) => getAuthUser(c)),
  ]);
  if (!allowed) return new NextResponse(null, { status: 204 });
  if (!company) return new NextResponse(null, { status: 204 });
  const companyId = company.id;

  // 데모 매장 방문은 집계하지 않음
  if (company.is_demo) return new NextResponse(null, { status: 204 });

  // 이 매장 사장님·운영자가 연 메뉴판은 손님 방문이 아니라 세지 않는다 (로그인한 경우만)
  if (user) {
    if (user.id === company.owner_id) return new NextResponse(null, { status: 204 });
    const { data: me } = await db.from("profiles").select("role").eq("user_id", user.id).maybeSingle();
    if (me?.role === "operator") return new NextResponse(null, { status: 204 });
  }

  const { error } = await db.rpc("record_menu_visit", {
    p_company_id: companyId,
    p_source: normalizeTrafficSource(source) ?? "direct",
  });
  if (error) console.error("[visit] 방문 기록 실패:", error.message);

  return new NextResponse(null, { status: 204 });
}
