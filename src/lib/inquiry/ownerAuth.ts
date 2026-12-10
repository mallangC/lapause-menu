import { createClient } from "@/lib/supabase/server";

/** 이 문의가 로그인한 사장님 매장 것인지 — 맞으면 문의와 매장 정보 */
export async function ownerInquiry(inquiryId: string) {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return null;
  // RLS — 자기 매장 문의만 읽힌다
  const { data: inq } = await supabase
    .from("store_inquiries")
    .select("id, company_id, question, ai_parts, status, customer_name, customer_phone, customer_email, answer_token, owner_answer, pii_spans")
    .eq("id", inquiryId)
    .maybeSingle();
  if (!inq) return null;
  const { data: company } = await supabase.from("companies").select("id, name, slug, is_demo, owner_id").eq("id", inq.company_id).maybeSingle();
  if (!company || company.owner_id !== user.id) return null;
  return { inq, company };
}
