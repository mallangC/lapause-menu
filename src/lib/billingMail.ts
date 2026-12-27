// 구독·무료 체험 안내 메일 (Resend) — 정기결제 Workflow(Cloudflare 워커)에서 보낸다
// Next 전용 모듈을 쓰지 않아 워커 안에서도 그대로 동작한다. 모양은 예전 billing-charge 함수·환불 메일과 같다.
import type { SupabaseClient } from "@supabase/supabase-js";

const SITE = "https://www.flo-aide.com";

/** 메일 보내기 — 실패하면 던진다(Workflow step이 다시 시도하도록). 키가 없으면(로컬 등) 조용히 건너뜀 */
export async function sendMail(apiKey: string | undefined, to: string, subject: string, html: string) {
  if (!apiKey) return false;
  const res = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: { "Content-Type": "application/json", Authorization: `Bearer ${apiKey}` },
    body: JSON.stringify({ from: "Flo.Aide <noreply@flo-aide.com>", to, subject, html }),
  });
  if (!res.ok) throw new Error(`메일 발송 실패 (${res.status}) ${await res.text().catch(() => "")}`);
  return true;
}

/** 매장 사장님 이메일·매장 이름·주소(slug) */
export async function loadOwner(db: SupabaseClient, companyId: string) {
  const { data: company } = await db.from("companies").select("name, slug, owner_id").eq("id", companyId).maybeSingle();
  if (!company?.owner_id) return null;
  const { data } = await db.auth.admin.getUserById(company.owner_id);
  const email = data?.user?.email;
  if (!email) return null;
  return { email, name: (company.name as string) || "매장", slug: company.slug as string };
}

/** 한국 시간 날짜 — 2026. 12. 24. */
export function krDate(iso: string) {
  return new Date(iso).toLocaleDateString("ko-KR", { timeZone: "Asia/Seoul" });
}

function esc(s: string) {
  return s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
}

/** 메일 맨 아래 — 자동 발송 안내 + 문의 + 사업자 정보 (사이트 푸터 FloAideFooter 와 같은 정보). 환불 메일도 같이 쓴다 */
export const MAIL_FOOTER = `      <tr>
        <td style="background:#faf7f2;border-top:1px solid #ede8e0;padding:20px 32px;text-align:center;">
          <p style="margin:0 0 8px;font-size:12px;color:#b0a090;">본 메일은 자동 발송된 메일입니다. · 문의 <a href="mailto:contact@flo-aide.com" style="color:#9a7a3a;text-decoration:none;">contact@flo-aide.com</a></p>
          <p style="margin:0;font-size:11px;line-height:1.7;color:#c0b2a2;">말랑 스튜디오 | 대표자 최경재 | 사업자등록번호 698-15-00460<br>서울특별시 관악구 남부순환로 168나길 14-2 · <a href="${SITE}" style="color:#c0b2a2;text-decoration:none;">flo-aide.com</a></p>
        </td>
      </tr>`;

const planUrl = (slug: string) => `${SITE}/${encodeURIComponent(slug)}/admin/dashboard?tab=plan`;

function layout(body: string, button: { label: string; href: string }) {
  return `<!DOCTYPE html>
<html>
<body style="margin:0;padding:0;background:#f5f0ea;">
<table width="100%" cellpadding="0" cellspacing="0" style="background:#f5f0ea;padding:32px 16px;">
  <tr><td align="center">
    <table width="480" cellpadding="0" cellspacing="0" style="background:#ffffff;border-radius:16px;overflow:hidden;font-family:'Apple SD Gothic Neo',sans-serif;word-break:keep-all;">
      <tr>
        <td style="background:#2c2416;padding:28px 32px;text-align:center;">
          <img src="${SITE}/logo-light.png" alt="Flo.Aide" height="28" style="display:block;margin:0 auto;filter:brightness(0) invert(1);" />
        </td>
      </tr>
      <tr><td style="background:#c9a96e;height:3px;font-size:0;line-height:0;">&nbsp;</td></tr>
      <tr><td style="padding:32px 32px 24px;">${body}</td></tr>
      <tr>
        <td style="padding:0 32px 32px;text-align:center;">
          <a href="${button.href}" style="display:inline-block;background:#6b5c4a;color:#ffffff;text-decoration:none;font-size:14px;font-weight:600;padding:12px 32px;border-radius:8px;">${button.label}</a>
        </td>
      </tr>
${MAIL_FOOTER}
    </table>
  </td></tr>
</table>
</body>
</html>`;
}

function title(text: string, color = "#2c2416") {
  return `<p style="margin:0 0 8px;font-size:20px;font-weight:700;color:${color};">${text}</p>`;
}

function greet(name: string, line: string) {
  return `<p style="margin:0 0 24px;font-size:14px;color:#6b5c4a;line-height:1.6;">안녕하세요, <strong>${esc(name)}</strong> 관리자님.<br>${line}</p>`;
}

function rows(items: [string, string][]) {
  return `<table width="100%" cellpadding="0" cellspacing="0" style="border:1px solid #ede8e0;border-radius:12px;overflow:hidden;font-size:14px;">
${items
  .map(
    ([k, v], i) => `  <tr style="${i === 0 ? "background:#faf7f2;" : "border-top:1px solid #ede8e0;"}">
    <td style="padding:12px 16px;color:#9a7a3a;font-weight:600;width:40%;">${k}</td>
    <td style="padding:12px 16px;color:#2c2416;font-weight:700;">${v}</td>
  </tr>`,
  )
  .join("\n")}
</table>`;
}

