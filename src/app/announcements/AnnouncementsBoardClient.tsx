"use client";

import { useEffect, useState } from "react";
import dynamic from "next/dynamic";
import ImageViewer from "@/components/ImageViewer";
import { LIST_LINE, PHOTO_TOKEN, listMarkerWidth, type Announcement, type AnnouncementCategory } from "./announcementShared";

export type { Announcement } from "./announcementShared";

// 작성 화면(편집기 도구 포함)은 운영자가 열 때만 받는다
const AnnouncementEditor = dynamic(() => import("./AnnouncementEditor"), {
  ssr: false,
  loading: () => <div className="h-96 bg-white border border-gray-200 rounded-2xl animate-pulse" />,
});

/** 작성 화면 — 새 공지("new") / 고칠 공지 번호 / 닫힘(null) */
type EditorTarget = "new" | string | null;

interface Props {
  announcements: Announcement[];
  canEdit: boolean;
  initialId?: string | null;
  initialEditor?: EditorTarget;
}

const PAGE_SIZE = 15;

function formatDate(str: string) {
  const d = new Date(str);
  return `${d.getFullYear()}.${String(d.getMonth() + 1).padStart(2, "0")}.${String(d.getDate()).padStart(2, "0")}`;
}

const THREE_DAYS_MS = 3 * 24 * 60 * 60 * 1000;
function isNew(createdAt: string) {
  return Date.now() - new Date(createdAt).getTime() <= THREE_DAYS_MS;
}

function NewBadge() {
  return (
    <span className="inline-flex items-center px-1.5 py-0.5 rounded text-[10px] font-semibold bg-gold-500 text-white leading-none align-middle ml-1.5">
      NEW
    </span>
  );
}

// 중요 공지 표시 — 목록 번호 자리·공지 위
function PinnedBadge() {
  return (
    <span className="inline-flex items-center px-1.5 py-0.5 rounded text-[10px] font-semibold border border-gold-500 text-gold-600 leading-none">
      중요
    </span>
  );
}

// 분류 뱃지 — 색은 '새 기능'(금색)·'점검'(빨강)에만, 나머지는 회색 (중요·NEW 뱃지와 함께 있어도 어수선하지 않게)
const CATEGORY_STYLE: Partial<Record<AnnouncementCategory, string>> = {
  "새 기능": "bg-gold-500/10 text-gold-600",
  "점검": "bg-red-50 text-red-500",
};
function CategoryBadge({ category, className = "" }: { category: AnnouncementCategory; className?: string }) {
  return (
    <span className={`inline-flex items-center px-1.5 py-0.5 rounded text-[11px] font-medium leading-none align-middle ${CATEGORY_STYLE[category] ?? "bg-gray-100 text-gray-500"} ${className}`}>
      {category}
    </span>
  );
}

// 주소 → 작성 화면 (?write=new 새 공지, ?edit=번호 수정)
function editorFromUrl(): EditorTarget {
  const q = new URLSearchParams(window.location.search);
  return q.get("write") === "new" ? "new" : q.get("edit");
}

