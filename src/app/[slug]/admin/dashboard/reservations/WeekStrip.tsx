"use client";

import { STATUS_LEGEND, WEEKDAYS } from "./constants";

// 예약 관리 맨 위 '오늘부터 7일' 날짜 줄 — 오늘 ~ 6일 뒤, 달이 넘어가도 이어서
// · 한 박스 안에 7칸 (칸 사이 얇은 선), 날짜는 위에 '4(금)' 한 줄
// · 화면이 아니라 이 박스 너비에 맞춘다 (@container) — 줄어들수록 글자·여백도 작아진다
//   - 좁을 때(휴대폰, 576px 미만) — 오늘부터 5일, 칸에는 건수만 (미확인이 있으면 빨간 글자)
//   - 576px 이상 — 7일, 건수만
//   - 768px 이상 — 그날 예약을 '● 10:00 이름'으로 3줄까지 (점은 상태 색 = 범례), 넘치면 '+N건'
// · 날짜를 누르면 아래 목록이 그날만 (다시 누르면 해제) — 고른 날은 금색 테두리·위 띠, 누르는 순간 살짝 눌린다
// · 목록은 그대로 달 기준
// 실제 화면(ReservationsTab)과 미리보기(PreviewReservationsTab)가 함께 쓴다 — 7일 예약은 각자 넘긴다 (취소는 여기서 뺀다)

export const WEEK_STRIP_DAYS = 7;
/** 좁은 화면(휴대폰)에서 보여 줄 날 수 */
const MOBILE_DAYS = 5;
/** PC 칸에 보여 줄 예약 줄 수 */
const PC_MAX_LINES = 3;

export type WeekRow = {
  id: string;
  desired_date: string;
  desired_time: string | null;
  orderer_name: string;
  status: string;
};

// 예약 줄 앞 점 — 범례 색 그대로, 준비중(흰 점)은 작은 점에서도 보이게 테두리를 진하게
const DOT_COLOR: Record<string, string> = {
  ...Object.fromEntries(STATUS_LEGEND.map((l) => [l.label, l.color])),
  준비중: "bg-white border border-gray-400",
};

/** 'YYYY-MM-DD' + n일 */
export function addDays(d: string, n: number) {
  const [y, m, day] = d.split("-").map(Number);
  const x = new Date(y, m - 1, day + n);
  return `${x.getFullYear()}-${String(x.getMonth() + 1).padStart(2, "0")}-${String(x.getDate()).padStart(2, "0")}`;
}

