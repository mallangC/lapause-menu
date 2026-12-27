"use client";

import { useState, useEffect } from "react";
import { createClient } from "@/lib/supabase/client";
import { PRODUCT_TYPES, SEASONS } from "@/lib/constants";
import { notifyMenuChanged } from "@/lib/menuCacheClient";
import { STORAGE_BUCKET } from "@/lib/constants";
import { normalizeSizeConfig, sizeConfigImages } from "@/lib/sizeTiers";
import { removeStorageFiles } from "@/lib/storageCleanup";
import { PRODUCT_TYPES_CHANGED, sortByOrder } from "@/lib/productTypes";
import { openLeadKey } from "@/lib/openLead";
import SortableChips, { type ChipItem } from "@/components/admin/SortableChips";
import InstantMenuSettings from "./InstantMenuSettings";
import { DateField, TimeDropdown } from "@/components/admin/DateTimeFields";
import { deadlineClosesAt, formatDeadline, isDeadlinePassed, readSeasonDeadlines, type SeasonDeadlines } from "@/lib/seasonDeadline";
import { formatRange, isRangeOver, rangePhrase, readSeasonReceiveRanges, type ReceiveRange, type SeasonReceiveRanges } from "@/lib/seasonReceive";

interface Props {
  companyId: string;
  initialHiddenProductTypes: string[];
  initialHiddenSeasons: string[];
  onSave: (hiddenProductTypes: string[], hiddenSeasons: string[]) => void;
  /** 유형 삭제로 정리한 매장 설정(당일 준비 시간·볼륨감 참고 이미지)을 공유 설정에도 반영 */
  onSettingsSaved?: (patch: Record<string, unknown>) => void;
  /** 시즌 이름을 바꿨을 때 — 대시보드가 들고 있는 상품 목록의 시즌도 새 이름으로 */
  onSeasonRenamed?: (oldName: string, newName: string) => void;
}

type CustomCategory = { id: string; category_type: "product_type" | "season"; name: string; hidden: boolean };

const MAX_PRODUCT_TYPES = 10;
const MAX_SEASONS = 5;

const toDateStr = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;

