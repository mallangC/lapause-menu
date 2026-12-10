"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";
import Link from "next/link";

// 사장님 대시보드 PC 왼쪽 메뉴 — 실제 화면(DashboardClient)과 미리보기(PreviewDashboardClient)가 함께 쓴다
// · 기본은 지금처럼 글자 메뉴 (w-48). 맨 아래 '메뉴 접기'를 누르면 아이콘만 있는 좁은 줄(w-14)로 — 원할 때만 접는다 (자동으로 접히지 않음)
// · 접은 상태는 이 브라우저에 기억 (localStorage, 못 읽으면 펼친 상태)
// · 접혔을 때 — 아이콘에 마우스를 올리면 이름 말풍선, '설정'은 아이콘으로 나누기 어려워 누르면 옆에 글자 목록 창

export type SideNavTab<K extends string> = { key: K; label: string; hidden?: boolean };
export type SideNavLink = { label: string; icon: ReactNode; href?: string; onClick?: () => void };

const STORAGE_KEY = "ownerSideNavCollapsed";

// ── 아이콘 (heroicons outline) ──
const Icon = ({ d }: { d: string }) => (
  <svg className="w-5 h-5 shrink-0" fill="none" viewBox="0 0 24 24" strokeWidth={1.6} stroke="currentColor" aria-hidden>
    <path strokeLinecap="round" strokeLinejoin="round" d={d} />
  </svg>
);
export const NAV_ICONS = {
  dashboard: <Icon d="M3.75 6A2.25 2.25 0 0 1 6 3.75h2.25A2.25 2.25 0 0 1 10.5 6v2.25a2.25 2.25 0 0 1-2.25 2.25H6a2.25 2.25 0 0 1-2.25-2.25V6ZM3.75 15.75A2.25 2.25 0 0 1 6 13.5h2.25a2.25 2.25 0 0 1 2.25 2.25V18a2.25 2.25 0 0 1-2.25 2.25H6A2.25 2.25 0 0 1 3.75 18v-2.25ZM13.5 6a2.25 2.25 0 0 1 2.25-2.25H18A2.25 2.25 0 0 1 20.25 6v2.25A2.25 2.25 0 0 1 18 10.5h-2.25a2.25 2.25 0 0 1-2.25-2.25V6ZM13.5 15.75a2.25 2.25 0 0 1 2.25-2.25H18a2.25 2.25 0 0 1 2.25 2.25V18A2.25 2.25 0 0 1 18 20.25h-2.25A2.25 2.25 0 0 1 13.5 18v-2.25Z" />,
  reservations: <Icon d="M6.75 3v2.25M17.25 3v2.25M3 18.75V7.5a2.25 2.25 0 0 1 2.25-2.25h13.5A2.25 2.25 0 0 1 21 7.5v11.25m-18 0A2.25 2.25 0 0 0 5.25 21h13.5A2.25 2.25 0 0 0 21 18.75m-18 0v-7.5A2.25 2.25 0 0 1 5.25 9h13.5A2.25 2.25 0 0 1 21 11.25v7.5" />,
  inquiries: <Icon d="M8.625 12a.375.375 0 1 1-.75 0 .375.375 0 0 1 .75 0Zm0 0H8.25m4.125 0a.375.375 0 1 1-.75 0 .375.375 0 0 1 .75 0Zm0 0H12m4.125 0a.375.375 0 1 1-.75 0 .375.375 0 0 1 .75 0Zm0 0h-.375M21 12c0 4.556-4.03 8.25-9 8.25a9.764 9.764 0 0 1-2.555-.337A5.972 5.972 0 0 1 5.41 20.97a5.969 5.969 0 0 1-.474-.065 4.48 4.48 0 0 0 .978-2.025c.09-.457-.133-.901-.467-1.226C3.93 16.178 3 14.189 3 12c0-4.556 4.03-8.25 9-8.25s9 3.694 9 8.25Z" />,
  products: <Icon d="M15.75 10.5V6a3.75 3.75 0 1 0-7.5 0v4.5m11.356-1.993 1.263 12c.07.665-.45 1.243-1.119 1.243H4.25a1.125 1.125 0 0 1-1.12-1.243l1.264-12A1.125 1.125 0 0 1 5.513 7.5h12.974c.576 0 1.059.435 1.119 1.007ZM8.625 10.5a.375.375 0 1 1-.75 0 .375.375 0 0 1 .75 0Zm7.5 0a.375.375 0 1 1-.75 0 .375.375 0 0 1 .75 0Z" />,
  stats: <Icon d="M3 13.125C3 12.504 3.504 12 4.125 12h2.25c.621 0 1.125.504 1.125 1.125v6.75C7.5 20.496 6.996 21 6.375 21h-2.25A1.125 1.125 0 0 1 3 19.875v-6.75ZM9.75 8.625c0-.621.504-1.125 1.125-1.125h2.25c.621 0 1.125.504 1.125 1.125v11.25c0 .621-.504 1.125-1.125 1.125h-2.25a1.125 1.125 0 0 1-1.125-1.125V8.625ZM16.5 4.125c0-.621.504-1.125 1.125-1.125h2.25C20.496 3 21 3.504 21 4.125v15.75c0 .621-.504 1.125-1.125 1.125h-2.25a1.125 1.125 0 0 1-1.125-1.125V4.125Z" />,
  settlement: <Icon d="M2.25 18.75a60.07 60.07 0 0 1 15.797 2.101c.727.198 1.453-.342 1.453-1.096V18.75M3.75 4.5v.75A.75.75 0 0 1 3 6h-.75m0 0v-.375c0-.621.504-1.125 1.125-1.125H20.25M2.25 6v9m18-10.5v.75c0 .414.336.75.75.75h.75m-1.5-1.5h.375c.621 0 1.125.504 1.125 1.125v9.75c0 .621-.504 1.125-1.125 1.125h-.375m1.5-1.5H21a.75.75 0 0 0-.75.75v.75m0 0H3.75m0 0h-.375a1.125 1.125 0 0 1-1.125-1.125V15m1.5 1.5v-.75A.75.75 0 0 0 3 15h-.75M15 10.5a3 3 0 1 1-6 0 3 3 0 0 1 6 0Zm3 0h.008v.008H18V10.5Zm-12 0h.008v.008H6V10.5Z" />,
  expenses: <Icon d="M9 14.25l6-6m4.5-3.493V21.75l-3.75-1.5-3.75 1.5-3.75-1.5-3.75 1.5V4.757c0-1.108.806-2.057 1.907-2.185a48.507 48.507 0 0 1 11.186 0c1.1.128 1.907 1.077 1.907 2.185ZM9.75 9h.008v.008H9.75V9Zm.375 0a.375.375 0 1 1-.75 0 .375.375 0 0 1 .75 0Zm4.125 4.5h.008v.008h-.008V13.5Zm.375 0a.375.375 0 1 1-.75 0 .375.375 0 0 1 .75 0Z" />,
  plan: <Icon d="M2.25 8.25h19.5M2.25 9h19.5m-16.5 5.25h6m-6 2.25h3m-3.75 3h15a2.25 2.25 0 0 0 2.25-2.25V6.75A2.25 2.25 0 0 0 19.5 4.5h-15a2.25 2.25 0 0 0-2.25 2.25v10.5A2.25 2.25 0 0 0 4.5 19.5Z" />,
  settings: <Icon d="M9.594 3.94c.09-.542.56-.94 1.11-.94h2.593c.55 0 1.02.398 1.11.94l.213 1.281c.063.374.313.686.645.87.074.04.147.083.22.127.325.196.72.257 1.075.124l1.217-.456a1.125 1.125 0 0 1 1.37.49l1.296 2.247a1.125 1.125 0 0 1-.26 1.431l-1.003.827c-.293.241-.438.613-.43.992a7.723 7.723 0 0 1 0 .255c-.008.378.137.75.43.991l1.004.827c.424.35.534.955.26 1.43l-1.298 2.247a1.125 1.125 0 0 1-1.369.491l-1.217-.456c-.355-.133-.75-.072-1.076.124a6.47 6.47 0 0 1-.22.128c-.331.183-.581.495-.644.869l-.213 1.281c-.09.543-.56.94-1.11.94h-2.594c-.55 0-1.019-.398-1.11-.94l-.213-1.281c-.062-.374-.312-.686-.644-.87a6.52 6.52 0 0 1-.22-.127c-.325-.196-.72-.257-1.076-.124l-1.217.456a1.125 1.125 0 0 1-1.369-.49l-1.297-2.247a1.125 1.125 0 0 1 .26-1.431l1.004-.827c.292-.24.437-.613.43-.991a6.932 6.932 0 0 1 0-.255c.007-.38-.138-.751-.43-.992l-1.004-.827a1.125 1.125 0 0 1-.26-1.43l1.297-2.247a1.125 1.125 0 0 1 1.37-.491l1.216.456c.356.133.751.072 1.076-.124.072-.044.146-.086.22-.128.332-.183.582-.495.644-.869l.214-1.28Z M15 12a3 3 0 1 1-6 0 3 3 0 0 1 6 0Z" />,
  guide: <Icon d="M9.879 7.519c1.171-1.025 3.071-1.025 4.242 0 1.172 1.025 1.172 2.687 0 3.712-.203.179-.43.326-.67.442-.745.361-1.45.999-1.45 1.827v.75M21 12a9 9 0 1 1-18 0 9 9 0 0 1 18 0Zm-9 5.25h.008v.008H12v-.008Z" />,
  announcements: <Icon d="M10.34 15.84c-.688-.06-1.386-.09-2.09-.09H7.5a4.5 4.5 0 1 1 0-9h.75c.704 0 1.402-.03 2.09-.09m0 9.18c.253.962.584 1.892.985 2.783.247.55.06 1.21-.463 1.511l-.657.38c-.551.318-1.26.117-1.527-.461a20.845 20.845 0 0 1-1.44-4.282m3.102.069a18.03 18.03 0 0 1-.59-4.59c0-1.586.205-3.124.59-4.59m0 9.18a23.848 23.848 0 0 1 8.835 2.535M10.34 6.66a23.847 23.847 0 0 0 8.835-2.535m0 0A23.74 23.74 0 0 0 18.795 3m.38 1.125a23.91 23.91 0 0 1 1.014 5.395m-1.014 8.855c-.118.38-.245.754-.38 1.125m.38-1.125a23.91 23.91 0 0 0 1.014-5.395m0-3.46c.495.413.811 1.035.811 1.73 0 .695-.316 1.317-.811 1.73m0-3.46a24.347 24.347 0 0 1 0 3.46" />,
};
const FALLBACK_ICON = <Icon d="M3.75 6.75h16.5M3.75 12h16.5m-16.5 5.25h16.5" />;

