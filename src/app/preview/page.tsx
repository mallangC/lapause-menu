import { redirect } from "next/navigation";
import { PREVIEW_EXIT } from "./exit";

// 미리보기 첫 화면은 없앴다 — 손님 화면 / 사장님 화면 고르기는 랜딩 맨 아래 카드로 옮김
export default function PreviewPage() {
  redirect(PREVIEW_EXIT);
}
