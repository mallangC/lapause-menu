// 도넛 차트 아래 범례 — 차트 안(recharts Legend)에 두면 항목이 많을 때 범례가 차트 높이를 먹어 도넛이 위로 밀려 잘린다
// 그래서 차트 밖에 HTML로 따로 둔다 (항목이 많으면 줄이 늘어날 뿐 도넛 크기는 그대로)
export default function ChartLegend({ items, className = "" }: { items: { name: string; color: string }[]; className?: string }) {
  return (
    <ul className={`mt-2 flex flex-wrap justify-center gap-x-3 gap-y-1 text-xs text-gray-600 ${className}`}>
      {items.map((it) => (
        <li key={it.name} className="inline-flex items-center gap-1.5">
          <span className="w-[7px] h-[7px] rounded-full shrink-0" style={{ backgroundColor: it.color }} />
          {it.name}
        </li>
      ))}
    </ul>
  );
}
