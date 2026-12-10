import Image from "next/image";

// 운영자 대시보드 로딩 화면 — 서버에서 매장·예약·결제 이력을 다 모으는 동안(몇 초) 빈 화면 대신 바로 보여준다
// (홈 화면 앱으로 열 때 검은 화면으로 기다리지 않게. 헤더·탭·카드 자리를 실제 화면과 같은 크기로 잡아 둔다)
export default function OperatorDashboardLoading() {
  return (
    <div className="min-h-screen bg-gray-50" aria-busy="true" aria-label="불러오는 중">
      <header className="bg-white border-b border-gray-200 sticky top-0 z-10">
        <div className="max-w-6xl mx-auto px-4 md:px-6 py-3 md:py-4 flex items-center justify-between">
          <div className="flex items-center gap-2 min-w-0">
            <Image src="/logo-light.png" alt="Flo.Aide" width={80} height={28} className="object-contain shrink-0" priority />
            <span className="text-xs text-gray-400 whitespace-nowrap">운영자 대시보드</span>
          </div>
          <div className="flex items-center gap-1.5">
            <div className="w-8 h-8 rounded-full bg-gray-100" />
            <div className="w-8 h-8 rounded-full bg-gray-100" />
          </div>
        </div>
      </header>

      {/* 탭 */}
      <nav className="bg-white md:bg-transparent border-b border-gray-200 md:border-b-0">
        <div className="max-w-6xl mx-auto md:px-6 md:pt-8">
          <div className="flex overflow-hidden px-2 md:px-0 md:border-b md:border-gray-200">
            {["현황", "매장 관리", "결제 이력", "할인 코드", "정산 관리", "검증 관리", "예약 로그"].map((label, i) => (
              <span
                key={label}
                className={`shrink-0 whitespace-nowrap px-3.5 md:px-4 py-3 md:py-2.5 text-sm font-medium border-b-2 -mb-px ${i === 0 ? "border-gray-900 text-gray-900" : "border-transparent text-gray-300"}`}
              >
                {label}
              </span>
            ))}
          </div>
        </div>
      </nav>

      {/* 현황 카드 자리 */}
      <main className="max-w-6xl mx-auto px-4 md:px-6 py-5 md:py-8 space-y-5 md:space-y-8">
        <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
          {[0, 1, 2, 3].map((i) => (
            <div key={i} className="bg-white rounded-xl border border-gray-100 p-4 space-y-3">
              <div className="w-16 h-3 rounded-full bg-gray-100 animate-pulse" />
              <div className="w-24 h-6 rounded-full bg-gray-100 animate-pulse" />
            </div>
          ))}
        </div>
        <div className="bg-white rounded-xl border border-gray-100 p-4 md:p-5 space-y-4">
          <div className="w-32 h-4 rounded-full bg-gray-100 animate-pulse" />
          {[0, 1, 2, 3, 4].map((i) => (
            <div key={i} className="flex items-center justify-between gap-4">
              <div className="w-40 h-3.5 rounded-full bg-gray-100 animate-pulse" />
              <div className="w-20 h-3.5 rounded-full bg-gray-100 animate-pulse" />
            </div>
          ))}
        </div>
      </main>
    </div>
  );
}
