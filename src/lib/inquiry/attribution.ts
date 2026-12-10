import type { SupabaseClient } from "@supabase/supabase-js";

// 주문이 문의에서 이어졌는지 — 같은 방문자(visitor_id)가 주문 전 N일 안에 문의했으면
// · 사장님에게 넘긴 문의(forwarded·answered)가 있으면 'owner' — 사장님이 응대한 주문
// · 아니고 AI가 답을 준 문의가 있으면 'ai' — AI 답만 보고 바로든 나중에든 주문
// · 관련 없는 질문·AI가 하나도 못 답한 문의는 치지 않는다
export const INQUIRY_ATTRIBUTION_DAYS = 7;

export type InquiryVia = "ai" | "owner";

export async function inquiryAttribution(
  db: SupabaseClient,
  companyId: string,
  visitorId: string | null,
): Promise<{ inquiry_via: InquiryVia; inquiry_id: string } | null> {
  if (!visitorId) return null;
  const since = new Date(Date.now() - INQUIRY_ATTRIBUTION_DAYS * 24 * 60 * 60 * 1000).toISOString();
  const { data } = await db
    .from("store_inquiries")
    .select("id, status, ai_parts")
    .eq("company_id", companyId)
    .eq("visitor_id", visitorId)
    .gte("created_at", since)
    .order("created_at", { ascending: false })
    .limit(20);
  const rows = (data ?? []) as { id: string; status: string; ai_parts: { answer?: string }[] | null }[];
  const owner = rows.find((r) => r.status === "forwarded" || r.status === "answered" || r.status === "dismissed");
  if (owner) return { inquiry_via: "owner", inquiry_id: owner.id };
  const ai = rows.find((r) => (r.status === "ai_answered" || r.status === "needs_owner") && (r.ai_parts ?? []).some((p) => p.answer));
  if (ai) return { inquiry_via: "ai", inquiry_id: ai.id };
  return null;
}