function box(label: string, text: string, tone: "amber" | "red") {
  const c = tone === "red" ? { bg: "#fff5f5", bd: "#fecaca", h: "#c0392b", t: "#7f1d1d" } : { bg: "#fffbeb", bd: "#fde68a", h: "#92400e", t: "#78350f" };
  return `<div style="background:${c.bg};border:1px solid ${c.bd};border-radius:12px;padding:16px 20px;margin-bottom:20px;">
  <p style="margin:0 0 4px;font-size:13px;font-weight:600;color:${c.h};">${label}</p>
  <p style="margin:0;font-size:13px;color:${c.t};line-height:1.6;">${text}</p>
</div>`;
}

function note(text: string) {
  return `<p style="margin:0;font-size:14px;color:#6b5c4a;line-height:1.6;">${text}</p>`;
}

// ── 정기결제 ──

export function renewSuccessMail(o: { name: string; slug: string; planLabel: string; amount: number; discounted: boolean; nextDate: string }) {
  const amount = `₩${o.amount.toLocaleString()}${o.discounted ? " (할인 코드 적용)" : ""}`;
  return {
    subject: `[Flo.Aide] ${o.planLabel} 구독 결제가 완료되었습니다`,
    html: layout(
      title("구독 결제 완료") +
        greet(o.name, "아래 내역으로 결제가 정상 완료되었습니다.") +
        rows([["플랜", o.planLabel], ["결제 금액", amount], ["다음 결제일", o.nextDate]]),
      { label: "구독 정보 보기", href: planUrl(o.slug) },
    ),
  };
}

export function renewFailedMail(o: { name: string; slug: string; planLabel: string; reason: string; attempt: number; totalRetries: number; last: boolean }) {
  return {
    subject: `[Flo.Aide] 구독 결제에 실패했습니다 (${o.attempt}/${o.totalRetries}회)`,
    html: layout(
      title("결제 실패 알림", "#d97706") +
        greet(o.name, `${o.planLabel} 구독 결제에 실패했습니다.`) +
        box("실패 사유", esc(o.reason), "amber") +
        note(
          (o.last
            ? "내일 마지막으로 한 번 더 결제를 시도합니다. 이때도 실패하면 구독이 해지되고, 손님 메뉴판이 잠겨 보이지 않게 됩니다."
            : "내일 자동으로 다시 결제를 시도합니다.") + "<br>카드 잔액과 유효기간을 확인해 주세요.",
        ),
      { label: "카드 정보 확인하기", href: planUrl(o.slug) },
    ),
  };
}

export function renewDowngradedMail(o: { name: string; slug: string; reason: string }) {
  return {
    subject: "[Flo.Aide] 결제 실패로 구독이 해지되었습니다",
    html: layout(
      title("구독 해지 안내", "#c0392b") +
        greet(o.name, "결제 시도가 모두 실패하여 구독이 해지되었습니다.") +
        box("실패 사유", esc(o.reason), "red") +
        note("지금은 손님 메뉴판이 잠겨 보이지 않고, 관리자 화면은 보기 전용으로 바뀌었습니다.<br>다시 구독하시면 바로 이전처럼 이용할 수 있습니다."),
      { label: "다시 구독하기", href: planUrl(o.slug) },
    ),
  };
}

// ── 카드 없는 무료 체험 ──

export function trialEndingMail(o: { name: string; slug: string; daysLeft: number; endDate: string }) {
  const when = o.daysLeft <= 1 ? "내일" : `${o.daysLeft}일 뒤`;
  return {
    subject: `[Flo.Aide] 무료 체험이 ${when} 끝납니다`,
    html: layout(
      title(`무료 체험 종료 ${o.daysLeft <= 1 ? "하루 전" : `${o.daysLeft}일 전`}`) +
        greet(o.name, `무료 체험이 <strong>${o.endDate}</strong>에 끝납니다.`) +
        box(
          "체험이 끝나기 전에 구독하지 않으면",
          "손님 메뉴판이 잠겨 손님에게 보이지 않고, 상담·주문도 받을 수 없게 됩니다.<br>관리자 화면은 보기 전용으로 바뀝니다.",
          "amber",
        ) +
        note("지금 구독해도 남은 체험 기간은 그대로 쓰실 수 있고, 첫 결제는 체험이 끝나는 날 진행됩니다."),
      { label: "구독하기", href: planUrl(o.slug) },
    ),
  };
}

export function trialEndedMail(o: { name: string; slug: string }) {
  return {
    subject: "[Flo.Aide] 무료 체험이 끝났습니다",
    html: layout(
      title("무료 체험 종료") +
        greet(o.name, "30일 무료 체험이 끝났습니다.") +
        box("지금 상태", "손님 메뉴판이 잠겨 손님에게 보이지 않고, 관리자 화면은 보기 전용입니다.", "red") +
        note("구독하시면 입력해 두신 메뉴·설정 그대로 바로 다시 이용할 수 있습니다."),
      { label: "구독하기", href: planUrl(o.slug) },
    ),
  };
}
