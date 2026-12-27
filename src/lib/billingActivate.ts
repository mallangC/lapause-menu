import { reportOpsAlert } from "@/lib/opsAlert";
import { createClient as createAdminClient } from "@supabase/supabase-js";
import { purgeMenuCacheByCompanyId } from "@/lib/menuCache";
import { nextCyclesRemaining, pickPromo, PROMO_CODE_COLUMNS, quoteCharge } from "@/lib/billingPrice";

function getSupabaseAdmin() {
  return createAdminClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.SUPABASE_SERVICE_ROLE_KEY!
  );
}

// 빌링키 발급 완료 후 공통 처리: 최초 구독이면 무료체험 시작, 재구독이면 즉시 결제
// company_subscriptions / billing_logs 쓰기는 호출자의 RLS 권한과 무관하게 항상 성공해야 하므로 서비스 롤 클라이언트를 직접 생성해 사용한다.
export async function activateBillingKey(
  companyId: string,
  subscriptionPlan: "monthly" | "annual",
  billingKey: string
): Promise<{ status: number; body: Record<string, unknown> }> {
  const supabase = getSupabaseAdmin();
  const encodedKey = Buffer.from(`${process.env.TOSS_BILLING_SECRET_KEY!}:`).toString("base64");

  const { data: existingSub } = await supabase
    .from("company_subscriptions")
    .select(`plan, trial_ends_at, plan_expires_at, discount_cycles_remaining, promo:promo_codes(${PROMO_CODE_COLUMNS})`)
    .eq("company_id", companyId)
    .single();

  const alreadyHadTrial = existingSub?.trial_ends_at != null;
  const now = new Date();

  // 무료체험이 아직 남아 있으면(카드 없이 시작한 체험 포함) 지금 결제하지 않고 카드만 등록 — 남은 체험은 그대로, 체험 끝나는 날 첫 결제
  const trialRunning =
    alreadyHadTrial &&
    existingSub?.plan !== "none" &&
    !existingSub?.plan_expires_at &&
    new Date(existingSub!.trial_ends_at as string) > now;
  if (trialRunning) {
    const { error } = await supabase
      .from("company_subscriptions")
      .update({
        plan: subscriptionPlan,
        billing_key: billingKey,
        pg_provider: "toss",
        subscription_plan: subscriptionPlan,
        cancel_at_period_end: false,
      })
      .eq("company_id", companyId);
    if (error) return { status: 500, body: { error: error.message } };

    const { error: logError } = await supabase.from("billing_logs").insert({
      company_id: companyId,
      operator_id: null,
      type: "charge",
      plan: subscriptionPlan,
      amount: 0,
      payment_id: null,
      success: true,
      reason: "무료체험 중 카드 등록 · 체험 종료일에 첫 결제",
    });
    if (logError) console.error("[billingActivate] billing_logs 기록 실패(체험 중 카드 등록):", logError);

    await purgeMenuCacheByCompanyId(companyId);
    return { status: 200, body: { ok: true, trial: true } };
  }

  if (!alreadyHadTrial) {
    const trialEndsAt = new Date(now);
    trialEndsAt.setDate(trialEndsAt.getDate() + 30);

    const { error } = await supabase
      .from("company_subscriptions")
      .upsert(
        {
          company_id: companyId,
          plan: subscriptionPlan,
          billing_key: billingKey,
          pg_provider: "toss",
          subscription_plan: subscriptionPlan,
          trial_ends_at: trialEndsAt.toISOString(),
        },
        { onConflict: "company_id" }
      );

    if (error) return { status: 500, body: { error: error.message } };

    const { error: logError } = await supabase.from("billing_logs").insert({
      company_id: companyId,
      operator_id: null,
      type: "charge",
      plan: subscriptionPlan,
      amount: 0,
      payment_id: null,
      success: true,
      reason: "카드 등록 · 무료체험 시작 (30일)",
    });
    if (logError) console.error("[billingActivate] billing_logs 기록 실패(무료체험):", logError);

    await purgeMenuCacheByCompanyId(companyId);
    return { status: 200, body: { ok: true, trial: true } };
  }

  // 같은 요청이 연달아 두 번 들어와 두 번 결제되는 것을 막는다 (버튼 연타·새로고침 등)
  const { count: recentCharges } = await supabase
    .from("billing_logs")
    .select("id", { count: "exact", head: true })
    .eq("company_id", companyId)
    .eq("type", "charge")
    .eq("success", true)
    .gte("created_at", new Date(now.getTime() - 5 * 60 * 1000).toISOString());
  if (recentCharges) {
    return { status: 409, body: { error: "방금 결제가 처리되었습니다. 잠시 후 화면을 새로고침해주세요." } };
  }

  // 재구독: 즉시 결제 (할인 코드가 적용돼 있으면 할인 금액으로)
  const cyclesRemaining = (existingSub?.discount_cycles_remaining as number | null | undefined) ?? null;
  const quote = quoteCharge(subscriptionPlan, pickPromo(existingSub?.promo), cyclesRemaining);
  const amount = quote.amount;
  const priceLogFields = {
    base_amount: quote.baseAmount,
    discount_amount: quote.discountAmount,
    promo_code_id: quote.promoCodeId,
  };
  const planLabel = subscriptionPlan === "annual" ? "연간" : "월간";
  // 주문번호를 5분 단위로 같게 — 버튼 연타로 두 요청이 동시에 들어와도 토스가 같은 주문번호의 두 번째 결제를 거절한다
  // (바로 위 '5분 안 성공 결제' 확인은 두 요청이 정확히 동시에 오면 둘 다 통과할 수 있어 한 번 더 막는다)
  // 카드 거절 뒤 다시 시도하는 건 막지 않게 — 이 5분 안에 실패한 횟수를 붙여 새 번호로
  const bucket = Math.floor(now.getTime() / (5 * 60 * 1000));
  const { count: recentFails } = await supabase
    .from("billing_logs")
    .select("id", { count: "exact", head: true })
    .eq("company_id", companyId)
    .eq("type", "charge")
    .eq("success", false)
    .gte("created_at", new Date(bucket * 5 * 60 * 1000).toISOString());
  const orderId = `r${companyId.replace(/-/g, "").slice(0, 20)}${bucket}f${recentFails ?? 0}`;

  // 카드만 먼저 저장한다 — 구독(plan)은 결제가 끝난 뒤에 켠다 (카드가 거절됐는데 메뉴판·대시보드가 열리지 않게)
  const { error: upsertError } = await supabase
    .from("company_subscriptions")
    .upsert(
      {
        company_id: companyId,
        billing_key: billingKey,
        pg_provider: "toss",
        subscription_plan: subscriptionPlan,
      },
      { onConflict: "company_id" }
    );

  if (upsertError) return { status: 500, body: { error: upsertError.message } };

  // 100% 할인이면 토스 결제 없이 바로 기간을 시작한다
  let paymentKey: string | null = null;
  if (amount > 0) {
    const payRes = await fetch(
      `https://api.tosspayments.com/v1/billing/${encodeURIComponent(billingKey)}`,
      {
        method: "POST",
        headers: {
          Authorization: `Basic ${encodedKey}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          customerKey: companyId,
          amount,
          orderId,
          orderName: `Flo.Aide ${planLabel} 구독`,
        }),
      }
    );

    if (!payRes.ok) {
      const payError = await payRes.json().catch(() => ({}));
      console.error("[billingActivate] 즉시 결제 실패:", payError);

      const { error: logError } = await supabase.from("billing_logs").insert({
        company_id: companyId,
        operator_id: null,
        type: "charge",
        plan: subscriptionPlan,
        amount,
        ...priceLogFields,
        payment_id: null,
        success: false,
        error_message: (payError as { message?: string }).message ?? "결제 실패",
      });
      if (logError) console.error("[billingActivate] billing_logs 기록 실패(즉시결제 실패):", logError);

      return { status: 400, body: { error: (payError as { message?: string }).message ?? "결제에 실패했습니다." } };
    }

    const payData = await payRes.json();

    if (payData.status !== "DONE") {
      const { error: logError } = await supabase.from("billing_logs").insert({
        company_id: companyId,
        operator_id: null,
        type: "charge",
        plan: subscriptionPlan,
        amount,
        ...priceLogFields,
        payment_id: null,
        success: false,
        error_message: payData.message ?? "결제 실패",
      });
      if (logError) console.error("[billingActivate] billing_logs 기록 실패(결제 미완료):", logError);

      return { status: 400, body: { error: payData.message ?? "결제에 실패했습니다." } };
    }
    paymentKey = payData.paymentKey ?? orderId;
  }

  const expiresAt = new Date(now);
  if (subscriptionPlan === "annual") {
    expiresAt.setDate(expiresAt.getDate() + 365);
  } else {
    expiresAt.setDate(expiresAt.getDate() + 30);
  }

  const [{ error: updateError }, { error: logError }] = await Promise.all([
    supabase
      .from("company_subscriptions")
      .update({
        plan: subscriptionPlan,
        plan_expires_at: expiresAt.toISOString(),
        payment_retry_count: 0,
        next_retry_at: null,
        discount_cycles_remaining: nextCyclesRemaining(quote, cyclesRemaining),
      })
      .eq("company_id", companyId),
    supabase.from("billing_logs").insert({
      company_id: companyId,
      operator_id: null,
      type: "charge",
      plan: subscriptionPlan,
      amount,
      ...priceLogFields,
      payment_id: paymentKey,
      success: true,
      reason: quote.promoCodeId ? "재구독 즉시 결제 (할인 코드 적용)" : "재구독 즉시 결제",
    }),
  ]);
  if (updateError) {
    console.error("[billingActivate] plan·plan_expires_at 갱신 실패:", updateError);
    // 돈은 받았는데 구독이 켜지지 않았다 — 운영자가 플랜·기간을 직접 맞춰 줘야 한다
    await reportOpsAlert(supabase, {
      kind: "billing_extend_failed",
      companyId,
      title: "구독 결제됐지만 구독 켜기·이용 기간 연장 실패 — 플랜·기간 직접 반영 필요",
      detail: `${amount.toLocaleString()}원 · ${planLabel} · 결제키 ${paymentKey ?? "(할인 100%)"} · ${updateError.message}`,
    });
  }
  if (logError) console.error("[billingActivate] billing_logs 기록 실패(즉시결제 성공):", logError);

  // 구독 상태가 바뀌면 공개 메뉴판(영업 중/서비스 중지) 캐시도 비운다
  await purgeMenuCacheByCompanyId(companyId);
  return { status: 200, body: { ok: true, trial: false } };
}