export default function WeekStrip({
  today,
  rows,
  selected,
  onSelect,
}: {
  /** 오늘 'YYYY-MM-DD' */
  today: string;
  /** 7일 안 예약 (다른 날·취소가 섞여 있어도 된다 — 여기서 고른다) */
  rows: WeekRow[];
  selected: string | null;
  onSelect: (date: string | null) => void;
}) {
  const days = Array.from({ length: WEEK_STRIP_DAYS }, (_, i) => addDays(today, i));
  const byDate = new Map<string, WeekRow[]>();
  for (const r of rows) {
    if (r.status === "취소") continue;
    if (!byDate.has(r.desired_date)) byDate.set(r.desired_date, []);
    byDate.get(r.desired_date)!.push(r);
  }
  for (const list of byDate.values()) list.sort((a, b) => (a.desired_time ?? "").localeCompare(b.desired_time ?? ""));

  return (
    // 박스 너비(@container)에 맞춰 — 좁으면 5일·건수만, 넓어지면 7일, 더 넓으면 예약 줄까지. 글자·여백도 너비에 따라 줄어든다(cqw)
    <div className="@container">
      <div className="grid grid-cols-5 @xl:grid-cols-7 rounded-xl border border-gray-200 overflow-hidden divide-x divide-gray-100">
        {days.map((d, i) => {
          const [, m, day] = d.split("-").map(Number);
          const dow = new Date(`${d}T00:00:00`).getDay();
          const list = byDate.get(d) ?? [];
          const total = list.length;
          const unconfirmed = list.filter((r) => r.status === "미확인").length;
          const isToday = d === today;
          const isSelected = d === selected;
          return (
            <button
              key={d}
              type="button"
              onClick={() => onSelect(isSelected ? null : d)}
              className={`relative ${i >= MOBILE_DAYS ? "hidden @xl:flex" : "flex"} flex-col items-center @3xl:items-stretch min-w-0 py-[clamp(6px,1.6cqw,10px)] px-[clamp(2px,1cqw,10px)] text-left transition-[background-color,transform] duration-150 active:scale-[0.96] active:bg-gold-500/15 ${
                isSelected ? "bg-gold-500/10" : isToday ? "bg-gold-500/[0.04] hover:bg-gold-500/[0.07]" : "hover:bg-gray-50"
              }`}
              aria-pressed={isSelected}
              aria-label={`${m}월 ${day}일 예약 ${total}건${unconfirmed ? ` (미확인 ${unconfirmed}건)` : ""}`}
            >
              {/* 고른 날 — 안쪽 금색 테두리 + 위 굵은 띠로 '눌렸다'가 보이게
                  맨 앞·맨 뒤 칸은 박스 모서리(rounded-xl 12px - 테두리 1px = 11px)와 같은 곡선으로 깎아 테두리가 잘려 보이지 않게
                  (맨 뒤 칸은 좁을 때 5번째, 넓을 때 7번째) */}
              {isSelected && (
                <span
                  className={`pointer-events-none absolute inset-0 overflow-hidden ring-2 ring-inset ring-gold-500 ${i === 0 ? "rounded-l-[11px]" : ""} ${
                    i === MOBILE_DAYS - 1 ? "rounded-r-[11px] @xl:rounded-r-none" : i === WEEK_STRIP_DAYS - 1 ? "rounded-r-[11px]" : ""
                  }`}
                  aria-hidden
                >
                  <span className="absolute inset-x-0 top-0 h-[3px] bg-gold-500" />
                </span>
              )}

              {/* 날짜는 위에 한 줄로 — '4(금)', 오늘은 금색, 달이 바뀌는 1일은 '12/1(화)' (넓을 때는 '오늘'·건수를 같은 줄에) */}
              <span className="flex items-baseline justify-center @3xl:justify-start gap-1 min-w-0">
                <span
                  className={`text-[clamp(10px,2.6cqw,12px)] tabular-nums whitespace-nowrap ${
                    isSelected || isToday ? "text-gold-600 font-semibold" : dow === 0 ? "text-red-400" : dow === 6 ? "text-blue-400" : "text-gray-500"
                  }`}
                >
                  {day === 1 ? `${m}/1` : day}({WEEKDAYS[dow]})
                </span>
                {isToday && <span className="hidden @3xl:inline text-[10px] text-gold-600">오늘</span>}
                {total > 0 && (
                  <span className={`hidden @3xl:inline ml-auto text-[11px] font-semibold tabular-nums ${unconfirmed ? "text-red-500" : "text-gray-400"}`}>
                    {total}건
                  </span>
                )}
              </span>

              {/* ── 좁을 때: '오늘' 줄 · 건수만 (미확인이 있으면 빨간 글자) ── */}
              <span className="@3xl:hidden h-3 text-[10px] text-gold-600 leading-3 mt-0.5">{isToday ? "오늘" : ""}</span>
              <span className="@3xl:hidden flex items-center justify-center pt-[clamp(2px,1cqw,6px)] pb-0.5 min-h-[clamp(26px,7cqw,36px)]">
                {total > 0 ? (
                  <span className={`text-[clamp(14px,4.2cqw,19px)] font-semibold leading-none tabular-nums whitespace-nowrap ${unconfirmed ? "text-red-500" : "text-gray-800"}`}>
                    {total}<span className="text-[clamp(10px,2.8cqw,12px)] font-normal ml-px">건</span>
                  </span>
                ) : (
                  <span className="text-xs text-gray-300">-</span>
                )}
              </span>

              {/* ── 넓을 때: 그날 예약 '● 10:00 이름' 3줄까지, 넘치면 2줄 + '+N건' ── */}
              <span className="hidden @3xl:flex flex-col gap-1 mt-2 min-h-[64px]">
                {total === 0 ? (
                  <span className="text-xs text-gray-300">예약 없음</span>
                ) : (
                  <>
                    {list.slice(0, total > PC_MAX_LINES ? PC_MAX_LINES - 1 : PC_MAX_LINES).map((r) => (
                      <span key={r.id} className="flex items-center gap-1.5 min-w-0 text-xs">
                        <span className={`w-2 h-2 rounded-full shrink-0 ${DOT_COLOR[r.status] ?? "bg-gray-300"}`} aria-hidden />
                        <span className="text-gray-400 tabular-nums shrink-0">{r.desired_time?.slice(0, 5) ?? "--:--"}</span>
                        <span className="text-gray-700 truncate">{r.orderer_name}</span>
                      </span>
                    ))}
                    {total > PC_MAX_LINES && <span className="text-[11px] text-gray-400 pl-3.5">+{total - (PC_MAX_LINES - 1)}건 더</span>}
                  </>
                )}
              </span>
            </button>
          );
        })}
      </div>
    </div>
  );
}