export default function MenuSettingsTab({ companyId, initialHiddenProductTypes, initialHiddenSeasons, onSave, onSettingsSaved, onSeasonRenamed }: Props) {
  const [hiddenProductTypes, setHiddenProductTypes] = useState<string[]>(initialHiddenProductTypes);
  const [hiddenSeasons, setHiddenSeasons] = useState<string[]>(initialHiddenSeasons);
  // 기본 항목 중 '삭제'한 것 — 목록에서 빠진다 (숨김 목록에도 함께 들어 있어 손님 메뉴에서도 빠진다)
  // 숨김만 한 것은 칩이 '(숨김)'으로 남는다
  const [removedProductTypes, setRemovedProductTypes] = useState<string[]>([]);
  const [removedSeasons, setRemovedSeasons] = useState<string[]>([]);
  const [customCategories, setCustomCategories] = useState<CustomCategory[]>([]);
  const [newProductTypeName, setNewProductTypeName] = useState("");
  const [newSeasonName, setNewSeasonName] = useState("");
  const [showProductTypeForm, setShowProductTypeForm] = useState(false);
  const [showSeasonForm, setShowSeasonForm] = useState(false);
  // 삭제하려는 유형에 연결된 상품이 있을 때 띄우는 안내 (상품은 지우지 않는다)
  const [blockedDelete, setBlockedDelete] = useState<{ name: string; count: number } | null>(null);
  const [deleting, setDeleting] = useState<string | null>(null);
  // 사장님이 정한 순서 (메뉴판 탭·필터·상담 유형 선택에 그대로 쓰인다)
  const [productTypeOrder, setProductTypeOrder] = useState<string[]>([]);
  const [seasonOrder, setSeasonOrder] = useState<string[]>([]);
  // 시즌 예약 마감 — { 시즌 이름: "YYYY-MM-DD" | "YYYY-MM-DDTHH:mm" } (숨김과 별개, 숨긴 시즌에도 정할 수 있다)
  const [seasonDeadlines, setSeasonDeadlines] = useState<SeasonDeadlines>({});
  const [deadlineError, setDeadlineError] = useState(false);
  // 시즌 받는 날 — { 시즌 이름: { from?, to? } } (손님이 받는 날로 고를 수 있는 날짜, 주문 마감과 별개)
  const [seasonRanges, setSeasonRanges] = useState<SeasonReceiveRanges>({});
  // 시즌 칩을 누르면 여는 설정 창 — 숨김·예약 마감
  const [editingSeason, setEditingSeason] = useState<string | null>(null);
  // 시즌 설정 창의 이름 입력칸
  const [seasonNameDraft, setSeasonNameDraft] = useState("");
  const [renaming, setRenaming] = useState(false);
  const [renameError, setRenameError] = useState(false);
  const supabase = createClient();

  useEffect(() => {
    supabase.from("company_categories").select("*").eq("company_id", companyId).then(({ data }) => {
      if (data) setCustomCategories(data as CustomCategory[]);
    });
    supabase.from("company_settings").select("product_type_order, season_order, removed_product_types, removed_seasons, season_deadlines, season_receive_ranges").eq("company_id", companyId).maybeSingle().then(({ data }) => {
      setProductTypeOrder((data?.product_type_order as string[] | null) ?? []);
      setSeasonOrder((data?.season_order as string[] | null) ?? []);
      setRemovedProductTypes((data?.removed_product_types as string[] | null) ?? []);
      setRemovedSeasons((data?.removed_seasons as string[] | null) ?? []);
      setSeasonDeadlines(readSeasonDeadlines(data?.season_deadlines));
      setSeasonRanges(readSeasonReceiveRanges(data?.season_receive_ranges));
    });
  }, [companyId]);

  /** 순서 저장 — 화면에 보이는 이름 순서 그대로 (지운 이름은 남기지 않는다) */
  const saveOrder = async (type: "product_type" | "season", names: string[]) => {
    const column = type === "product_type" ? "product_type_order" : "season_order";
    if (type === "product_type") setProductTypeOrder(names);
    else setSeasonOrder(names);
    const { error } = await supabase.from("company_settings").update({ [column]: names }).eq("company_id", companyId);
    if (!error) {
      notifyMenuChanged();
      window.dispatchEvent(new Event(PRODUCT_TYPES_CHANGED));
    }
  };

  /** 시즌 예약 마감 저장 — 날짜를 비우면 마감 없음, 시간을 비우면 그날 끝까지 */
  const saveSeasonDeadline = async (name: string, date: string, time: string) => {
    const next = { ...seasonDeadlines };
    if (date) next[name] = time ? `${date}T${time}` : date;
    else delete next[name];
    const prev = seasonDeadlines;
    setSeasonDeadlines(next);
    const { error } = await supabase.from("company_settings").update({ season_deadlines: next }).eq("company_id", companyId);
    if (error) {
      setSeasonDeadlines(prev);
      setDeadlineError(true);
      return;
    }
    setDeadlineError(false);
    notifyMenuChanged();
  };
  /** 시즌 받는 날 저장 — 시작·끝 둘 다 비우면 제한 없음. 시작이 끝보다 늦으면 저장하지 않는다 */
  const saveSeasonRange = async (name: string, range: ReceiveRange) => {
    if (range.from && range.to && range.from > range.to) return;
    const next = { ...seasonRanges };
    if (range.from || range.to) next[name] = { ...(range.from ? { from: range.from } : {}), ...(range.to ? { to: range.to } : {}) };
    else delete next[name];
    const prev = seasonRanges;
    setSeasonRanges(next);
    const { error } = await supabase.from("company_settings").update({ season_receive_ranges: next }).eq("company_id", companyId);
    if (error) {
      setSeasonRanges(prev);
      setDeadlineError(true);
      return;
    }
    setDeadlineError(false);
    notifyMenuChanged();
  };
  /** 시즌을 삭제하면 마감 시각도 지운다 (같은 이름으로 다시 추가했을 때 예전 마감이 걸리지 않게) */
  const withoutDeadline = (name: string) => {
    const next = { ...seasonDeadlines };
    delete next[name];
    return next;
  };
  /** 받는 날도 같은 이유로 지운다 */
  const withoutRange = (name: string) => {
    const next = { ...seasonRanges };
    delete next[name];
    return next;
  };

  /**
   * 상품 유형 삭제 — 이 유형으로 등록된 상품이 있으면 막고 안내한다.
   * 지우면 그 유형의 유형별 설정(당일 준비 시간·볼륨감 참고 이미지과 참고 사진)도 함께 정리한다. 상품은 건드리지 않는다.
   */
  const deleteProductType = async (name: string, remove: () => Promise<void>) => {
    if (deleting) return;
    setDeleting(name);
    try {
      const { count } = await supabase
        .from("products")
        .select("id", { count: "exact", head: true })
        .eq("company_id", companyId)
        .eq("product_type", name);
      if ((count ?? 0) > 0) {
        setBlockedDelete({ name, count: count ?? 0 });
        return;
      }
      await remove();
      // 유형별 설정 정리
      const { data: row } = await supabase.from("company_settings").select("min_lead_times, size_tiers").eq("company_id", companyId).single();
      const lead = { ...((row?.min_lead_times as Record<string, number> | null) ?? {}) };
      const size = normalizeSizeConfig(row?.size_tiers);
      // 지울 사진 — 이 유형의 볼륨감 참고 사진 + 이제 쓰지 않는 예전 '기본' 사진
      const removedImages = sizeConfigImages({ default: size.default, byType: size.byType[name] ? { [name]: size.byType[name] } : {} });
      if (name in lead || openLeadKey(name) in lead || size.byType[name]) {
        delete lead[name];
        delete lead[openLeadKey(name)];
        delete size.byType[name];
        // 볼륨감 참고 이미지는 유형별만 저장한다 ('기본'은 쓰지 않아 비운다)
        const patch = { min_lead_times: lead, size_tiers: { default: [], byType: size.byType } };
        const { error } = await supabase.from("company_settings").update(patch).eq("company_id", companyId);
        if (!error) {
          onSettingsSaved?.(patch);
          removeStorageFiles(supabase, STORAGE_BUCKET, removedImages);
          // 손님 화면 캐시도 정리된 설정으로 (유형 삭제 직후 한 번 갱신했지만 설정은 그 뒤에 바뀌었다)
          notifyMenuChanged();
        }
      }
      window.dispatchEvent(new Event(PRODUCT_TYPES_CHANGED));
    } finally {
      setDeleting(null);
    }
  };

  /**
   * 기본 항목 상태 바꾸기 — hidden: 손님 메뉴·상품 추가에서 빠짐 / removed: 메뉴 설정 목록에서도 빠짐(삭제)
   * 삭제한 항목은 늘 숨김 목록에도 들어 있다 (손님 화면은 숨김 목록만 본다)
   */
  const setBuiltin = async (type: "product_type" | "season", name: string, next: { hidden: boolean; removed: boolean }) => {
    const isType = type === "product_type";
    const hiddenList = isType ? hiddenProductTypes : hiddenSeasons;
    const removedList = isType ? removedProductTypes : removedSeasons;
    const hidden = next.hidden || next.removed ? [...new Set([...hiddenList, name])] : hiddenList.filter((n) => n !== name);
    const removed = next.removed ? [...new Set([...removedList, name])] : removedList.filter((n) => n !== name);
    if (isType) {
      setHiddenProductTypes(hidden);
      setRemovedProductTypes(removed);
      await supabase.from("company_settings").update({ hidden_product_types: hidden, removed_product_types: removed }).eq("company_id", companyId);
      onSave(hidden, hiddenSeasons);
      window.dispatchEvent(new Event(PRODUCT_TYPES_CHANGED));
    } else {
      setHiddenSeasons(hidden);
      setRemovedSeasons(removed);
      const dropDeadline = next.removed && name in seasonDeadlines;
      const dropRange = next.removed && name in seasonRanges;
      if (dropDeadline) setSeasonDeadlines(withoutDeadline(name));
      if (dropRange) setSeasonRanges(withoutRange(name));
      await supabase
        .from("company_settings")
        .update({
          hidden_seasons: hidden,
          removed_seasons: removed,
          ...(dropDeadline ? { season_deadlines: withoutDeadline(name) } : {}),
          ...(dropRange ? { season_receive_ranges: withoutRange(name) } : {}),
        })
        .eq("company_id", companyId);
      onSave(hiddenProductTypes, hidden);
    }
    notifyMenuChanged();
  };
  /** 칩을 눌러 숨김/보이기 */
  const toggleBuiltinHidden = (type: "product_type" | "season", name: string) =>
    setBuiltin(type, name, { hidden: !(type === "product_type" ? hiddenProductTypes : hiddenSeasons).includes(name), removed: false });

  /** 이름 확인 — 화면에 있는 목록만 보고 바로 판단 (서버 호출 없음). 같은 이름은 띄어쓰기만 달라도 중복 (예: '꽃 다발' = '꽃다발') */
  const checkName = (type: "product_type" | "season", name: string) => {
    const key = name.replace(/\s+/g, "");
    const same = (a: string) => a.replace(/\s+/g, "") === key;
    const builtins = type === "product_type" ? (PRODUCT_TYPES as readonly string[]) : (SEASONS as readonly string[]);
    const removedBuiltins = type === "product_type" ? removedProductTypes : removedSeasons;
    const builtinMatch = key ? builtins.find(same) : undefined;
    // 숨김만 한 기본 항목은 목록에 남아 있으니 중복, 삭제한 기본 항목은 다시 추가 가능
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
    // 지웠던 기본 항목과 같은 이름이면 — 새로 만들지 않고 기본 항목을 다시 보이게 (같은 이름이 둘로 갈라지면 숨김 목록과 겹쳐 손님 메뉴에서 상품이 빠진다)
    if (builtinMatch) {
      const order = type === "product_type" ? productTypeOrder : seasonOrder;
      if (order.includes(builtinMatch)) await saveOrder(type, order.filter((n) => n !== builtinMatch));
      await setBuiltin(type, builtinMatch, { hidden: false, removed: false });
      resetFn();
      return;
    }
    const { data, error } = await supabase
      .from("company_categories")
      .insert({ company_id: companyId, category_type: type, name: trimmed, hidden: false })
      .select()
      .single();
    if (!error && data) {
      // 예전에 지운 같은 이름이 순서에 남아 있으면 빼서, 새로 추가한 항목은 맨 뒤에 오게 한다
      const order = type === "product_type" ? productTypeOrder : seasonOrder;
      if (order.includes(trimmed)) await saveOrder(type, order.filter((n) => n !== trimmed));
      notifyMenuChanged();
      setCustomCategories((prev) => [...prev, data as CustomCategory]);
      if (type === "product_type") window.dispatchEvent(new Event(PRODUCT_TYPES_CHANGED));
      resetFn();
    }
  };

  const toggleCustomHidden = async (id: string) => {
    const cat = customCategories.find((c) => c.id === id);
    if (!cat) return;
    const newHidden = !cat.hidden;
    await supabase.from("company_categories").update({ hidden: newHidden }).eq("id", id);
    notifyMenuChanged();
    setCustomCategories((prev) => prev.map((c) => (c.id === id ? { ...c, hidden: newHidden } : c)));
    // 다른 설정 탭(볼륨감 참고 이미지 등)의 '숨김' 표시도 바로 맞춘다
    window.dispatchEvent(new Event(PRODUCT_TYPES_CHANGED));
  };

  const deleteCategory = async (id: string) => {
    const cat = customCategories.find((c) => c.id === id);
    await supabase.from("company_categories").delete().eq("id", id);
    if (cat?.category_type === "season" && (cat.name in seasonDeadlines || cat.name in seasonRanges)) {
      const dropDeadline = cat.name in seasonDeadlines;
      const dropRange = cat.name in seasonRanges;
      if (dropDeadline) setSeasonDeadlines(withoutDeadline(cat.name));
      if (dropRange) setSeasonRanges(withoutRange(cat.name));
      await supabase
        .from("company_settings")
        .update({
          ...(dropDeadline ? { season_deadlines: withoutDeadline(cat.name) } : {}),
          ...(dropRange ? { season_receive_ranges: withoutRange(cat.name) } : {}),
        })
        .eq("company_id", companyId);
    }
    notifyMenuChanged();
    setCustomCategories((prev) => prev.filter((c) => c.id !== id));
  };

  const openSeason = (name: string) => {
    setEditingSeason(name);
    setSeasonNameDraft(name);
    setRenameError(false);
  };

  /** 새 시즌 이름 확인 — 다른 시즌과 띄어쓰기만 달라도 중복 (자기 자신은 빼고) */
  const seasonRenameDup = (current: string, next: string) => {
    const key = next.replace(/\s+/g, "");
    if (!key) return false;
    const same = (a: string) => a.replace(/\s+/g, "") === key;
    // 지운 기본 시즌 이름은 다시 쓸 수 있다 (그 기본 시즌을 되살린다)
    const builtin = (SEASONS as readonly string[]).find(same);
    if (builtin && builtin !== current && !removedSeasons.includes(builtin)) return true;
    return customCategories.some((c) => c.category_type === "season" && c.name !== current && same(c.name));
  };

  /**
   * 시즌 이름 바꾸기 — 시즌 이름이 곧 연결 고리라 이름이 들어 있는 곳을 모두 새 이름으로 바꾼다.
   * 상품의 시즌 → 시즌 목록(직접 추가한 시즌은 이름만, 기본 시즌은 지우고 새 이름으로 추가) → 순서·숨김·예약 마감.
   * 새 이름이 지운 기본 시즌과 같으면 그 기본 시즌을 되살려 쓴다.
   */
  const renameSeason = async (oldName: string, rawNext: string) => {
    const newName = rawNext.trim().replace(/\s+/g, " ");
    if (!newName || newName === oldName || renaming || seasonRenameDup(oldName, newName)) return;
    const builtins = SEASONS as readonly string[];
    const srcCustom = customCategories.find((c) => c.category_type === "season" && c.name === oldName);
    const srcHidden = srcCustom ? srcCustom.hidden : hiddenSeasons.includes(oldName);
    const tgtBuiltin = builtins.find((b) => b.replace(/\s+/g, "") === newName.replace(/\s+/g, ""));
    const finalName = tgtBuiltin ?? newName;
    if (finalName === oldName) return;
    setRenaming(true);
    setRenameError(false);
    try {
      // 1. 상품의 시즌
      const { data: linked, error: readErr } = await supabase.from("products").select("id, seasons").eq("company_id", companyId).contains("seasons", [oldName]);
      if (readErr) throw readErr;
      for (const p of linked ?? []) {
        const seasons = [...new Set(((p.seasons as string[] | null) ?? []).map((x) => (x === oldName ? finalName : x)))];
        const { error } = await supabase.from("products").update({ seasons }).eq("id", p.id);
        if (error) throw error;
      }

      // 2. 시즌 목록
      let nextCustom = customCategories;
      if (srcCustom && !tgtBuiltin) {
        const { error } = await supabase.from("company_categories").update({ name: finalName }).eq("id", srcCustom.id);
        if (error) throw error;
        nextCustom = customCategories.map((c) => (c.id === srcCustom.id ? { ...c, name: finalName } : c));
      } else if (srcCustom && tgtBuiltin) {
        const { error } = await supabase.from("company_categories").delete().eq("id", srcCustom.id);
        if (error) throw error;
        nextCustom = customCategories.filter((c) => c.id !== srcCustom.id);
      } else if (!srcCustom && !tgtBuiltin) {
        const { data, error } = await supabase
          .from("company_categories")
          .insert({ company_id: companyId, category_type: "season", name: finalName, hidden: srcHidden })
          .select()
          .single();
        if (error || !data) throw error;
        nextCustom = [...customCategories, data as CustomCategory];
      }
      setCustomCategories(nextCustom);

      // 3. 순서·숨김·예약 마감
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
      const order = seasonOrder.filter((n) => n !== finalName).map((n) => (n === oldName ? finalName : n));
      const deadlines = { ...seasonDeadlines };
      delete deadlines[finalName];
      if (oldName in deadlines) {
        deadlines[finalName] = deadlines[oldName];
        delete deadlines[oldName];
      }
      const ranges = { ...seasonRanges };
      delete ranges[finalName];
      if (oldName in ranges) {
        ranges[finalName] = ranges[oldName];
        delete ranges[oldName];
      }
      const patch = { hidden_seasons: hidden, removed_seasons: removed, season_order: order, season_deadlines: deadlines, season_receive_ranges: ranges };
      const { error: settingsErr } = await supabase.from("company_settings").update(patch).eq("company_id", companyId);
      if (settingsErr) throw settingsErr;
      setHiddenSeasons(hidden);
      setRemovedSeasons(removed);
      setSeasonOrder(order);
      setSeasonDeadlines(deadlines);
      setSeasonRanges(ranges);
      onSave(hiddenProductTypes, hidden);
      onSettingsSaved?.({ season_order: order, season_deadlines: deadlines, season_receive_ranges: ranges, removed_seasons: removed });
      onSeasonRenamed?.(oldName, finalName);
      notifyMenuChanged();
      window.dispatchEvent(new Event(PRODUCT_TYPES_CHANGED));
      setEditingSeason(finalName);
      setSeasonNameDraft(finalName);
    } catch {
      setRenameError(true);
    } finally {
      setRenaming(false);
    }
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
    deleting: deleting === name,
  });
  const customChip = (cat: CustomCategory, onDelete: () => void) =>
    cat.category_type === "season"
      ? seasonChip(cat.name, cat.hidden, onDelete)
      : chip(cat.name, cat.hidden, () => toggleCustomHidden(cat.id), onDelete);
  /** 시즌 칩 — 누르면 설정 창(숨김·예약 마감)을 연다 */
  const seasonChip = (name: string, hidden: boolean, onDelete: () => void) =>
    chip(name, hidden, () => openSeason(name), onDelete, isDeadlinePassed(seasonDeadlines[name]) || isRangeOver(seasonRanges[name]), "누르면 이름·숨김·수령 가능한 날·주문 마감 설정");

  /** 사장님이 정한 순서대로 칩 정렬 (순서에 없는 새 항목은 뒤에) */
  const sortChips = (items: ChipItem[], order: string[]) => {
    const names = sortByOrder(items.map((i) => i.name), order);
    return names.map((n) => items.find((i) => i.name === n)!);
  };
  const productTypeItems = sortChips(
    [
      ...PRODUCT_TYPES.filter((t) => !removedProductTypes.includes(t)).map((t) =>
        chip(t, hiddenProductTypes.includes(t), () => toggleBuiltinHidden("product_type", t), () => deleteProductType(t, () => setBuiltin("product_type", t, { hidden: true, removed: true }))),
      ),
      ...customCategories
        .filter((c) => c.category_type === "product_type")
        .map((c) => customChip(c, () => deleteProductType(c.name, () => deleteCategory(c.id)))),
    ],
    productTypeOrder,
  );
  const seasonItems = sortChips(
    [
      ...SEASONS.filter((x) => !removedSeasons.includes(x)).map((x) =>
        seasonChip(x, hiddenSeasons.includes(x), () => setBuiltin("season", x, { hidden: true, removed: true })),
      ),
      ...customCategories.filter((c) => c.category_type === "season").map((c) => customChip(c, () => deleteCategory(c.id))),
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
      <div className="bg-white -mx-4 md:mx-0 py-5 px-4 md:rounded-2xl md:p-6">
        <div className="space-y-8">
          {/* 상품 유형 */}
          <div>
            <p className="text-sm font-medium text-gray-700 mb-2">
              상품 유형 <span className="text-gray-400 font-normal">({activeProductTypeCount}/{MAX_PRODUCT_TYPES})</span>
            </p>
            <SortableChips
              items={productTypeItems}
              onReorder={(names) => saveOrder("product_type", names)}
            >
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
            <SortableChips
              items={seasonItems}
              onReorder={(names) => saveOrder("season", names)}
            >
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

          {/* 바로 구매 메뉴 — 이름·보이기만 (무인 픽업 시간은 영업 설정) */}
          <InstantMenuSettings companyId={companyId} onSettingsSaved={onSettingsSaved} />
        </div>
      </div>

      {/* 시즌 설정 창 — 메뉴판에 보이기(숨김)·예약 마감 */}
      {editingSeason && (() => {
        const name = editingSeason;
        const custom = customCategories.find((c) => c.category_type === "season" && c.name === name);
        const hidden = custom ? custom.hidden : hiddenSeasons.includes(name);
        const value = seasonDeadlines[name];
        const [date = "", time = ""] = value ? value.split("T") : [];
        const passed = isDeadlinePassed(value);
        const range = seasonRanges[name];
        const rangeOver = isRangeOver(range);
        // 주문 마감이 받는 날 마지막 날보다 늦으면 그 마감은 의미가 없다 (받는 날 끝이 지나면 어차피 예약 마감)
        const deadlineAfterRange = !!value && !!range?.to && deadlineClosesAt(value) > new Date(`${range.to}T00:00:00+09:00`).getTime() + 24 * 60 * 60 * 1000;
        const close = () => { if (renaming) return; setEditingSeason(null); setDeadlineError(false); setRenameError(false); };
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

              {/* 이름 — 바꾸면 이 시즌으로 등록한 상품에도 새 이름이 적용된다 */}
              <div>
                <p className="text-sm font-medium text-gray-800 mb-2">이름</p>
                <div className="flex gap-2">
                  <input
                    value={seasonNameDraft}
                    onChange={(e) => { setSeasonNameDraft(e.target.value); setRenameError(false); }}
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
                      disabled={nameDup || renaming}
                      className="shrink-0 px-3 rounded-lg bg-gold-500 text-white text-sm font-medium hover:bg-gold-600 disabled:opacity-40 disabled:hover:bg-gold-500 transition-colors"
                    >
                      {renaming ? "저장 중" : "저장"}
                    </button>
                  )}
                </div>
                {nameDup ? (
                  <p className="text-xs text-red-500 mt-1.5">중복된 이름</p>
                ) : renameError ? (
                  <p className="text-xs text-red-500 mt-1.5">저장하지 못했어요. 잠시 후 다시 시도해 주세요.</p>
                ) : nameChanged ? (
                  <p className="text-xs text-gray-400 mt-1.5 break-keep">이 시즌으로 등록한 상품에도 새 이름이 적용돼요.</p>
                ) : null}
              </div>

              {/* 메뉴 숨김 처리 */}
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

              {/* 받는 날 — 손님이 받는 날로 고를 수 있는 날짜 */}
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
                        // 시작을 끝보다 뒤로 옮기면 끝을 비운다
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

              {/* 주문 마감 — 이 시각이 지나면 주문을 받지 않는다 */}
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
                    <TimeDropdown
                      value={time}
                      disabled={!date}
                      onChange={(t) => saveSeasonDeadline(name, date, t)}
                      emptyLabel="23:59"
                    />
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
                {deadlineError && <p className="text-xs text-red-500 mt-2">저장하지 못했어요. 잠시 후 다시 시도해 주세요.</p>}
              </div>

              {/* 손님 입장에서 한 문장으로 */}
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

      {/* 연결된 상품이 있어 유형을 지울 수 없을 때 */}
      {blockedDelete && (
        <div className="fixed inset-0 z-60 flex items-center justify-center p-4 bg-black/40" onClick={() => setBlockedDelete(null)}>
          <div className="bg-white rounded-2xl shadow-xl w-full max-w-sm p-6 space-y-4" onClick={(e) => e.stopPropagation()}>
            <div className="space-y-1.5">
              <p className="text-base font-semibold text-gray-900">‘{blockedDelete.name}’ 유형을 삭제할 수 없어요</p>
              <p className="text-sm text-gray-500 break-keep">
                이 유형으로 등록된 상품이 {blockedDelete.count}개 있어요. 상품 관리에서 해당 상품의 유형을 다른 유형으로 바꾼 뒤 삭제해 주세요.
              </p>
            </div>
            <button
              type="button"
              onClick={() => setBlockedDelete(null)}
              className="w-full bg-gold-500 text-white py-3 rounded-xl font-medium text-sm hover:bg-gold-600 transition-colors"
            >
              확인
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
