"use client";

import PreviewCoach, { type CoachStep } from "../PreviewCoach";

// 코치마크가 문의 관리 화면의 목록(필터)·펼친 문의를 바꾸는 이벤트 — detail: { filter, open }
export const IQ_VIEW_EVENT = "preview-iq-view";

const view = (filter: "waiting" | "ai" | "dismissed" | "all" | "qa", open: string | null = null) => () =>
  window.dispatchEvent(new CustomEvent(IQ_VIEW_EVENT, { detail: { filter, open } }));

// 가입을 고민하는 사장님이 궁금한 순서로 — 얼마나 덜어 주나 → 못 답한 건 어떻게 → AI 답은 믿을 만한가 → 갈수록 나아지나
const STEPS: CoachStep[] = [
  {
    selectors: ['[data-coach="iq-month"]'],
    noDot: true,
    radius: 8,
    onEnter: view("waiting"),
    title: "사장님 대신 답한 문의",
    body: "이번 달 AI가 대신 답한 문의와\n그 문의에서 이어진 주문·매출을 보여줘요.\n작업하다 손을 멈추지 않아도 된 횟수예요.",
  },
  {
    selectors: ['[data-coach="iq-card-iq1"]'],
    noDot: true,
    mobileRadius: 0,
    onEnter: view("waiting", "iq1"),
    title: "AI가 모르는 건 사장님께",
    body: "오늘 들어온 꽃처럼 사장님만 아는 질문은\nAI가 지어내지 않고 사장님께 넘겨요.\n손님 연락처와 함께 와서 사장님 휴대폰으로\n알림톡이 가요.",
  },
  {
    selectors: ['[data-coach="iq-answer"]'],
    radius: 8,
    dotShift: [6, -8],
    onEnter: view("waiting", "iq1"),
    title: "손이 빌 때 답하기",
    body: "여유 있을 때 답을 적어 보내면\n손님에게 답변 도착 알림톡이 가요.\n전화로 해결했다면 '답변 안 함'으로 정리해요.",
  },
  {
    selectors: ['[data-coach="iq-card-iq3"]'],
    noDot: true,
    mobileRadius: 0,
    onEnter: view("ai", "iq3"),
    title: "AI가 어떻게 답했는지",
    body: "AI가 답한 문의도 모두 남아요.\n영업시간·배송비 같은 매장 설정이나\n사장님이 저장한 Q&A로만 답하고,\n어디서 가져온 답인지도 함께 보여줘요.",
  },
  {
    selectors: ['[data-coach="iq-fix"]'],
    radius: 8,
    dotShift: [6, -8],
    onEnter: view("ai", "iq3"),
    title: "답이 마음에 안 들면",
    body: "'이 답변 수정하기'로 고치면\n다음 손님부터 고친 답으로 안내해요.",
  },
  {
    selectors: ['[data-coach="iq-list"]'],
    noDot: true,
    mobileRadius: 0,
    onEnter: view("qa"),
    title: "답할수록 줄어드는 문의",
    body: "사장님이 답할 때 Q&A로 저장하면 여기 쌓여요.\n같은 질문은 다음부터 AI가 대신 답해서\n사장님께 오는 문의가 점점 줄어요.",
  },
];

// 사장님 화면 문의 관리 코치마크
export default function InquiriesCoach() {
  return (
    <PreviewCoach
      storageKey="preview_coach_owner_inquiries"
      intro={{
        title: "문의 관리 화면이에요",
        body: "손님이 메뉴 첫 화면 '궁금한 게 있어요'에서\n물어본 내용이 모두 여기 모여요.\nAI가 답할 수 있는 건 바로 답하고,\n사장님만 아는 질문만 사장님께 와요.",
      }}
      steps={STEPS}
      onFinish={view("waiting")}
      outro={{
        title: "직접 답해 보세요",
        body: "'답변 대기' 문의를 눌러 답변을 보내 보세요.\n미리보기라 손님에게 알림이 가거나\n실제로 저장되지는 않아요.",
      }}
    />
  );
}
