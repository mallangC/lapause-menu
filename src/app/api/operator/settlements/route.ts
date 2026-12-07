import { NextRequest, NextResponse } from "next/server";
import { createClient as createServerAuthClient } from "@/lib/supabase/server";
import { createClient } from "@supabase/supabase-js";

async function verifyOperator() {
  const supabase = await createServerAuthClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return false;
  const { data: profile } = await supabase
    .from("profiles")
    .select("role")
    .eq("user_id", user.id)
    .single();
  return profile?.role === "operator";
}

export async function GET() {
  if (!(await verifyOperator())) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const adminClient = createClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.SUPABASE_SERVICE_ROLE_KEY!
  );

  const { data: settlementsRaw, error } = await adminClient
    .from("settlements")
    .select("*")
    .order("created_at", { ascending: false });

  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  if (!settlementsRaw?.length) return NextResponse.json([]);

  const companyIds = [...new Set(settlementsRaw.map(s => s.company_id))];
  const settlementIds = settlementsRaw.map(s => s.id);

  const [{ data: companies }, { data: reservationMappings }] = await Promise.all([
    adminClient
      .from("companies")
      .select("id, name, company_settings(business_number, settlement_bank_name, settlement_bank_account, settlement_bank_holder)")
      .in("id", companyIds),
    adminClient
      .from("reservations")
      .select("settlement_id")
      .in("settlement_id", settlementIds),
  ]);

  const companyMap = new Map((companies ?? []).map(c => [c.id, c]));
  const countMap = new Map<string, number>();
  for (const r of reservationMappings ?? []) {
    if (r.settlement_id) {
      countMap.set(r.settlement_id, (countMap.get(r.settlement_id) ?? 0) + 1);
    }
  }

  const settlements = settlementsRaw.map(s => {
    const company = companyMap.get(s.company_id);
    const settings = Array.isArray(company?.company_settings)
      ? company.company_settings[0]
      : company?.company_settings;
    return {
      ...s,
      company_name: company?.name ?? "",
      // 정산할 때 보낸 계좌 (예전 내역은 기록이 없으면 지금 정산 계좌)
      bank_name: s.bank_name ?? settings?.settlement_bank_name ?? null,
      bank_account: s.bank_account ?? settings?.settlement_bank_account ?? null,
      bank_holder: s.bank_holder ?? settings?.settlement_bank_holder ?? null,
      business_number: settings?.business_number ?? null,
      reservation_count: countMap.get(s.id) ?? 0,
    };
  });

  return NextResponse.json(settlements);
}

export async function POST(request: NextRequest) {
  if (!(await verifyOperator())) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const body = await request.json();
  const { company_id, period_start, period_end, dry_run } = body;

  if (!company_id || !period_start || !period_end) {
    return NextResponse.json({ error: "필수 값이 누락되었습니다." }, { status: 400 });
  }

  const adminClient = createClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.SUPABASE_SERVICE_ROLE_KEY!
  );

  const { data: companyRow } = await adminClient.from("companies").select("is_demo").eq("id", company_id).single();
  if (companyRow?.is_demo) {
    return NextResponse.json({ error: "데모 매장은 정산 대상이 아닙니다." }, { status: 400 });
  }
  // 정산 계좌 — 판매 신청 승인 때 고정한 계좌만
  const { data: bank } = await adminClient
    .from("company_settings")
    .select("settlement_bank_name, settlement_bank_account, settlement_bank_holder")
    .eq("company_id", company_id)
    .single();
  if (!bank?.settlement_bank_account) {
    return NextResponse.json({ error: "판매 신청이 승인된 정산 계좌가 없습니다." }, { status: 400 });
  }

  const { data: reservations, error: rErr } = await adminClient
    .from("reservations")
    .select("id, final_price, paid_amount")
    .eq("company_id", company_id)
    .eq("paid", true)
    // 카드로 실제 결제된 건만 (사장님이 무통장 입금 등으로 '결제완료' 표시만 한 건은 Flo.Aide가 받은 돈이 아님)
    .not("payment_id", "is", null)
    .is("settlement_id", null)
    .is("deleted_at", null)
    .eq("status", "픽업/배송완료")
    .gte("created_at", `${period_start}T00:00:00+09:00`) // 한국 시간 기준
    .lte("created_at", `${period_end}T23:59:59+09:00`);

  if (rErr) return NextResponse.json({ error: rErr.message }, { status: 500 });

  // 토스가 실제로 승인한 금액 기준 (예전 결제 건은 final_price로 대체)
  const total = (reservations ?? []).reduce((sum, r) => sum + (r.paid_amount ?? r.final_price ?? 0), 0);
  const count = reservations?.length ?? 0;

  if (dry_run) return NextResponse.json({ count, total });
  if (count === 0) {
    return NextResponse.json({ error: "정산 대상 예약이 없습니다." }, { status: 400 });
  }

  const year_month = period_start.slice(0, 7);

  const { data: settlement, error: sErr } = await adminClient
    .from("settlements")
    .insert({ company_id, period_start, period_end, year_month, total_amount: total, bank_name: bank.settlement_bank_name, bank_account: bank.settlement_bank_account, bank_holder: bank.settlement_bank_holder })
    .select()
    .single();

  if (sErr) return NextResponse.json({ error: sErr.message }, { status: 500 });

  await adminClient
    .from("reservations")
    .update({ settlement_id: settlement.id })
    .in("id", reservations!.map(r => r.id));

  return NextResponse.json({ settlement });
}
