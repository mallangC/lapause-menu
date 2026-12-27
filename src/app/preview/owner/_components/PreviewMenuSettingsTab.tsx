"use client";

import { useState } from "react";
import { PRODUCT_TYPES, SEASONS } from "@/lib/constants";
import { sortByOrder } from "@/lib/productTypes";
import SortableChips, { type ChipItem } from "@/components/admin/SortableChips";
import { DateField, TimeDropdown } from "@/components/admin/DateTimeFields";
import { deadlineClosesAt, formatDeadline, isDeadlinePassed, type SeasonDeadlines } from "@/lib/seasonDeadline";
import { formatRange, isRangeOver, rangePhrase, type ReceiveRange, type SeasonReceiveRanges } from "@/lib/seasonReceive";

type CustomCategory = { id: string; category_type: "product_type" | "season"; name: string; hidden: boolean };

const MAX_PRODUCT_TYPES = 10;
const MAX_SEASONS = 5;

const toDateStr = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;

// 미리보기 목업 — 조화·어버이날·현장 판매는 지운 상태(시즌은 크리스마스만), 매장이 직접 만든 상품 유형(웨딩 부케) 하나
const MOCK_CUSTOM: CustomCategory[] = [
  { id: "c1", category_type: "product_type", name: "웨딩 부케", hidden: false },
];

