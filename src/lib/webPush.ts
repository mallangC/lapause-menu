import type { SupabaseClient } from "@supabase/supabase-js";

// 웹 푸시 — 사장님이 '이 기기로 알림 받기'를 켠 휴대폰·PC로 알림을 보낸다 (무료)
// Cloudflare Workers 에서도 돌도록 외부 라이브러리 없이 Web Crypto 로 직접:
//  · VAPID(RFC 8292) — 우리 서버가 보낸 알림임을 서명(ES256 JWT)으로 증명
//  · 내용 암호화(RFC 8291, aes128gcm) — 받는 기기만 풀 수 있게
// 키: VAPID_PUBLIC_KEY(공개, wrangler.toml vars) · VAPID_PRIVATE_KEY(비밀, wrangler secret)

const SUBJECT = "mailto:contact@flo-aide.com";
const enc = new TextEncoder();

const b64urlToBytes = (s: string): Uint8Array => {
  const b64 = s.replace(/-/g, "+").replace(/_/g, "/") + "===".slice((s.length + 3) % 4);
  const bin = atob(b64);
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
};
const bytesToB64url = (b: Uint8Array): string => {
  let bin = "";
  for (const x of b) bin += String.fromCharCode(x);
  return btoa(bin).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
};
const concat = (...parts: Uint8Array[]): Uint8Array => {
  const out = new Uint8Array(parts.reduce((n, p) => n + p.length, 0));
  let o = 0;
  for (const p of parts) { out.set(p, o); o += p.length; }
  return out;
};

async function hkdf(salt: Uint8Array, ikm: Uint8Array, info: Uint8Array, length: number): Promise<Uint8Array> {
  const key = await crypto.subtle.importKey("raw", ikm as BufferSource, "HKDF", false, ["deriveBits"]);
  const bits = await crypto.subtle.deriveBits({ name: "HKDF", hash: "SHA-256", salt: salt as BufferSource, info: info as BufferSource }, key, length * 8);
  return new Uint8Array(bits);
}

/** VAPID 서명 (Authorization 헤더 값) — 받는 곳(푸시 서버) 주소마다 */
async function vapidAuthorization(endpoint: string, publicKey: string, privateKey: string): Promise<string> {
  const pub = b64urlToBytes(publicKey);
  const signingKey = await crypto.subtle.importKey(
    "jwk",
    { kty: "EC", crv: "P-256", d: privateKey, x: bytesToB64url(pub.slice(1, 33)), y: bytesToB64url(pub.slice(33, 65)), ext: true },
    { name: "ECDSA", namedCurve: "P-256" },
    false,
    ["sign"],
  );
  const header = bytesToB64url(enc.encode(JSON.stringify({ typ: "JWT", alg: "ES256" })));
  const claims = bytesToB64url(enc.encode(JSON.stringify({
    aud: new URL(endpoint).origin,
    exp: Math.floor(Date.now() / 1000) + 12 * 60 * 60,
    sub: SUBJECT,
  })));
  const unsigned = `${header}.${claims}`;
  const sig = new Uint8Array(await crypto.subtle.sign({ name: "ECDSA", hash: "SHA-256" }, signingKey, enc.encode(unsigned)));
  return `vapid t=${unsigned}.${bytesToB64url(sig)}, k=${publicKey}`;
}

/** 알림 내용 암호화 (aes128gcm 한 덩어리) */
async function encryptPayload(payload: string, p256dh: string, auth: string): Promise<Uint8Array> {
  const clientPub = b64urlToBytes(p256dh);
  const authSecret = b64urlToBytes(auth);

  // 이번 알림만 쓰는 서버 쪽 키
  const local = (await crypto.subtle.generateKey({ name: "ECDH", namedCurve: "P-256" }, true, ["deriveBits"])) as CryptoKeyPair;
  const localPub = new Uint8Array(await crypto.subtle.exportKey("raw", local.publicKey));
  const clientKey = await crypto.subtle.importKey("raw", clientPub as BufferSource, { name: "ECDH", namedCurve: "P-256" }, false, []);
  const shared = new Uint8Array(await crypto.subtle.deriveBits({ name: "ECDH", public: clientKey }, local.privateKey, 256));

  const ikm = await hkdf(authSecret, shared, concat(enc.encode("WebPush: info\0"), clientPub, localPub), 32);
  const salt = crypto.getRandomValues(new Uint8Array(16));
  const cek = await hkdf(salt, ikm, enc.encode("Content-Encoding: aes128gcm\0"), 16);
  const nonce = await hkdf(salt, ikm, enc.encode("Content-Encoding: nonce\0"), 12);

  const aesKey = await crypto.subtle.importKey("raw", cek as BufferSource, "AES-GCM", false, ["encrypt"]);
  const plain = concat(enc.encode(payload), new Uint8Array([2])); // 마지막 덩어리 표시
  const cipher = new Uint8Array(await crypto.subtle.encrypt({ name: "AES-GCM", iv: nonce as BufferSource }, aesKey, plain as BufferSource));

  const rs = new Uint8Array([0, 0, 16, 0]); // 레코드 크기 4096
  return concat(salt, rs, new Uint8Array([localPub.length]), localPub, cipher);
}

