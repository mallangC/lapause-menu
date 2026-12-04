import { FREE_TRIAL_DAYS } from "@/lib/freeTrial";

const cardCls = "bg-white border border-gray-200 rounded-2xl shadow-sm";

/** 매장 정보 입력 화면 틀 — 실제 /setup 과 미리보기 /setup/preview 가 같이 쓴다
 *  처음 가입한 사장님(임시 매장): 인사·걸리는 시간·무료 체험 안내를 입력칸과 다른 박스로 위에 따로
 *  이미 매장이 있고 사장님 정보만 비어 있으면: 입력 박스 안에 짧은 제목만 */
export default function SetupShell({ isNew, children }: { isNew: boolean; children: React.ReactNode }) {
  return (
    <div className="w-full max-w-md flex flex-col gap-3">
      {isNew && (
        <div className={`${cardCls} px-8 py-7 text-center`}>
          <h1 className="text-xl font-light tracking-wide text-black mb-2">반가워요, 사장님!</h1>
          <p className="text-sm text-gray-500 leading-relaxed">매장 정보 몇 가지만 알려주시면<br />바로 시작할 수 있어요</p>
          <div className="mt-4 inline-flex flex-col gap-1 text-xs text-gray-500 bg-gray-50 rounded-xl px-4 py-2.5">
            <span>1분이면 끝나요</span>
            <span>저장하면 <b className="font-medium text-gold-600">카드 없이 {FREE_TRIAL_DAYS}일 무료 체험</b>이 시작돼요</span>
          </div>
        </div>
      )}
      <div className={`${cardCls} p-8`}>
        {!isNew && (
          <div className="text-center mb-8">
            <h1 className="text-xl font-light tracking-widest text-black mb-1">
              매장 정보 설정
            </h1>
            <p className="text-sm text-gray-500">비어 있는 정보를 입력해 주세요</p>
          </div>
        )}
        {children}
      </div>
    </div>
  );
}