// 미리보기 메뉴 설정 — 실제 MenuSettingsTab 복사본. 추가·숨김·삭제가 화면 안에서만 바뀐다 (DB 없음)
export default function PreviewMenuSettingsTab() {
  const [hiddenProductTypes, setHiddenProductTypes] = useState<string[]>(["조화"]);
  const [hiddenSeasons, setHiddenSeasons] = useState<string[]>(["어버이날", "현장 판매"]);
  // 기본 항목 중 '삭제'한 것 (숨김 목록에도 들어 있다) — 실제와 같게
  const [removedProductTypes, setRemovedProductTypes] = useState<string[]>(["조화"]);
  const [removedSeasons, setRemovedSeasons] = useState<string[]>(["어버이날", "현장 판매"]);
  const [customCategories, setCustomCategories] = useState<CustomCategory[]>(MOCK_CUSTOM);
  const [newProductTypeName, setNewProductTypeName] = useState("");
  const [newSeasonName, setNewSeasonName] = useState("");
  const [showProductTypeForm, setShowProductTypeForm] = useState(false);
  const [showSeasonForm, setShowSeasonForm] = useState(false);
  // 끌어서 바꾼 순서 (화면 안에서만)
  const [productTypeOrder, setProductTypeOrder] = useState<string[]>([]);
  const [seasonOrder, setSeasonOrder] = useState<string[]>([]);
  // 시즌 칩을 누르면 여는 설정 창 — 이름·숨김·예약 마감 (실제와 같게, 화면 안에서만)
  const [seasonDeadlines, setSeasonDeadlines] = useState<SeasonDeadlines>({});
  const [seasonRanges, setSeasonRanges] = useState<SeasonReceiveRanges>({});
  const [editingSeason, setEditingSeason] = useState<string | null>(null);
  const [seasonNameDraft, setSeasonNameDraft] = useState("");

  /** 기본 항목 상태 — hidden: 메뉴판에서 숨김 / removed: 목록에서도 빠짐(삭제) */
  const setBuiltin = async (type: "product_type" | "season", name: string, next: { hidden: boolean; removed: boolean }) => {
    const isType = type === "product_type";
    const hiddenList = isType ? hiddenProductTypes : hiddenSeasons;
    const removedList = isType ? removedProductTypes : removedSeasons;
    const hidden = next.hidden || next.removed ? [...new Set([...hiddenList, name])] : hiddenList.filter((n) => n !== name);
    const removed = next.removed ? [...new Set([...removedList, name])] : removedList.filter((n) => n !== name);
    if (isType) { setHiddenProductTypes(hidden); setRemovedProductTypes(removed); }
    else { setHiddenSeasons(hidden); setRemovedSeasons(removed); }
  };
  const toggleBuiltinHidden = (type: "product_type" | "season", name: string) =>
    setBuiltin(type, name, { hidden: !(type === "product_type" ? hiddenProductTypes : hiddenSeasons).includes(name), removed: false });

  /** 이름 확인 — 화면에 있는 목록만 보고 바로 판단 (서버 호출 없음). 같은 이름은 띄어쓰기만 달라도 중복 (예: '꽃 다발' = '꽃다발') */
  const checkName = (type: "product_type" | "season", name: string) => {
    const key = name.replace(/\s+/g, "");
    const same = (a: string) => a.replace(/\s+/g, "") === key;
    const builtins = type === "product_type" ? (PRODUCT_TYPES as readonly string[]) : (SEASONS as readonly string[]);
    const removedBuiltins = type === "product_type" ? removedProductTypes : removedSeasons;
    const builtinMatch = key ? builtins.find(same) : undefined;
    const isDuplicate =
      !!key &&
      ((!!builtinMatch && !removedBuiltins.includes(builtinMatch)) ||
        customCategories.some((c) => c.category_type === type && same(c.name)));
    return { builtinMatch, isDuplicate };
  };

  const addCategory = async (type: "product_type" | "season", name: string, resetFn: () => void) => {
    const trimmed = name.trim();
    if (!trimmed) return;
    const { builtinMatch, isDuplicate } = checkName(type, trimmed);
    if (isDuplicate) return; // 입력하는 동안 이미 '중복된 이름'을 보여 주고 있다
    // 지웠던 기본 항목과 같은 이름이면 기본 항목을 다시 보이게 (실제 화면과 같게)
    if (builtinMatch) {
      await setBuiltin(type, builtinMatch, { hidden: false, removed: false });
      resetFn();
      return;
    }
    setCustomCategories((prev) => [...prev, { id: `added-${Date.now()}`, category_type: type, name: trimmed, hidden: false }]);
    resetFn();
  };

  const toggleCustomHidden = async (id: string) => {
    const cat = customCategories.find((c) => c.id === id);
    if (!cat) return;
    const newHidden = !cat.hidden;
    setCustomCategories((prev) => prev.map((c) => (c.id === id ? { ...c, hidden: newHidden } : c)));
  };

  const deleteCategory = async (id: string) => {
    setCustomCategories((prev) => prev.filter((c) => c.id !== id));
  };

  const openSeason = (name: string) => {
    setEditingSeason(name);
    setSeasonNameDraft(name);
  };
  const saveSeasonDeadline = (name: string, date: string, time: string) => {
    const next = { ...seasonDeadlines };
    if (date) next[name] = time ? `${date}T${time}` : date;
    else delete next[name];
    setSeasonDeadlines(next);
  };
  const saveSeasonRange = (name: string, range: ReceiveRange) => {
    if (range.from && range.to && range.from > range.to) return;
    const next = { ...seasonRanges };
    if (range.from || range.to) next[name] = { ...(range.from ? { from: range.from } : {}), ...(range.to ? { to: range.to } : {}) };
    else delete next[name];
    setSeasonRanges(next);
  };
  /** 새 시즌 이름 확인 — 실제 화면과 같은 규칙 */
  const seasonRenameDup = (current: string, next: string) => {
    const key = next.replace(/\s+/g, "");
    if (!key) return false;
    const same = (a: string) => a.replace(/\s+/g, "") === key;
    const builtin = (SEASONS as readonly string[]).find(same);
    if (builtin && builtin !== current && !removedSeasons.includes(builtin)) return true;
    return customCategories.some((c) => c.category_type === "season" && c.name !== current && same(c.name));
  };
  /** 시즌 이름 바꾸기 — 실제 화면처럼 기본 시즌은 지우고 새 이름으로 추가, 지운 기본 시즌 이름이면 되살린다 */
  const renameSeason = (oldName: string, rawNext: string) => {
    const newName = rawNext.trim().replace(/\s+/g, " ");
    if (!newName || newName === oldName || seasonRenameDup(oldName, newName)) return;
    const srcCustom = customCategories.find((c) => c.category_type === "season" && c.name === oldName);
    const srcHidden = srcCustom ? srcCustom.hidden : hiddenSeasons.includes(oldName);
    const tgtBuiltin = (SEASONS as readonly string[]).find((b) => b.replace(/\s+/g, "") === newName.replace(/\s+/g, ""));
    const finalName = tgtBuiltin ?? newName;
    if (finalName === oldName) return;
    if (srcCustom && !tgtBuiltin) setCustomCategories((prev) => prev.map((c) => (c.id === srcCustom.id ? { ...c, name: finalName } : c)));
    else if (srcCustom && tgtBuiltin) setCustomCategories((prev) => prev.filter((c) => c.id !== srcCustom.id));
    else if (!srcCustom && !tgtBuiltin) setCustomCategories((prev) => [...prev, { id: `added-${Date.now()}`, category_type: "season", name: finalName, hidden: srcHidden }]);
    let hidden = hiddenSeasons;
    let removed = removedSeasons;
    if (!srcCustom) {
      hidden = [...new Set([...hidden, oldName])];
      removed = [...new Set([...removed, oldName])];
    }
    if (tgtBuiltin) {
      hidden = srcHidden ? [...new Set([...hidden, tgtBuiltin])] : hidden.filter((n) => n !== tgtBuiltin);
      removed = removed.filter((n) => n !== tgtBuiltin);
    }
    setHiddenSeasons(hidden);
    setRemovedSeasons(removed);
    setSeasonOrder(seasonOrder.filter((n) => n !== finalName).map((n) => (n === oldName ? finalName : n)));
    const deadlines = { ...seasonDeadlines };
    delete deadlines[finalName];
    if (oldName in deadlines) {
      deadlines[finalName] = deadlines[oldName];
      delete deadlines[oldName];
    }
    setSeasonDeadlines(deadlines);
    const ranges = { ...seasonRanges };
    delete ranges[finalName];
    if (oldName in ranges) {
      ranges[finalName] = ranges[oldName];
      delete ranges[oldName];
    }
    setSeasonRanges(ranges);
    setEditingSeason(finalName);
    setSeasonNameDraft(finalName);
  };

  const activeProductTypeCount =
    PRODUCT_TYPES.filter((type) => !hiddenProductTypes.includes(type)).length +
    customCategories.filter((c) => c.category_type === "product_type" && !c.hidden).length;
  const activeSeasonCount =
    SEASONS.filter((season) => !hiddenSeasons.includes(season)).length +
    customCategories.filter((c) => c.category_type === "season" && !c.hidden).length;

  /** 칩 — 누르면 숨김/보이기 (기본 항목·직접 추가한 항목 모두 같게) */
  const chip = (name: string, hidden: boolean, onToggle: () => void, onDelete: () => void, closed = false, title?: string): ChipItem => ({
    name,
    label: (
      <button
        type="button"
        onClick={onToggle}
        title={title ?? (hidden ? "누르면 메뉴에 다시 보여요" : "누르면 메뉴에서 숨겨요")}
        className={`w-full py-2 pl-7 pr-7 rounded-lg border text-sm text-center truncate transition-colors ${
          hidden ? "border-red-300 bg-red-50 text-red-500 font-medium" : "border-gray-200 text-gray-700 hover:border-gray-300"
        }`}
      >
        {hidden ? `${name} (숨김)` : closed ? `${name} (마감)` : name}
      </button>
    ),
    onDelete,
    deleting: false,
  });
  /** 시즌 칩 — 누르면 설정 창(이름·숨김·예약 마감)을 연다 */
  const seasonChip = (name: string, hidden: boolean, onDelete: () => void) =>
    chip(name, hidden, () => openSeason(name), onDelete, isDeadlinePassed(seasonDeadlines[name]) || isRangeOver(seasonRanges[name]), "누르면 이름·숨김·수령 가능한 날·주문 마감 설정");
  const customChip = (cat: CustomCategory) =>
    cat.category_type === "season"
      ? seasonChip(cat.name, cat.hidden, () => deleteCategory(cat.id))
      : chip(cat.name, cat.hidden, () => toggleCustomHidden(cat.id), () => deleteCategory(cat.id));
  const sortChips = (items: ChipItem[], order: string[]) =>
    sortByOrder(items.map((i) => i.name), order).map((n) => items.find((i) => i.name === n)!);
  const productTypeItems = sortChips(
    [
      ...PRODUCT_TYPES.filter((t) => !removedProductTypes.includes(t)).map((t) =>
        chip(t, hiddenProductTypes.includes(t), () => toggleBuiltinHidden("product_type", t), () => setBuiltin("product_type", t, { hidden: true, removed: true })),
      ),
      ...customCategories.filter((c) => c.category_type === "product_type").map(customChip),
    ],
    productTypeOrder,
  );
  const seasonItems = sortChips(
    [
      ...SEASONS.filter((x) => !removedSeasons.includes(x)).map((x) =>
        seasonChip(x, hiddenSeasons.includes(x), () => setBuiltin("season", x, { hidden: true, removed: true })),
      ),
      ...customCategories.filter((c) => c.category_type === "season").map(customChip),
    ],
    seasonOrder,
  );

  // 입력하는 동안 바로 확인
  const productTypeDup = checkName("product_type", newProductTypeName).isDuplicate;
  const seasonDup = checkName("season", newSeasonName).isDuplicate;

  return (
    <div className="space-y-4">
      <div>
        <h2 className="text-xl font-medium text-gray-900 mb-1">메뉴 설정</h2>
        <p className="text-xs text-gray-400 break-keep">상품 유형은 누르면 메뉴에서 숨김 · 시즌은 누르면 이름·숨김·수령 가능한 날·주문 마감 설정 · 왼쪽 ⠿를 끌어서 순서 변경</p>
      </div>
      <div data-coach="mn-all" className="bg-white -mx-4 md:mx-0 py-5 px-4 md:rounded-2xl md:p-6">
        <div className="space-y-8">
          {/* 상품 유형 */}
          <div>
            <p className="text-sm font-medium text-gray-700 mb-2">
              상품 유형 <span className="text-gray-400 font-normal">({activeProductTypeCount}/{MAX_PRODUCT_TYPES})</span>
            </p>
            <SortableChips items={productTypeItems} onReorder={setProductTypeOrder}>
              {showProductTypeForm ? (
                <div className="space-y-1">
                  <div className="flex gap-1">
                    <input
                      autoFocus
                      value={newProductTypeName}
                      onChange={(e) => { setNewProductTypeName(e.target.value); }}
                      onKeyDown={(e) => {
                        if (e.key === "Enter") { e.preventDefault(); addCategory("product_type", newProductTypeName, () => { setNewProductTypeName(""); setShowProductTypeForm(false); }); }
                        if (e.key === "Escape") { setShowProductTypeForm(false); setNewProductTypeName(""); }
                      }}
                      onBlur={() => { if (!newProductTypeName.trim()) setShowProductTypeForm(false); }}
                      placeholder="이름 입력"
                      className={`flex-1 min-w-0 border rounded-lg px-2.5 py-2 text-sm placeholder-gray-300 focus:outline-none ${productTypeDup ? "border-red-400 text-red-500" : "border-gold-400 text-gray-700 focus:border-gold-500"}`}
                    />
                    <button
                      type="button"
                      // 입력칸 포커스를 잃지 않게 (비어 있으면 입력칸이 닫힌다)
                      onMouseDown={(e) => e.preventDefault()}
                      disabled={productTypeDup}
                      onClick={() => addCategory("product_type", newProductTypeName, () => { setNewProductTypeName(""); setShowProductTypeForm(false); })}
                      className="shrink-0 px-2.5 rounded-lg bg-gold-500 text-white text-xs font-medium whitespace-nowrap hover:bg-gold-600 disabled:opacity-40 disabled:hover:bg-gold-500 transition-colors"
                    >
                      추가
                    </button>
                  </div>
                  {productTypeDup && <p className="text-xs text-red-500 leading-tight">중복된 이름</p>}
                </div>
              ) : activeProductTypeCount < MAX_PRODUCT_TYPES ? (
                <button
                  onClick={() => setShowProductTypeForm(true)}
                  className="py-2 px-3 rounded-lg border border-dashed border-gray-300 text-gray-400 text-sm hover:border-gold-400 hover:text-gold-500 transition-colors"
                >
                  +
                </button>
              ) : null}
            </SortableChips>
          </div>

          {/* 시즌 */}
          <div>
            <p className="text-sm font-medium text-gray-700 mb-2">
              시즌 <span className="text-gray-400 font-normal">({activeSeasonCount}/{MAX_SEASONS})</span>
            </p>
            <SortableChips items={seasonItems} onReorder={setSeasonOrder}>
              {showSeasonForm ? (
                <div className="space-y-1">
                  <div className="flex gap-1">
                    <input
                      autoFocus
                      value={newSeasonName}
                      onChange={(e) => { setNewSeasonName(e.target.value); }}
                      onKeyDown={(e) => {
                        if (e.key === "Enter") { e.preventDefault(); addCategory("season", newSeasonName, () => { setNewSeasonName(""); setShowSeasonForm(false); }); }
                        if (e.key === "Escape") { setShowSeasonForm(false); setNewSeasonName(""); }
                      }}
                      onBlur={() => { if (!newSeasonName.trim()) setShowSeasonForm(false); }}
                      placeholder="이름 입력"
                      className={`flex-1 min-w-0 border rounded-lg px-2.5 py-2 text-sm placeholder-gray-300 focus:outline-none ${seasonDup ? "border-red-400 text-red-500" : "border-gold-400 text-gray-700 focus:border-gold-500"}`}
                    />
                    <button
                      type="button"
                      // 입력칸 포커스를 잃지 않게 (비어 있으면 입력칸이 닫힌다)
                      onMouseDown={(e) => e.preventDefault()}
                      disabled={seasonDup}
                      onClick={() => addCategory("season", newSeasonName, () => { setNewSeasonName(""); setShowSeasonForm(false); })}
                      className="shrink-0 px-2.5 rounded-lg bg-gold-500 text-white text-xs font-medium whitespace-nowrap hover:bg-gold-600 disabled:opacity-40 disabled:hover:bg-gold-500 transition-colors"
                    >
                      추가
                    </button>
                  </div>
                  {seasonDup && <p className="text-xs text-red-500 leading-tight">중복된 이름</p>}
                </div>
              ) : activeSeasonCount < MAX_SEASONS ? (
                <button
                  onClick={() => setShowSeasonForm(true)}
                  className="py-2 px-3 rounded-lg border border-dashed border-gray-300 text-gray-400 text-sm hover:border-gold-400 hover:text-gold-500 transition-colors"
                >
                  +
                </button>
              ) : null}
            </SortableChips>
          </div>
        </div>
      </div>

      {/* 시즌 설정 창 — 실제 화면과 같은 이름·메뉴 숨김 처리·예약 마감 */}
      {editingSeason && (() => {
        const name = editingSeason;
        const custom = customCategories.find((c) => c.category_type === "season" && c.name === name);
        const hidden = custom ? custom.hidden : hiddenSeasons.includes(name);
        const value = seasonDeadlines[name];
        const [date = "", time = ""] = value ? value.split("T") : [];
        const passed = isDeadlinePassed(value);
        const range = seasonRanges[name];
        const rangeOver = isRangeOver(range);
        const deadlineAfterRange = !!value && !!range?.to && deadlineClosesAt(value) > new Date(`${range.to}T00:00:00+09:00`).getTime() + 24 * 60 * 60 * 1000;
        const close = () => setEditingSeason(null);
        const draft = seasonNameDraft.trim().replace(/\s+/g, " ");
        const nameChanged = !!draft && draft !== name;
        const nameDup = seasonRenameDup(name, draft);
        return (
          <div className="fixed inset-0 z-60 flex items-end sm:items-center justify-center sm:p-4 bg-black/40" onClick={close}>
            <div
              role="dialog"
              aria-label={`${name} 시즌 설정`}
              className="bg-white w-full sm:max-w-sm rounded-t-2xl sm:rounded-2xl shadow-xl p-6 space-y-6"
              onClick={(e) => e.stopPropagation()}
            >
              <p className="text-base font-semibold text-gray-900">시즌 설정</p>

              <div>
                <p className="text-sm font-medium text-gray-800 mb-2">이름</p>
                <div className="flex gap-2">
                  <input
                    value={seasonNameDraft}
                    onChange={(e) => setSeasonNameDraft(e.target.value)}
                    onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); renameSeason(name, seasonNameDraft); } }}
                    maxLength={20}
                    placeholder="시즌 이름"
                    aria-label="시즌 이름"
                    className={`flex-1 min-w-0 border rounded-lg px-3 py-2 text-sm focus:outline-none ${nameDup ? "border-red-400 text-red-500" : "border-gray-200 text-gray-800 focus:border-gold-400"}`}
                  />
                  {nameChanged && (
                    <button
                      type="button"
                      onClick={() => renameSeason(name, seasonNameDraft)}
                      disabled={nameDup}
                      className="shrink-0 px-3 rounded-lg bg-gold-500 text-white text-sm font-medium hover:bg-gold-600 disabled:opacity-40 disabled:hover:bg-gold-500 transition-colors"
                    >
                      저장
                    </button>
                  )}
                </div>
                {nameDup ? (
                  <p className="text-xs text-red-500 mt-1.5">중복된 이름</p>
                ) : nameChanged ? (
                  <p className="text-xs text-gray-400 mt-1.5 break-keep">이 시즌으로 등록한 상품에도 새 이름이 적용돼요.</p>
                ) : null}
              </div>

              <div className="flex items-center justify-between gap-4">
                <p className="text-sm font-medium text-gray-800">메뉴 숨김 처리</p>
                <button
                  type="button"
                  role="switch"
                  aria-checked={hidden}
                  aria-label={`${name} 메뉴 숨김 처리`}
                  onClick={() => (custom ? toggleCustomHidden(custom.id) : toggleBuiltinHidden("season", name))}
                  className={`shrink-0 w-12 h-6 rounded-full transition-colors relative ${hidden ? "bg-gold-500" : "bg-gray-200"}`}
                >
                  <span className={`absolute top-0.5 w-5 h-5 bg-white rounded-full shadow transition-all ${hidden ? "left-6" : "left-0.5"}`} />
                </button>
              </div>

              <div>
                <div className="flex items-center justify-between gap-2">
                  <p className="text-sm font-medium text-gray-800">수령 가능한 날</p>
                  {range ? (
                    <span className={`text-xs font-medium px-2 py-0.5 rounded-full ${rangeOver ? "bg-red-50 text-red-500" : "bg-gold-50 text-gold-600"}`}>
                      {rangeOver ? "지남" : formatRange(range)}
                    </span>
                  ) : (
                    <span className="text-xs text-gray-400">제한 없음</span>
                  )}
                </div>
                <p className="text-xs text-gray-400 mt-1 break-keep">손님이 수령 날짜로 고를 수 있는 날이에요</p>
                <div className="grid grid-cols-2 gap-2 mt-3">
                  <div>
                    <span className="block text-xs text-gray-500 mb-1">시작 (선택)</span>
                    <DateField
                      value={range?.from ? new Date(`${range.from}T00:00:00`) : null}
                      onChange={(d) => {
                        const from = d ? toDateStr(d) : undefined;
                        saveSeasonRange(name, { from, to: from && range?.to && range.to < from ? undefined : range?.to });
                      }}
                      placeholder="오늘부터"
                    />
                  </div>
                  <div>
                    <span className="block text-xs text-gray-500 mb-1">끝 (선택)</span>
                    <DateField
                      value={range?.to ? new Date(`${range.to}T00:00:00`) : null}
                      onChange={(d) => saveSeasonRange(name, { from: range?.from, to: d ? toDateStr(d) : undefined })}
                      minDate={range?.from ? new Date(`${range.from}T00:00:00`) : undefined}
                      placeholder="끝 없음"
                    />
                  </div>
                </div>
                {range && (
                  <button
                    type="button"
                    onClick={() => saveSeasonRange(name, {})}
                    className="mt-2 text-xs text-gray-400 hover:text-gray-600 underline underline-offset-2"
                  >
                    수령 가능한 날 해제
                  </button>
                )}
              </div>

              <div>
                <div className="flex items-center justify-between gap-2">
                  <p className="text-sm font-medium text-gray-800">주문 마감</p>
                  {value ? (
                    <span className={`text-xs font-medium px-2 py-0.5 rounded-full ${passed ? "bg-red-50 text-red-500" : "bg-gold-50 text-gold-600"}`}>
                      {passed ? "마감됨" : `${formatDeadline(value)}${time ? "" : " 23:59"}까지`}
                    </span>
                  ) : (
                    <span className="text-xs text-gray-400">마감 없음</span>
                  )}
                </div>
                <p className="text-xs text-gray-400 mt-1 break-keep">이 시각이 지나면 주문을 받지 않아요</p>
                <div className="grid grid-cols-2 gap-2 mt-3">
                  <div>
                    <span className="block text-xs text-gray-500 mb-1">날짜</span>
                    <DateField
                      value={date ? new Date(`${date}T00:00:00`) : null}
                      onChange={(d) => saveSeasonDeadline(name, d ? toDateStr(d) : "", time)}
                      placeholder="날짜 선택"
                    />
                  </div>
                  <div>
                    <span className="block text-xs text-gray-500 mb-1">시간 (선택)</span>
                    <TimeDropdown value={time} disabled={!date} onChange={(t) => saveSeasonDeadline(name, date, t)} emptyLabel="23:59" />
                  </div>
                </div>
                {value && (
                  <button
                    type="button"
                    onClick={() => saveSeasonDeadline(name, "", "")}
                    className="mt-2 text-xs text-gray-400 hover:text-gray-600 underline underline-offset-2"
                  >
                    마감 해제
                  </button>
                )}
                {deadlineAfterRange && <p className="text-xs text-red-500 mt-2 break-keep">주문 마감이 수령 가능한 마지막 날보다 늦어요. 수령 가능한 날이 끝나면 주문도 함께 마감돼요.</p>}
              </div>

              {(range || value) && !passed && !rangeOver && (
                <p className="px-3 py-2.5 rounded-lg bg-gray-50 text-xs text-gray-600 leading-relaxed break-keep">
                  손님은{value ? ` ${formatDeadline(value)}${time ? "" : " 23:59"}까지 주문할 수 있고` : ""}
                  {range ? ` ${rangePhrase(range)} 수령 날짜를 골라요.` : " 수령 날짜는 지금처럼 골라요."}
                </p>
              )}

              <button
                type="button"
                onClick={close}
                className="w-full bg-gold-500 text-white py-3 rounded-xl font-medium text-sm hover:bg-gold-600 transition-colors"
              >
                닫기
              </button>
            </div>
          </div>
        );
      })()}
    </div>
  );
}
