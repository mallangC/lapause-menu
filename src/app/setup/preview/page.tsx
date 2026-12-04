import { notFound } from "next/navigation";
import Link from "next/link";
import SetupShell from "../SetupShell";
import SetupForm from "../SetupForm";

// 가입 없이 매장 정보 입력 화면 보기 (개발 서버 전용) — /setup 과 같은 머리글·입력칸을 쓰고, 저장은 하지 않는다
// ?mode=existing → 매장은 있는데 사장님 정보만 비어 있는 경우의 화면
export default async function SetupPreviewPage({ searchParams }: { searchParams: Promise<{ mode?: string }> }) {
  if (process.env.NODE_ENV === "production") notFound();
  const { mode } = await searchParams;
  const isNew = mode !== "existing";

  return (
    <div className="min-h-screen bg-gray-100 flex flex-col items-center justify-center px-4 py-10 gap-4">
      <div className="flex gap-2 text-xs">
        <Link href="/setup/preview" className={`px-3 py-1.5 rounded-full border ${isNew ? "bg-gray-800 text-white border-gray-800" : "bg-white text-gray-500 border-gray-300"}`}>
          처음 가입
        </Link>
        <Link href="/setup/preview?mode=existing" className={`px-3 py-1.5 rounded-full border ${!isNew ? "bg-gray-800 text-white border-gray-800" : "bg-white text-gray-500 border-gray-300"}`}>
          기존 매장 · 사장님 정보만 비어 있음
        </Link>
      </div>
      <SetupShell isNew={isNew}>
        <SetupForm
          key={mode ?? "new"}
          previewMode
          initialCompanyName={isNew ? "" : "라포즈 플뢰르"}
          initialSlug={isNew ? "" : "lapause"}
        />
      </SetupShell>
    </div>
  );
}