export interface PushSubscriptionRow {
  endpoint: string;
  p256dh: string;
  auth: string;
}

export interface PushMessage {
  title: string;
  body: string;
  /** 알림을 누르면 열 화면 */
  url: string;
  /** 같은 tag 알림은 하나로 합쳐진다 (없으면 매번 새로) */
  tag?: string;
}

/** 기기 하나로 보내기 — 결과 상태 코드 (404·410 이면 그 기기 구독이 끝난 것) */
export async function sendWebPush(sub: PushSubscriptionRow, message: PushMessage): Promise<number> {
  const publicKey = process.env.VAPID_PUBLIC_KEY;
  const privateKey = process.env.VAPID_PRIVATE_KEY;
  if (!publicKey || !privateKey) throw new Error("VAPID 키가 설정되지 않았습니다.");

  const body = await encryptPayload(JSON.stringify(message), sub.p256dh, sub.auth);
  const res = await fetch(sub.endpoint, {
    method: "POST",
    headers: {
      Authorization: await vapidAuthorization(sub.endpoint, publicKey, privateKey),
      "Content-Encoding": "aes128gcm",
      "Content-Type": "application/octet-stream",
      TTL: String(24 * 60 * 60),
      Urgency: "high",
    },
    body: body as BodyInit,
  });
  return res.status;
}

/** 매장 사장님이 알림을 켠 모든 기기로 — 실패해도 예약 처리에는 영향 없게 조용히 넘어간다
 *  돌려주는 값: 알림이 전달된 기기 수 (0이면 알림톡을 미루지 않고 바로 보낸다) */
export async function sendOwnerPush(
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  db: SupabaseClient<any, any, any>,
  companyId: string,
  message: PushMessage,
): Promise<number> {
  try {
    if (!process.env.VAPID_PUBLIC_KEY || !process.env.VAPID_PRIVATE_KEY) return 0;
    const { data: subs } = await db.from("push_subscriptions").select("endpoint, p256dh, auth").eq("company_id", companyId);
    return await sendToSubscriptions(db, (subs ?? []) as PushSubscriptionRow[], message);
  } catch (err) {
    console.warn("[webPush] 오류:", err);
    return 0;
  }
}

/** 운영자가 알림을 켠 모든 기기로 (판매 신청 접수 등) — 실패해도 원래 처리는 막지 않는다 */
export async function sendOperatorPush(
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  db: SupabaseClient<any, any, any>,
  message: PushMessage,
): Promise<number> {
  try {
    if (!process.env.VAPID_PUBLIC_KEY || !process.env.VAPID_PRIVATE_KEY) return 0;
    const { data: subs } = await db.from("push_subscriptions").select("endpoint, p256dh, auth").eq("audience", "operator");
    return await sendToSubscriptions(db, (subs ?? []) as PushSubscriptionRow[], message);
  } catch (err) {
    console.warn("[webPush] 운영자 알림 오류:", err);
    return 0;
  }
}

/** 기기 목록으로 보내고, 끝난 기기는 지우고, 전달된 기기 수를 돌려준다 */
async function sendToSubscriptions(
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  db: SupabaseClient<any, any, any>,
  subs: PushSubscriptionRow[],
  message: PushMessage,
): Promise<number> {
  if (!subs.length) return 0;
  const results = await Promise.allSettled(subs.map((s) => sendWebPush(s, message)));
  // 알림을 끄거나 앱을 지운 기기 — 목록에서 지운다
  const gone = subs.filter((_, i) => {
    const r = results[i];
    return r.status === "fulfilled" && (r.value === 404 || r.value === 410);
  }).map((s) => s.endpoint);
  if (gone.length) await db.from("push_subscriptions").delete().in("endpoint", gone);
  results.forEach((r) => {
    if (r.status === "rejected") console.warn("[webPush] 발송 실패:", r.reason);
  });
  return results.filter((r) => r.status === "fulfilled" && r.value >= 200 && r.value < 300).length;
}
