"use client";

import { PREVIEW_EXIT } from "../../exit";
import { useEffect, useState } from "react";
import InfoTip from "@/components/InfoTip";
import { isMobileDevice, PushPhoneGuide } from "@/components/admin/PushNotifySetting";

const SOCIAL_PROVIDERS = [
  { id: "google", label: "Google" },
  { id: "kakao", label: "카카오" },
] as const;

interface Props {
  /** 미리보기 — 실제로 연결·변경하지 않고 안내 */
  onNotice: (message: string) => void;
}

// 미리보기 계정 (목업)
const email = "brandname@example.com";
const isOAuth = false;
const profileName = "홍길동";
const profilePhone = "010-1234-5678";
type UserIdentity = { identity_id: string; provider: string };

// 미리보기 내 정보 — 실제 MyInfoTab 복사본. 소셜 연결·비밀번호·2단계 인증을 화면 안에서만 보여준다 (계정 변경 없음)
export default function PreviewMyInfoTab({ onNotice }: Props) {
  const [showPwForm, setShowPwForm] = useState(false);
  const [pwNew, setPwNew] = useState("");
  const [pwConfirm, setPwConfirm] = useState("");
  const pwLoading = false;
  const pwSuccess = false;
  const [pwError, setPwError] = useState<string | null>(null);
  const [twoFactorEnabled, setTwoFactorEnabled] = useState(true);
  // 알림톡 받기 (실제와 같게 — 화면 안에서만)
  const [notify, setNotify] = useState({ newOrder: true, unconfirmed: true });
  const [pushOn, setPushOn] = useState(false);
  // 휴대폰에서 보면 스위치, PC면 방법 안내 (실제 화면과 같게 — 첫 렌더는 PC 모양)
  const [isPhone, setIsPhone] = useState(false);
  useEffect(() => { setIsPhone(isMobileDevice()); }, []);
  const twoFactorLoading = false;
  const twoFactorError: string | null = null;
  // 미리보기 — Google은 연결된 상태
  // 미리보기 — Google 계정이 연결된 상태로 고정 (연결·해제는 안내만)
  const identities: UserIdentity[] = [{ identity_id: "g", provider: "google" }];
  const linkingProvider: string | null = null;
  const [linkError, setLinkError] = useState<string | null>(null);

  const handleLinkIdentity = async (provider: "google" | "kakao") => {
    setLinkError(null);
    onNotice(`실제 화면에서는 ${provider === "google" ? "Google" : "카카오"} 로그인 창이 열려요.\n미리보기라 연결되지는 않아요.`);
  };

  // 미리보기 — 해제하지 않고 연결하기와 같은 방식으로 안내만 띄운다
  const handleUnlinkIdentity = async (identity: UserIdentity) => {
    setLinkError(null);
    onNotice(`실제 화면에서는 ${identity.provider === "google" ? "Google" : "카카오"} 계정 연결이 해제돼요.\n미리보기라 해제되지는 않아요.`);
  };

  const handleToggleTwoFactor = async () => {
    setTwoFactorEnabled((v) => !v);
  };

  const pwConditions = [
    { label: "8자 이상", ok: pwNew.length >= 8 },
    { label: "대문자 포함", ok: /[A-Z]/.test(pwNew) },
    { label: "숫자 포함", ok: /[0-9]/.test(pwNew) },
    { label: "특수문자 포함", ok: /[!@#$%^&*()_+\-=\[\]{};':"\\|,.<>\/?]/.test(pwNew) },
  ];

  const handlePwSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setPwError(null);
    if (pwNew !== pwConfirm) { setPwError("비밀번호가 일치하지 않습니다."); return; }
    if (pwNew.length < 8) { setPwError("비밀번호는 8자 이상이어야 합니다."); return; }
    if (!/[A-Z]/.test(pwNew)) { setPwError("대문자를 포함해야 합니다."); return; }
    if (!/[0-9]/.test(pwNew)) { setPwError("숫자를 포함해야 합니다."); return; }
    if (!/[!@#$%^&*()_+\-=\[\]{};':"\\|,.<>\/?]/.test(pwNew)) { setPwError("특수문자를 포함해야 합니다."); return; }

    // 미리보기 — 실제로 바꾸지 않고 안내만 (실제 화면은 바꾼 뒤 다시 로그인)
    setPwNew("");
    setPwConfirm("");
    setShowPwForm(false);
    onNotice("실제 화면에서는 비밀번호가 바뀌고 다시 로그인해요.\n미리보기라 바뀌지는 않아요.");
  };

  return (
    // 섹션마다 흰 카드로 나눠 회색 바탕이 굵은 구분선처럼 보이게 한다 (영업·판매 설정과 같은 방식)
    <div className="space-y-3">
      <h2 className="text-xl font-medium text-gray-900">내 정보</h2>
      <div className="bg-white -mx-4 md:mx-0 py-5 px-4 md:rounded-2xl md:p-6">
        <div className="max-w-md">
          <div className="space-y-5">
            {/* 이메일 */}
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">이메일</label>
              <div className="px-3 py-2.5 border border-gray-200 rounded-lg bg-gray-50 text-sm text-gray-500">
                {email}
              </div>
            </div>

            {/* 이름 */}
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">이름</label>
              <div className="px-3 py-2.5 border border-gray-200 rounded-lg bg-gray-50 text-sm text-gray-500">
                {profileName || <span className="text-gray-300">미입력</span>}
              </div>
            </div>

            {/* 전화번호 */}
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">전화번호</label>
              <div className="px-3 py-2.5 border border-gray-200 rounded-lg bg-gray-50 text-sm text-gray-500">
                {profilePhone || <span className="text-gray-300">미입력</span>}
              </div>
            </div>
          </div>

        </div>
      </div>

      <div className="bg-white -mx-4 md:mx-0 py-5 px-4 md:rounded-2xl md:p-6">
        <div className="max-w-md">
          {/* 소셜 계정 연결 */}
          <div data-coach="mi-social">
            <h3 className="text-sm font-medium text-gray-900 mb-1">소셜 계정 연결</h3>
            <div className="mb-3" />
            {linkError && (
              <p className="text-xs text-red-500 mb-3">{linkError}</p>
            )}
            <div className="space-y-2">
              {SOCIAL_PROVIDERS.map(({ id, label }) => {
                const identity = identities.find((i) => i.provider === id);
                const busy = linkingProvider === id;
                return (
                  <div key={id} className="flex items-center justify-between px-3 py-2.5 border border-gray-200 rounded-lg">
                    <span className="text-sm text-gray-700">{label}</span>
                    {identity ? (
                      <button
                        type="button"
                        onClick={() => handleUnlinkIdentity(identity)}
                        disabled={busy}
                        className="text-xs text-gray-400 hover:text-red-500 disabled:opacity-50 transition-colors underline underline-offset-2"
                      >
                        {busy ? "처리 중..." : "연결됨 · 해제"}
                      </button>
                    ) : (
                      <button
                        type="button"
                        onClick={() => handleLinkIdentity(id)}
                        disabled={busy}
                        className="text-xs text-gold-600 hover:text-gold-700 disabled:opacity-50 transition-colors underline underline-offset-2"
                      >
                        {busy ? "연결 중..." : "연결하기"}
                      </button>
                    )}
                  </div>
                );
              })}
            </div>
          </div>

          {/* 비밀번호 변경 — 소셜 연결·2단계 인증과 한 카드 (실제와 같게) */}
          {!isOAuth && (
          <div data-coach="mi-password" className="pt-4 mt-4 border-t border-gray-100">
            <div className={`flex items-center justify-between ${showPwForm ? "mb-4" : ""}`}>
              <h3 className="text-sm font-medium text-gray-900">비밀번호 변경</h3>
              {!showPwForm && (
                <button
                  type="button"
                  onClick={() => setShowPwForm(true)}
                  className="text-sm text-gray-500 hover:text-gray-700 underline transition-colors"
                >
                  변경하기
                </button>
              )}
            </div>

            {showPwForm && (
              <form onSubmit={handlePwSubmit} className="space-y-3">
                {pwError && (
                  <div className="p-3 bg-red-50 border border-red-200 rounded-lg text-red-600 text-sm">{pwError}</div>
                )}
                {pwSuccess && (
                  <div className="p-3 bg-green-50 border border-green-200 rounded-lg text-green-700 text-sm">변경되었습니다. 다시 로그인해주세요.</div>
                )}
                <div>
                  <input
                    type="password"
                    required
                    value={pwNew}
                    onChange={(e) => setPwNew(e.target.value)}
                    placeholder="새 비밀번호"
                    className="w-full border border-gray-300 rounded-lg px-3 py-2.5 text-sm bg-white focus:outline-none focus:border-gray-500"
                  />
                  {pwNew && (
                    <ul className="mt-1.5 space-y-0.5">
                      {pwConditions.map(({ label, ok }) => (
                        <li key={label} className={`text-xs flex items-center gap-1 ${ok ? "text-green-600" : "text-gray-400"}`}>
                          <span>{ok ? "✓" : "·"}</span>{label}
                        </li>
                      ))}
                    </ul>
                  )}
                </div>
                <div>
                  <input
                    type="password"
                    required
                    value={pwConfirm}
                    onChange={(e) => setPwConfirm(e.target.value)}
                    placeholder="새 비밀번호 확인"
                    className={`w-full border rounded-lg px-3 py-2.5 text-sm bg-white focus:outline-none transition-colors ${pwConfirm && pwNew !== pwConfirm ? "border-red-300 focus:border-red-400" : "border-gray-300 focus:border-gray-500"}`}
                  />
                  {pwConfirm && pwNew !== pwConfirm && (
                    <p className="mt-1 text-xs text-red-500">비밀번호가 일치하지 않습니다.</p>
                  )}
                </div>
                <div className="flex gap-2">
                  <button
                    type="submit"
                    disabled={pwLoading}
                    className="bg-gold-500 text-white px-6 py-2.5 rounded-lg text-sm font-medium hover:bg-gold-600 disabled:opacity-50 transition-colors"
                  >
                    {pwLoading ? "변경 중..." : "비밀번호 변경"}
                  </button>
                  <button
                    type="button"
                    onClick={() => { setShowPwForm(false); setPwNew(""); setPwConfirm(""); setPwError(null); }}
                    className="px-6 py-2.5 rounded-lg text-sm font-medium text-gray-500 hover:text-gray-700 transition-colors"
                  >
                    취소
                  </button>
                </div>
              </form>
            )}
          </div>
          )}

          {/* 로그인 2단계 인증 */}
          <div data-coach="mi-2fa" className="pt-4 mt-4 border-t border-gray-100">
            <div className="flex items-center justify-between">
              <div>
                <h3 className="text-sm font-medium text-gray-900">로그인 2단계 인증</h3>
                <p className="text-xs text-gray-400 mt-0.5">
                  새 기기에서 로그인할 때 {email}로 받은 인증번호를 한 번 더 입력해요.
                </p>
              </div>
              <button
                type="button"
                onClick={handleToggleTwoFactor}
                disabled={twoFactorLoading}
                className={`shrink-0 w-12 h-6 rounded-full transition-colors relative disabled:opacity-50 ${
                  twoFactorEnabled ? "bg-gold-500" : "bg-gray-200"
                }`}
              >
                <span
                  className={`absolute top-0.5 w-5 h-5 bg-white rounded-full shadow transition-all ${
                    twoFactorEnabled ? "left-6" : "left-0.5"
                  }`}
                />
              </button>
            </div>
            {twoFactorError && <p className="text-xs text-red-500 mt-2">{twoFactorError}</p>}
            {twoFactorEnabled && (
              <p className="text-xs text-gold-600 mt-2">사용 중 — 인증을 완료한 기기는 선택에 따라 최대 30일간 다시 묻지 않습니다.</p>
            )}
          </div>
        </div>
      </div>

      {/* 휴대폰 알림 받기 — 실제 내 정보와 같게 (알림톡과 칸을 나눈다) */}
      <div className="bg-white -mx-4 md:mx-0 py-5 px-4 md:rounded-2xl md:p-6">
        <div className="max-w-md">
          <h3 className="text-sm font-medium text-gray-900">휴대폰 알림 받기</h3>
          {/* 휴대폰 알림 — 실제와 같게: 휴대폰이면 스위치(화면 안에서만), PC면 휴대폰에서 켜는 방법 */}
          {isPhone ? (
            <div className="flex items-center justify-between gap-3 py-3">
              <div className="min-w-0">
                <p className="text-sm text-gray-800">이 휴대폰으로 알림 받기 <span className="text-xs text-gold-600">무료</span></p>
                <p className="text-xs text-gray-400 mt-0.5 break-keep">새 예약 접수, 링크결제 완료, 손님 문의가 있으면 이 휴대폰으로 바로 알려 드려요.</p>
              </div>
              <button
                type="button"
                role="switch"
                aria-checked={pushOn}
                aria-label="이 휴대폰으로 알림 받기"
                onClick={() => setPushOn((v) => !v)}
                className={`shrink-0 w-12 h-6 rounded-full transition-colors relative ${pushOn ? "bg-gold-500" : "bg-gray-200"}`}
              >
                <span className={`absolute top-0.5 w-5 h-5 bg-white rounded-full shadow transition-all ${pushOn ? "left-6" : "left-0.5"}`} />
              </button>
            </div>
          ) : (
            <PushPhoneGuide />
          )}
        </div>
      </div>

      {/* 알림톡 받기 — 실제 내 정보와 같게 (미리보기라 저장은 안 됨) */}
      <div className="bg-white -mx-4 md:mx-0 py-5 px-4 md:rounded-2xl md:p-6">
        <div className="max-w-md">
          <h3 className="text-sm font-medium text-gray-900 flex items-center gap-1.5">
            알림톡 받기
            {/* 설명은 대시보드 '예약 현황'과 같은 (i) 말풍선 */}
            <InfoTip label="알림 받기 설명">가입할 때 적은 내 휴대폰 번호로 카카오 알림톡을 보내요. 손님 알림톡은 설정과 관계없이 발송돼요.</InfoTip>
          </h3>
          <div className="mt-3 divide-y divide-gray-100">
            {([
              { key: "newOrder", title: "예약 접수 알림톡", desc: "" },
              { key: "unconfirmed", title: "놓친 미확인 예약 알림톡", desc: "수령 전날 밤 10시까지 확정하지 않은 예약이 있으면 보내요." },
            ] as const).map((o) => (
              <div key={o.key} className="flex items-center justify-between gap-3 py-3">
                <div className="min-w-0">
                  <p className="text-sm text-gray-800">{o.title}</p>
                  {o.desc && <p className="text-xs text-gray-400 mt-0.5 break-keep">{o.desc}</p>}
                </div>
                <button
                  type="button"
                  role="switch"
                  aria-checked={notify[o.key]}
                  aria-label={o.title}
                  onClick={() => setNotify((p) => ({ ...p, [o.key]: !p[o.key] }))}
                  className={`shrink-0 w-12 h-6 rounded-full transition-colors relative ${notify[o.key] ? "bg-gold-500" : "bg-gray-200"}`}
                >
                  <span className={`absolute top-0.5 w-5 h-5 bg-white rounded-full shadow transition-all ${notify[o.key] ? "left-6" : "left-0.5"}`} />
                </button>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* 로그아웃 — 실제 화면처럼 내 정보 맨 아래 (미리보기는 랜딩 홈화면으로) */}
      <div className="bg-white -mx-4 md:mx-0 py-5 px-4 md:rounded-2xl md:p-6">
        <div className="max-w-md">
          <a
            href={PREVIEW_EXIT}
            className="inline-block shrink-0 px-4 py-2 rounded-lg border border-gray-200 text-sm text-gray-700 hover:bg-gray-50 transition-colors"
          >
            로그아웃
          </a>
        </div>
      </div>
    </div>
  );
}