export default function AnnouncementsBoardClient({ announcements, canEdit, initialId = null, initialEditor = null }: Props) {
  const [items, setItems] = useState<Announcement[]>(announcements);
  const [page, setPage] = useState(1);
  // 크게 보는 사진 번호 (없으면 닫힘)
  const [viewIdx, setViewIdx] = useState<number | null>(null);
  const [selectedId, setSelectedId] = useState<string | null>(initialId);
  // 작성·수정도 페이지처럼 — 주소가 바뀌고, 뒤로가기로 돌아온다
  const [editorTarget, setEditorTarget] = useState<EditorTarget>(canEdit ? initialEditor : null);
  // 공지마다 주소를 다르게 (/announcements?id=…) — 휴대폰·브라우저 뒤로가기로 목록에 돌아온다
  const openItem = (id: string) => {
    setSelectedId(id);
    setViewIdx(null);
    window.history.pushState({ announcement: id }, "", `/announcements?id=${id}`);
    window.scrollTo(0, 0);
  };
  const backToList = () => {
    // 목록에서 들어왔으면 뒤로가기와 같게, 링크로 바로 들어왔으면 목록 주소로 바꾼다
    if (window.history.state?.announcement) window.history.back();
    else {
      setSelectedId(null);
      window.history.replaceState(null, "", "/announcements");
    }
  };
  useEffect(() => {
    const onPop = () => {
      setSelectedId(new URLSearchParams(window.location.search).get("id"));
      setEditorTarget(canEdit ? editorFromUrl() : null);
      setViewIdx(null);
    };
    window.addEventListener("popstate", onPop);
    return () => window.removeEventListener("popstate", onPop);
  }, [canEdit]);

  const openEditor = (target: "new" | string) => {
    setEditorTarget(target);
    window.history.pushState({ announcementEditor: target, announcement: selectedId }, "", target === "new" ? "/announcements?write=new" : `/announcements?edit=${target}`);
    window.scrollTo(0, 0);
  };
  // 작성 화면을 닫는다 — 이 화면에서 열었으면 뒤로가기와 같게(보던 공지·목록으로), 주소로 바로 들어왔으면 backTo로
  const closeEditor = (backTo: string | null) => {
    if (window.history.state?.announcementEditor) window.history.back();
    else {
      setEditorTarget(null);
      setSelectedId(backTo);
      window.history.replaceState(null, "", backTo ? `/announcements?id=${backTo}` : "/announcements");
    }
    window.scrollTo(0, 0);
  };

  // 중요 공지는 어느 쪽에서든 맨 위에 — 번호 목록에서는 뺀다
  const pinnedItems = items.filter((a) => a.pinned);
  const regular = items.filter((a) => !a.pinned);
  const totalPages = Math.max(1, Math.ceil(regular.length / PAGE_SIZE));
  const currentPage = Math.min(page, totalPages);
  const paginated = regular.slice((currentPage - 1) * PAGE_SIZE, currentPage * PAGE_SIZE);

  const selected = items.find((a) => a.id === selectedId) ?? null;

  useEffect(() => {
    if (!selectedId || editorTarget) return;
    fetch(`/api/announcements/${selectedId}/view`, { method: "POST" }).catch(() => {});
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selectedId]);

  const handleDelete = async (a: Announcement) => {
    if (!confirm(`"${a.title}" 공지를 삭제하시겠습니까?`)) return;
    const res = await fetch(`/api/operator/announcements/${a.id}`, { method: "DELETE" });
    if (res.ok) {
      setItems((prev) => prev.filter((x) => x.id !== a.id));
      if (selectedId === a.id) { setSelectedId(null); window.history.replaceState(null, "", "/announcements"); }
    }
  };

  // 작성·수정 화면
  if (canEdit && editorTarget) {
    const editing = editorTarget === "new" ? null : items.find((a) => a.id === editorTarget) ?? null;
    if (editorTarget !== "new" && !editing) {
      return (
        <div className="bg-white border border-gray-200 rounded-2xl px-6 py-10 text-center space-y-3">
          <p className="text-sm text-gray-500">고칠 공지를 찾을 수 없어요. 삭제됐을 수 있어요.</p>
          <button onClick={() => closeEditor(null)} className="text-sm text-gray-900 underline underline-offset-2">목록으로</button>
        </div>
      );
    }
    return (
      <AnnouncementEditor
        key={editorTarget}
        editing={editing}
        onCancel={() => closeEditor(editing?.id ?? null)}
        onSaved={(saved) => {
          if (editing) setItems((prev) => prev.map((a) => a.id === saved.id ? saved : a));
          else { setItems((prev) => [saved, ...prev]); setPage(1); }
          closeEditor(editing?.id ?? null);
        }}
      />
    );
  }

  // 상세 보기
  if (selected) {
    return (
      <div className="space-y-4">
        <button
          onClick={backToList}
          className="text-sm text-gray-500 hover:text-gray-800 transition-colors flex items-center gap-1"
        >
          ← 목록으로
        </button>

        <div className="bg-white border border-gray-200 rounded-2xl p-6 space-y-4">
          <div className="flex items-start justify-between gap-3">
            <div>
              {(selected.pinned || selected.category) && (
                <p className="flex items-center gap-1.5 mb-1.5">
                  {selected.pinned && <PinnedBadge />}
                  {selected.category && <CategoryBadge category={selected.category} />}
                </p>
              )}
              <h2 className="text-lg font-semibold text-gray-900">
                {selected.title}
                {isNew(selected.created_at) && <NewBadge />}
              </h2>
              <p className="text-xs text-gray-400 mt-1">
                {formatDate(selected.created_at)}
                {canEdit && <> · 조회 {selected.view_count.toLocaleString()}회</>}
              </p>
            </div>
            {canEdit && (
              <div className="flex gap-2 shrink-0">
                <button onClick={() => openEditor(selected.id)} className="text-xs text-gray-500 hover:text-gray-800 px-2 py-1 rounded-lg hover:bg-gray-50 transition-colors">
                  수정
                </button>
                <button onClick={() => handleDelete(selected)} className="text-xs text-red-400 hover:text-red-600 px-2 py-1 rounded-lg hover:bg-red-50 transition-colors">
                  삭제
                </button>
              </div>
            )}
          </div>
          <AnnouncementBody body={selected.body ?? ""} imageUrls={selected.image_urls ?? []} onOpen={setViewIdx} />
          {leftoverImages(selected.body ?? "", selected.image_urls ?? []).length > 0 && (
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
              {/* 본문에 [사진N]으로 넣지 않은 사진은 아래에 모아서 — 누르면 크게, 크게 본 채로 좌우로 넘겨 본다 */}
              {leftoverImages(selected.body ?? "", selected.image_urls ?? []).map(({ url, i }) => (
                <button key={url} type="button" onClick={() => setViewIdx(i)} aria-label={`사진 ${i + 1} 크게 보기`} className="block cursor-zoom-in">
                  <img src={url} alt="" className="w-full aspect-square object-cover rounded-xl border border-gray-100 hover:opacity-90 transition-opacity" />
                </button>
              ))}
            </div>
          )}
          {viewIdx != null && selected.image_urls?.[viewIdx] && (
            <ImageViewer urls={selected.image_urls} index={viewIdx} onIndex={setViewIdx} onClose={() => setViewIdx(null)} />
          )}
        </div>
      </div>
    );
  }

  // 목록 보기
  return (
    <div className="space-y-4">
      {canEdit && (
        <div className="flex justify-end">
          <button
            onClick={() => openEditor("new")}
            className="px-4 py-2 bg-gray-900 text-white text-sm rounded-lg hover:bg-gray-700 transition-colors"
          >
            새 공지 작성
          </button>
        </div>
      )}

      <div className="bg-white border border-gray-200 rounded-2xl overflow-hidden">
        <table className="w-full text-sm table-fixed">
          <thead>
            <tr className="border-b border-gray-100 text-xs text-gray-400">
              <th className="text-center pl-6 pr-3 py-3 font-medium w-20">번호</th>
              <th className="text-center px-3 py-3 font-medium">제목</th>
              <th className="text-center px-3 py-3 font-medium whitespace-nowrap w-28">등록일</th>
              {canEdit && <th className="text-center pl-3 pr-6 py-3 font-medium whitespace-nowrap w-24">조회수</th>}
            </tr>
          </thead>
          <tbody className="divide-y divide-gray-200">
            {items.length === 0 && (
              <tr>
                <td colSpan={canEdit ? 4 : 3} className="px-5 py-10 text-center text-gray-300 text-sm">등록된 공지사항이 없습니다.</td>
              </tr>
            )}
            {[...pinnedItems, ...paginated].map((a, i) => (
              <tr
                key={a.id}
                onClick={() => openItem(a.id)}
                className={`transition-colors cursor-pointer ${a.pinned ? "bg-gold-500/[0.06] hover:bg-gold-500/10" : "hover:bg-gray-50"}`}
              >
                <td className="pl-6 pr-3 py-3.5 text-center text-xs text-gray-400 tabular-nums">
                  {a.pinned ? <PinnedBadge /> : regular.length - ((currentPage - 1) * PAGE_SIZE + (i - pinnedItems.length))}
                </td>
                <td className="px-3 py-3.5 text-center font-medium text-gray-900">
                  {a.category && <CategoryBadge category={a.category} className="mr-1.5" />}
                  {a.title}
                  {isNew(a.created_at) && <NewBadge />}
                </td>
                <td className="px-3 py-3.5 text-center text-xs text-gray-400 whitespace-nowrap tabular-nums">{formatDate(a.created_at)}</td>
                {canEdit && <td className="pl-3 pr-6 py-3.5 text-center text-gray-500 whitespace-nowrap tabular-nums">{a.view_count.toLocaleString()}</td>}
              </tr>
            ))}
            {Array.from({ length: Math.max(0, PAGE_SIZE - paginated.length - (items.length === 0 ? 1 : 0)) }, (_, i) => (
              <tr key={`empty-${i}`} className="h-[46px]">
                <td colSpan={canEdit ? 4 : 3} />
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {/* 페이징 */}
      <div className="flex items-center justify-center gap-1 pt-2">
        <button
          onClick={() => setPage((p) => Math.max(1, p - 1))}
          disabled={currentPage === 1}
          className="text-xs px-3 py-1.5 rounded-lg border border-gray-200 text-gray-600 hover:bg-gray-50 disabled:opacity-30 disabled:cursor-not-allowed transition-colors"
        >
          ←
        </button>
        {Array.from({ length: totalPages }, (_, i) => i + 1).map((n) => (
          <button
            key={n}
            onClick={() => setPage(n)}
            className={`text-xs w-8 py-1.5 rounded-lg border transition-colors ${
              n === currentPage
                ? "bg-gold-500 text-white border-gold-500 font-medium"
                : "border-gray-200 text-gray-600 hover:bg-gray-50"
            }`}
          >
            {n}
          </button>
        ))}
        <button
          onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
          disabled={currentPage === totalPages}
          className="text-xs px-3 py-1.5 rounded-lg border border-gray-200 text-gray-600 hover:bg-gray-50 disabled:opacity-30 disabled:cursor-not-allowed transition-colors"
        >
          →
        </button>
      </div>

    </div>
  );
}

/** 본문에 [사진N]으로 넣지 않은 사진 — 글 아래에 모아 보여준다 (i: 전체 사진 중 순서, 크게 보기에 쓴다) */
function leftoverImages(body: string, urls: string[]): { url: string; i: number }[] {
  const used = new Set([...body.matchAll(PHOTO_TOKEN)].map((m) => Number(m[1]) - 1));
  return urls.map((url, i) => ({ url, i })).filter(({ i }) => !used.has(i));
}

/** 공지 본문 — [사진N] 자리에 그 사진을 잘리지 않게 넣는다 (없는 번호는 그냥 지운다) */
function AnnouncementBody({ body, imageUrls, onOpen }: { body: string; imageUrls: string[]; onOpen: (i: number) => void }) {
  if (!body.trim()) return null;
  const parts: ({ text: string } | { img: number })[] = [];
  let last = 0;
  for (const m of body.matchAll(PHOTO_TOKEN)) {
    parts.push({ text: body.slice(last, m.index) });
    parts.push({ img: Number(m[1]) - 1 });
    last = m.index! + m[0].length;
  }
  parts.push({ text: body.slice(last) });
  return (
    <div className="space-y-3">
      {parts.map((p, k) => {
        if ("img" in p) {
          const url = imageUrls[p.img];
          if (!url) return null;
          return (
            <button key={k} type="button" onClick={() => onOpen(p.img)} aria-label={`사진 ${p.img + 1} 크게 보기`} className="block w-full py-1 cursor-zoom-in">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={url} alt="" className="block max-w-[min(100%,420px)] max-h-[60vh] mx-auto object-contain rounded-xl border border-gray-100" />
            </button>
          );
        }
        // 사진 앞뒤 줄바꿈 한 개는 사진 칸 간격으로 대신한다
        const text = p.text.replace(/^\n/, "").replace(/\n$/, "");
        return text.trim() ? <BodyText key={k} text={text} /> : null;
      })}
    </div>
  );
}

/** 글 — 한 줄씩. "1. " "- " 같은 목록 줄은 넘어가는 줄을 글자 시작점에 맞춘다 (작성 화면과 같은 모양) */
function BodyText({ text }: { text: string }) {
  return (
    <div className="text-sm text-gray-600 leading-relaxed break-words">
      {text.split("\n").map((line, i) => {
        const m = line.match(LIST_LINE);
        if (m) {
          const w = `${listMarkerWidth(m[1])}em`;
          return (
            <div key={i} className="whitespace-pre-wrap" style={{ paddingLeft: w }}>
              <span className="inline-block whitespace-pre" style={{ width: w, marginLeft: `-${w}` }}>{m[0]}</span>
              {line.slice(m[0].length)}
            </div>
          );
        }
        return <div key={i} className="whitespace-pre-wrap">{line || <br />}</div>;
      })}
    </div>
  );
}
