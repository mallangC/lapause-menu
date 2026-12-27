// 테스트 DB 전용 도구 — 로그인, 가입 확인 메일 읽기, 테스트 DB 조회
import { execFileSync } from "node:child_process";
import { expect, type Page } from "@playwright/test";
import { PASSWORD } from "./testData";

/** 로그인 화면에서 이메일·비밀번호로 로그인 버튼까지 누른다 (어디로 가는지는 테스트가 확인) */
export async function submitLogin(page: Page, email: string, password = PASSWORD, loginPath = "/login") {
  await page.goto(loginPath);
  await page.getByPlaceholder("이메일").fill(email);
  await page.getByPlaceholder("비밀번호").fill(password);
  await page.locator('button[type="submit"]').click();
}

/** 로컬 테스트 DB에 SQL을 실행하고 결과 첫 칸을 돌려준다 (도커 안 테스트 DB에만 — 운영 DB에는 닿지 않는다) */
export function dbValue(sql: string): string {
  return execFileSync("docker", ["exec", "supabase_db_flo-aide-e2e", "psql", "-U", "postgres", "-At", "-c", sql], {
    encoding: "utf8",
  }).trim();
}

/** 2단계 인증 — 방금 발송된 인증번호를 테스트 DB에서 읽는다 (테스트 서버는 알림톡·메일을 보내지 않는다) */
export async function latestOtpCode(email: string): Promise<string> {
  let code = "";
  await expect
    .poll(() => {
      code = dbValue(
        `select o.code from login_otp_codes o join auth.users u on u.id = o.user_id
         where u.email = '${email}' and not o.consumed order by o.created_at desc limit 1`,
      );
      return code;
    }, { message: "인증번호가 만들어지지 않았어요" })
    .toMatch(/^\d{6}$/);
  return code;
}

/** 가입 확인 메일(로컬 Mailpit)에서 인증 링크를 꺼낸다 */
export async function confirmLinkFor(email: string): Promise<string> {
  const mailpit = "http://127.0.0.1:54324";
  let link = "";
  await expect
    .poll(async () => {
      const list = await fetch(`${mailpit}/api/v1/search?query=${encodeURIComponent(`to:"${email}"`)}`).then((r) => r.json());
      const id = list.messages?.[0]?.ID;
      if (!id) return "";
      const msg = await fetch(`${mailpit}/api/v1/message/${id}`).then((r) => r.json());
      link = (String(msg.Text ?? "").match(/https?:\/\/\S+\/auth\/v1\/verify\S+/) ?? [""])[0].replace(/[)\]>]+$/, "");
      return link;
    }, { message: "가입 확인 메일이 오지 않았어요", timeout: 20_000 })
    .not.toBe("");
  return link;
}