/** 접혔을 때 아이콘 옆 이름 말풍선 */
const Tip = ({ children }: { children: ReactNode }) => (
  <span className="pointer-events-none absolute left-full top-1/2 -translate-y-1/2 ml-2 z-50 whitespace-nowrap rounded-md bg-gray-900 px-2 py-1 text-xs text-white opacity-0 group-hover:opacity-100 transition-opacity">
    {children}
  </span>
);

export default function DashboardSideNav<K extends string>({
  mainTabs,
  settingsTabs,
  activeTab,
  onSelect,
  settingsOpen,
  onSettingsOpenChange,
  beforeSettingsOpen,
  links,
  coachAttr = false,
}: {
  mainTabs: SideNavTab<K>[];
  settingsTabs: SideNavTab<K>[];
  activeTab: K;
  onSelect: (key: K) => void;
  /** 설정 목록 펼침 — 펼친 메뉴에서는 아래로 펼치고, 접힌 메뉴에서는 옆 창 */
  settingsOpen: boolean;
  onSettingsOpenChange: (open: boolean) => void;
  /** 설정을 열기 전 확인 — false면 열지 않는다 (미리보기 안내 등) */
  beforeSettingsOpen?: () => boolean;
  /** 맨 아래 바로가기 (사용법·공지사항) */
  links: SideNavLink[];
  /** 미리보기 코치가 찾는 data-coach 표시 */
  coachAttr?: boolean;
}) {
  const [collapsed, setCollapsed] = useState(false);
  // 펼치기를 눌렀을 때만 글자가 서서히 나타나게 (처음 열 때는 그대로)
  const [fadeIn, setFadeIn] = useState(false);
  const navRef = useRef<HTMLElement>(null);
  const isSettingsTab = settingsTabs.some((t) => t.key === activeTab);

  // 접은 상태 기억 — 첫 화면은 펼친 상태로 그린 뒤 읽는다 (서버 화면과 어긋나지 않게)
  useEffect(() => {
    try { if (localStorage.getItem(STORAGE_KEY) === "1") setCollapsed(true); } catch {}
  }, []);
  const toggleCollapsed = () => {
    const next = !collapsed;
    setCollapsed(next);
    setFadeIn(!next);
    onSettingsOpenChange(false);
    try { localStorage.setItem(STORAGE_KEY, next ? "1" : "0"); } catch {}
  };

  // 접혔을 때 설정 창 — 바깥을 누르거나 Esc면 닫는다
  const popoverOpen = collapsed && settingsOpen;
  useEffect(() => {
    if (!popoverOpen) return;
    const onDown = (e: MouseEvent) => { if (!navRef.current?.contains(e.target as Node)) onSettingsOpenChange(false); };
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") onSettingsOpenChange(false); };
    document.addEventListener("mousedown", onDown);
    document.addEventListener("keydown", onKey);
    return () => { document.removeEventListener("mousedown", onDown); document.removeEventListener("keydown", onKey); };
  }, [popoverOpen, onSettingsOpenChange]);

  const clickSettings = () => {
    if (!settingsOpen && beforeSettingsOpen && !beforeSettingsOpen()) return;
    onSettingsOpenChange(!settingsOpen);
  };
  const coach = (key: string) => (coachAttr ? { "data-coach": `own-tab-${key}` } : {});

  const settingsList = (inPopover: boolean) => (
    <ul className={inPopover ? "space-y-0.5" : "mt-1 space-y-0.5 pl-2"}>
      {settingsTabs.map((tab) => (
        <li key={tab.key}>
          <button
            type="button"
            {...coach(tab.key)}
            onClick={() => { onSelect(tab.key); if (inPopover) onSettingsOpenChange(false); }}
            className={`w-full text-left px-4 py-2 rounded-lg text-sm transition-colors ${
              activeTab === tab.key ? "bg-gold-500/10 text-gold-600 font-medium" : "text-gray-500 hover:bg-gray-100 hover:text-gray-700"
            }`}
          >
            {tab.label}
          </button>
        </li>
      ))}
    </ul>
  );

  const linkClass = collapsed
    ? "group relative w-full flex items-center justify-center h-10 rounded-lg text-gray-400 hover:text-gray-700 hover:bg-gray-50 transition-colors"
    : "w-full flex items-center justify-between px-4 py-2.5 rounded-lg text-sm text-gray-400 hover:text-gray-700 hover:bg-gray-50 transition-colors";

  return (
    <nav ref={navRef} className={`hidden md:block shrink-0 self-start transition-[width] duration-200 ${collapsed ? "w-14" : "w-48"}`}>
      {/* 펼친 메뉴 — 폭이 늘어나는 동안 글자가 줄바꿈되지 않게 한 줄로 두고 넘치는 부분은 가린다, 펼칠 때는 폭이 거의 다 늘어난 뒤 글자가 서서히 */}
      <ul className={`space-y-1 bg-white rounded-2xl p-2 ${collapsed ? "" : "overflow-hidden [&_button]:whitespace-nowrap [&_a]:whitespace-nowrap"} ${
        fadeIn ? "[&>li]:animate-[nav-text-in_200ms_ease-out_120ms_both]" : ""
      }`}>
        {mainTabs.map((tab) =>
          collapsed ? (
            !tab.hidden && (
              <li key={tab.key}>
                <button
                  type="button"
                  {...coach(tab.key)}
                  onClick={() => onSelect(tab.key)}
                  aria-label={tab.label}
                  className={`group relative w-full flex items-center justify-center h-10 rounded-lg transition-colors ${
                    activeTab === tab.key ? "bg-gold-500 text-white" : "text-gray-600 hover:bg-gray-100"
                  }`}
                >
                  {NAV_ICONS[tab.key as keyof typeof NAV_ICONS] ?? FALLBACK_ICON}
                  <Tip>{tab.label}</Tip>
                </button>
              </li>
            )
          ) : (
            <li
              key={tab.key}
              className={`overflow-hidden transition-all duration-300 ${tab.hidden ? "max-h-0 opacity-0" : "max-h-12 opacity-100"}`}
            >
              <button
                type="button"
                {...coach(tab.key)}
                onClick={() => onSelect(tab.key)}
                className={`w-full text-left px-4 py-2.5 rounded-lg text-sm transition-colors ${
                  activeTab === tab.key ? "bg-gold-500 text-white font-medium" : "text-gray-700 hover:bg-gray-100"
                }`}
              >
                {tab.label}
              </button>
            </li>
          ),
        )}

        {/* 설정 — 펼친 메뉴: 아래로 목록 / 접힌 메뉴: 옆에 글자 목록 창 */}
        <li className={collapsed ? "relative" : ""}>
          {collapsed ? (
            <>
              <button
                type="button"
                onClick={clickSettings}
                aria-label="설정"
                aria-expanded={popoverOpen}
                className={`group relative w-full flex items-center justify-center h-10 rounded-lg transition-colors ${
                  isSettingsTab ? "bg-gold-500 text-white" : popoverOpen ? "bg-gray-100 text-gray-800" : "text-gray-600 hover:bg-gray-100"
                }`}
              >
                {NAV_ICONS.settings}
                {!popoverOpen && <Tip>설정</Tip>}
              </button>
              {popoverOpen && (
                <div className="absolute left-full top-0 ml-2 z-50 w-44 rounded-xl border border-gray-100 bg-white p-2 shadow-lg">
                  {settingsList(true)}
                </div>
              )}
            </>
          ) : (
            <>
              <button
                type="button"
                onClick={clickSettings}
                className={`w-full text-left px-4 py-2.5 rounded-lg text-sm transition-colors flex items-center justify-between ${
                  isSettingsTab ? "bg-gold-500 text-white font-medium" : "text-gray-700 hover:bg-gray-100"
                }`}
              >
                설정
                <svg className={`w-3.5 h-3.5 transition-transform ${settingsOpen || isSettingsTab ? "rotate-180" : ""}`} fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2.5}>
                  <path strokeLinecap="round" strokeLinejoin="round" d="m19.5 8.25-7.5 7.5-7.5-7.5" />
                </svg>
              </button>
              <div className={`overflow-hidden transition-all duration-300 ${settingsOpen || isSettingsTab ? "max-h-80" : "max-h-0"}`}>
                {settingsList(false)}
              </div>
            </>
          )}
        </li>

        {/* 바로가기 (사용법·공지사항) */}
        {links.map((l) => {
          const inner = collapsed ? (
            <>{l.icon}<Tip>{l.label}</Tip></>
          ) : (
            <>{l.label}<span className="text-sm font-semibold">→</span></>
          );
          return (
            <li key={l.label}>
              {l.href ? (
                <Link href={l.href} target="_blank" aria-label={l.label} className={linkClass}>{inner}</Link>
              ) : (
                <button type="button" onClick={l.onClick} aria-label={l.label} className={linkClass}>{inner}</button>
              )}
            </li>
          );
        })}

        {/* 메뉴 접기·펼치기 */}
        <li className="pt-1 mt-1 border-t border-gray-100">
          <button
            type="button"
            onClick={toggleCollapsed}
            aria-label={collapsed ? "메뉴 펼치기" : "메뉴 접기"}
            className={`group relative w-full flex items-center rounded-lg text-gray-400 hover:text-gray-700 hover:bg-gray-50 transition-colors ${
              collapsed ? "justify-center h-9" : "gap-1.5 px-4 py-2 text-xs"
            }`}
          >
            <svg className={`w-4 h-4 shrink-0 transition-transform ${collapsed ? "rotate-180" : ""}`} fill="none" viewBox="0 0 24 24" strokeWidth={2} stroke="currentColor" aria-hidden>
              <path strokeLinecap="round" strokeLinejoin="round" d="m18.75 4.5-7.5 7.5 7.5 7.5m-6-15L5.25 12l7.5 7.5" />
            </svg>
            {collapsed ? <Tip>메뉴 펼치기</Tip> : "메뉴 접기"}
          </button>
        </li>
      </ul>
    </nav>
  );
}
