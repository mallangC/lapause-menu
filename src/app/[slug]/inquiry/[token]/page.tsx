import { notFound } from "next/navigation";
import type { Metadata } from "next";
import Link from "next/link";
import { createAdminClient } from "@/lib/supabase/admin";

// 손님 문의 답변 보기 — 사장님이 답하면 알림톡·문자의 [답변 보기]로 연다 (로그인 없이, 추측할 수 없는 코드)
// 답변 후 30일이 지나 개인정보와 질문 원문을 지우면 닫힌다

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "문의 답변", robots: { index: false, follow: false } };

export default async function InquiryAnswerPage({ params }: { params: Promise<{ slug: string; token: string }> }) {
  const { slug, token } = await params;
  if (!/^[a-f0-9]{32}$/.test(token)) notFound();

  const db = createAdminClient();
  const { data: inq } = await db
    .from("store_inquiries")
    .select("question, owner_answer, answered_at, pii_deleted_at, company_id")
    .eq("answer_token", token)
    .maybeSingle();
  const { data: company } = inq ? await db.from("companies").select("id, name, slug").eq("id", inq.company_id).maybeSingle() : { data: null };
  if (!inq || !company || company.slug !== slug) notFound();

  const closed = !!inq.pii_deleted_at;
  return (
    <div className="min-h-screen bg-beige-100 px-4 py-10">
      <div className="max-w-md mx-auto space-y-4">
        <p className="text-center text-sm text-gray-500">{company.name}</p>
        <h1 className="text-center text-xl font-semibold text-gray-900">문의 답변</h1>
        {closed ? (
          <div className="bg-white rounded-2xl p-6 text-center text-sm text-gray-500">답변 후 30일이 지나 볼 수 없는 문의예요.</div>
        ) : (
          <>
            <div className="bg-white rounded-2xl p-5">
              <p className="text-xs text-gray-400 mb-1">문의하신 내용</p>
              <p className="text-[15px] text-gray-800 whitespace-pre-line break-keep">{inq.question}</p>
            </div>
            <div className="bg-white rounded-2xl p-5 border border-gold-400/50">
              <p className="text-xs text-gold-600 mb-1">사장님 답변</p>
              {inq.owner_answer ? (
                <p className="text-[15px] text-gray-900 whitespace-pre-line break-keep">{inq.owner_answer}</p>
              ) : (
                <p className="text-[15px] text-gray-400">아직 답변을 준비하고 있어요.</p>
              )}
            </div>
          </>
        )}
        <Link href={`/${company.slug}`} className="block text-center rounded-xl bg-gold-500 text-white py-3 text-[15px] font-medium hover:bg-gold-600">
          주문하러 가기
        </Link>
      </div>
    </div>
  );
}
