// 상품 예약 시간 설정 ⓘ 말풍선 — 손님 시간 고르는 화면 모양으로 예시를 보여 준다
// 막힌 시간은 흐리게 줄을 긋고, 고를 수 있는 시간은 손님 화면 시간 칸과 같은 색으로
// h3 안 말풍선(span)에 들어가므로 div·p 대신 block span
// (실제 손님 화면에서는 막힌 시간이 아예 안 보인다 — 여기서는 이해를 돕기 위해 같이 보여 준다)

function Example({ when, setting, times, from, result }: { when: string; setting: string; times: string[]; from: number; result: string }) {
  return (
    <span className="block space-y-1.5">
      <span className="block text-gray-300">
        {when} <span className="text-gray-500">· {setting}</span>
      </span>
      <span className="grid grid-cols-4 gap-1">
        {times.map((t, i) => (
          <span
            key={t}
            className={`py-1 rounded-md text-center text-[11px] font-medium ${
              i < from ? "bg-white/10 text-white/30 line-through" : "bg-[color-mix(in_srgb,var(--color-gold-500)_8%,#fff)] text-gray-700"
            }`}
          >
            {t}
          </span>
        ))}
      </span>
      <span className="block text-white">→ {result}</span>
    </span>
  );
}

export default function LeadTimeExample() {
  return (
    <span className="block w-[216px] font-normal break-keep space-y-3">
      <Example when="오후 1시에 오늘 꽃다발 예약" setting="당일 예약 2시간" times={["14:00", "14:30", "15:00", "15:30"]} from={2} result="오후 3시부터 받아요" />
      <Example when="밤 9시에 내일 꽃다발 예약" setting="10시 오픈 · 오픈 후 1시간" times={["10:00", "10:30", "11:00", "11:30"]} from={2} result="내일 11시부터 받아요" />
    </span>
  );
}
