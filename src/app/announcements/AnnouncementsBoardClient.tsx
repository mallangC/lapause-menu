"use client";

import { useEffect, useRef, useState } from "react";
import ImageViewer from "@/components/ImageViewer";

export interface Announcement {
  id: string;
  created_at: string;
  updated_at: string;
  title: string;
  body: string | null;
  image_urls: string[];
  view_count: number;
}

interface Props {
  announcements: Announcement[];
  canEdit: boolean;
  initialId?: string | null;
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

// 상품 이미지 업로드와 동일한 방식: 긴 변 기준 1200px로 리사이즈 후 webp로 압축
function compressImage(file: File, maxPx = 1200, quality = 0.9): Promise<Blob> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => {
      const scale = Math.min(1, maxPx / Math.max(img.width, img.height));
      const canvas = document.createElement("canvas");
      canvas.width = img.width * scale;
      canvas.height = img.height * scale;
      const ctx = canvas.getContext("2d");
      if (!ctx) { reject(new Error("canvas context 생성 실패")); return; }
      ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
      canvas.toBlob((blob) => blob ? resolve(blob) : reject(new Error("압축 실패")), "image/webp", quality);
    };
    img.onerror = reject;
    img.src = URL.createObjectURL(file);
  });
}

export default function AnnouncementsBoardClient({ announcements, canEdit, initialId = null }: Props) {
  const [items, setItems] = useState<Announcement[]>(announcements);
  const [page, setPage] = useState(1);
  // 크게 보는 사진 번호 (없으면 닫힘)
  const [viewIdx, setViewIdx] = useState<number | null>(null);
  const [selectedId, setSelectedId] = useState<string | null>(initialId);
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
    const onPop = () => { setSelectedId(new URLSearchParams(window.location.search).get("id")); setViewIdx(null); };
    window.addEventListener("popstate", onPop);
    return () => window.removeEventListener("popstate", onPop);
  }, []);
  const [editing, setEditing] = useState<Announcement | null>(null);
  const [creating, setCreating] = useState(false);
  const [title, setTitle] = useState("");
  const [body, setBody] = useState("");
  const [imageUrls, setImageUrls] = useState<string[]>([]);
  const [uploading, setUploading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  // 아직 올리지 않은 사진 — 미리보기 주소(blob:) → 줄인 사진. [저장] 때 올리고 진짜 주소로 바꾼다
  const pendingFiles = useRef(new Map<string, { blob: Blob; name: string }>());
  const dropPending = (url?: string) => {
    for (const u of url ? [url] : [...pendingFiles.current.keys()]) {
      URL.revokeObjectURL(u);
      pendingFiles.current.delete(u);
    }
  };

  const totalPages = Math.max(1, Math.ceil(items.length / PAGE_SIZE));
  const currentPage = Math.min(page, totalPages);
  const paginated = items.slice((currentPage - 1) * PAGE_SIZE, currentPage * PAGE_SIZE);

  const selected = items.find((a) => a.id === selectedId) ?? null;

  useEffect(() => {
    if (!selectedId) return;
    fetch(`/api/announcements/${selectedId}/view`, { method: "POST" }).catch(() => {});
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selectedId]);

  const openCreate = () => {
    setEditing(null);
    setTitle("");
    setBody("");
    setImageUrls([]);
    setError(null);
    setCreating(true);
  };

  const openEdit = (a: Announcement) => {
    setEditing(a);
    setTitle(a.title);
    setBody(a.body ?? "");
    setImageUrls(a.image_urls ?? []);
    setError(null);
    setCreating(true);
  };

  const closeEditor = () => {
    if (saving || uploading) return;
    // 취소하면 올리지 않은 사진은 그냥 버린다 (서버에 남는 것 없음)
    dropPending();
    setCreating(false);
  };

  const handleFiles = async (files: FileList | null) => {
    if (!files?.length) return;
    setUploading(true);
    setError(null);
    try {
      // 고른 사진은 브라우저에만 담아 둔다 (줄인 사진 + 미리보기 주소) — [저장]을 눌러야 올라간다
      // 사진만, 고른 순서대로 (다른 파일은 건너뛴다)
      const images = Array.from(files).filter((f) => f.type.startsWith("image/"));
      const urls = await Promise.all(images.map(async (file) => {
        const compressed = await compressImage(file).catch(() => file);
        const url = URL.createObjectURL(compressed);
        pendingFiles.current.set(url, { blob: compressed, name: `${file.name.split(".")[0]}.webp` });
        return url;
      }));
      setImageUrls((prev) => [...prev, ...urls]);
    } finally {
      setUploading(false);
      if (fileInputRef.current) fileInputRef.current.value = "";
    }
  };

  const removeImage = (url: string) => {
    // 본문의 [사진N] 번호도 맞춘다 — 지운 사진 자리는 빼고, 뒤 사진 번호는 하나씩 당긴다
    const n = imageUrls.indexOf(url) + 1;
    if (n > 0) setBody(body.replace(PHOTO_TOKEN, (m, k: string) => (Number(k) === n ? "" : Number(k) > n ? `[사진${Number(k) - 1}]` : m)));
    setImageUrls((prev) => prev.filter((u) => u !== url));
    if (pendingFiles.current.has(url)) dropPending(url);
  };

  // 사진 순서 바꾸기 — 본문의 [사진N]도 같은 사진을 가리키게 번호를 바꿔 준다
  const moveImage = (from: number, to: number) => {
    if (from === to || to < 0 || to >= imageUrls.length) return;
    const next = [...imageUrls];
    const [moved] = next.splice(from, 1);
    next.splice(to, 0, moved);
    setBody(body.replace(PHOTO_TOKEN, (m, k: string) => {
      const n = next.indexOf(imageUrls[Number(k) - 1]);
      return n < 0 ? m : `[사진${n + 1}]`;
    }));
    setImageUrls(next);
  };

  const handleSave = async () => {
    if (!title.trim()) { setError("제목을 입력해주세요."); return; }
    setSaving(true);
    setError(null);

    try {
      // 1) 아직 안 올린 사진을 올린다 (여러 장 동시에) — 실패하면 저장하지 않는다
      let failed: string | null = null;
      const finalUrls = await Promise.all(imageUrls.map(async (u) => {
        const pending = pendingFiles.current.get(u);
        if (!pending) return u;
        const formData = new FormData();
        formData.append("file", pending.blob, pending.name);
        const res = await fetch("/api/operator/announcements/upload", { method: "POST", body: formData });
        const data = await res.json().catch(() => ({}));
        if (!res.ok || !data.url) { failed = data.error ?? "이미지 업로드 실패"; return u; }
        dropPending(u);
        return data.url as string;
      }));
      // 올라간 사진은 진짜 주소로 바꿔 둔다 (다시 [저장]을 눌러도 또 올리지 않게)
      setImageUrls(finalUrls);
      if (failed) { setError(failed); return; }

      // 2) 공지 저장
      const res = await fetch(
        editing ? `/api/operator/announcements/${editing.id}` : "/api/operator/announcements",
        {
          method: editing ? "PATCH" : "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ title, body, imageUrls: finalUrls }),
        }
      );
      const data = await res.json();
      if (!res.ok) { setError(data.error ?? "저장 중 오류가 발생했습니다."); return; }

      if (editing) {
        setItems((prev) => prev.map((a) => a.id === editing.id ? { ...a, title, body, image_urls: finalUrls, updated_at: new Date().toISOString() } : a));
      } else {
        setItems((prev) => [data, ...prev]);
        setPage(1);
      }
      setCreating(false);
    } catch {
      setError("네트워크 오류가 발생했습니다.");
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (a: Announcement) => {
    if (!confirm(`"${a.title}" 공지를 삭제하시겠습니까?`)) return;
    const res = await fetch(`/api/operator/announcements/${a.id}`, { method: "DELETE" });
    if (res.ok) {
      setItems((prev) => prev.filter((x) => x.id !== a.id));
      if (selectedId === a.id) { setSelectedId(null); window.history.replaceState(null, "", "/announcements"); }
    }
  };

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
                <button onClick={() => openEdit(selected)} className="text-xs text-gray-500 hover:text-gray-800 px-2 py-1 rounded-lg hover:bg-gray-50 transition-colors">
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

        {canEdit && creating && (
          <EditorModal
            editing={editing}
            title={title} setTitle={setTitle}
            body={body} setBody={setBody}
            imageUrls={imageUrls} removeImage={removeImage} moveImage={moveImage}
            uploading={uploading} saving={saving} error={error}
            fileInputRef={fileInputRef}
            onFiles={handleFiles}
            onClose={closeEditor}
            onSave={handleSave}
          />
        )}
      </div>
    );
  }

  // 목록 보기
  return (
    <div className="space-y-4">
      {canEdit && (
        <div className="flex justify-end">
          <button
            onClick={openCreate}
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
            {paginated.length === 0 && (
              <tr>
                <td colSpan={canEdit ? 4 : 3} className="px-5 py-10 text-center text-gray-300 text-sm">등록된 공지사항이 없습니다.</td>
              </tr>
            )}
            {paginated.map((a, i) => (
              <tr
                key={a.id}
                onClick={() => openItem(a.id)}
                className="hover:bg-gray-50 transition-colors cursor-pointer"
              >
                <td className="pl-6 pr-3 py-3.5 text-center text-xs text-gray-400 tabular-nums">{items.length - ((currentPage - 1) * PAGE_SIZE + i)}</td>
                <td className="px-3 py-3.5 text-center font-medium text-gray-900">
                  {a.title}
                  {isNew(a.created_at) && <NewBadge />}
                </td>
                <td className="px-3 py-3.5 text-center text-xs text-gray-400 whitespace-nowrap tabular-nums">{formatDate(a.created_at)}</td>
                {canEdit && <td className="pl-3 pr-6 py-3.5 text-center text-gray-500 whitespace-nowrap tabular-nums">{a.view_count.toLocaleString()}</td>}
              </tr>
            ))}
            {Array.from({ length: Math.max(0, PAGE_SIZE - paginated.length - (paginated.length === 0 ? 1 : 0)) }, (_, i) => (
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

      {canEdit && creating && (
        <EditorModal
          editing={editing}
          title={title} setTitle={setTitle}
          body={body} setBody={setBody}
          imageUrls={imageUrls} removeImage={removeImage} moveImage={moveImage}
          uploading={uploading} saving={saving} error={error}
          fileInputRef={fileInputRef}
          onFiles={handleFiles}
          onClose={closeEditor}
          onSave={handleSave}
        />
      )}
    </div>
  );
}

function EditorModal({
  editing, title, setTitle, body, setBody, imageUrls, removeImage, moveImage,
  uploading, saving, error, fileInputRef, onFiles, onClose, onSave,
}: {
  editing: Announcement | null;
  title: string; setTitle: (v: string) => void;
  body: string; setBody: (v: string) => void;
  imageUrls: string[]; removeImage: (url: string) => void; moveImage: (from: number, to: number) => void;
  uploading: boolean; saving: boolean; error: string | null;
  fileInputRef: React.RefObject<HTMLInputElement | null>;
  onFiles: (files: FileList | null) => void;
  onClose: () => void;
  onSave: () => void;
}) {
  // 본문 커서 자리에 [사진N] 넣기 — 커서가 없으면 맨 끝에, 앞뒤로 줄을 바꿔 사진이 한 줄을 차지하게
  const bodyRef = useRef<HTMLTextAreaElement>(null);
  // 사진 순서 끌어 놓기 (끄는 사진 · 놓을 자리) / 사진 파일을 점선 칸 위로 끌고 왔는지
  const [dragIdx, setDragIdx] = useState<number | null>(null);
  const [overIdx, setOverIdx] = useState<number | null>(null);
  const [fileOver, setFileOver] = useState(false);
  const insertPhoto = (n: number) => {
    const el = bodyRef.current;
    const at = el ? el.selectionStart : body.length;
    const before = body.slice(0, at);
    const after = body.slice(at);
    const token = `${before && !before.endsWith("\n") ? "\n" : ""}[사진${n}]${after.startsWith("\n") ? "" : "\n"}`;
    setBody(before + token + after);
    requestAnimationFrame(() => {
      if (!el) return;
      el.focus();
      el.selectionStart = el.selectionEnd = before.length + token.length;
    });
  };
  return (
    <div className="fixed inset-0 bg-black/40 z-50 flex items-center justify-center p-4">
      <div className="bg-white rounded-2xl w-full max-w-lg p-6 space-y-4 shadow-xl max-h-[85vh] overflow-y-auto">
        <h3 className="text-base font-semibold text-gray-900">{editing ? "공지사항 수정" : "새 공지 작성"}</h3>

        <div>
          <label className="text-xs font-medium text-gray-500 mb-1.5 block">제목</label>
          <input
            type="text"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder="제목을 입력하세요"
            className="w-full text-sm border border-gray-200 rounded-xl px-3 py-2.5 outline-none focus:border-gray-400 placeholder-gray-300"
          />
        </div>

        <div>
          <label className="text-xs font-medium text-gray-500 mb-1.5 block">내용</label>
          <textarea
            ref={bodyRef}
            value={body}
            onChange={(e) => setBody(e.target.value)}
            placeholder="내용을 입력하세요 (이모지 🎉도 그대로 사용 가능합니다)"
            rows={10}
            className="w-full text-sm border border-gray-200 rounded-xl px-3 py-2.5 outline-none focus:border-gray-400 resize-none placeholder-gray-300"
          />
        </div>

        <div>
          <label className="text-xs font-medium text-gray-500 mb-1.5 block">이미지</label>
          {imageUrls.length > 0 && (
            <p className="text-[11px] text-gray-400 mb-2 break-keep">
              본문에서 사진이 들어갈 자리에 커서를 두고 [본문에 넣기]를 누르세요. 본문에 <span className="font-mono">[사진1]</span>처럼 들어가고, 그 자리에 사진이 보여요. 본문에 넣지 않은 사진은 글 아래에 모여요. 사진을 끌어서 놓거나 ‹ › 로 순서를 바꿀 수 있어요.
            </p>
          )}
          {imageUrls.length > 0 && (
            <div className="grid grid-cols-4 gap-2 mb-2">
              {imageUrls.map((url, i) => (
                <div
                  key={url}
                  draggable
                  onDragStart={(e) => { setDragIdx(i); e.dataTransfer.effectAllowed = "move"; }}
                  onDragOver={(e) => { if (dragIdx != null) { e.preventDefault(); setOverIdx(i); } }}
                  onDrop={(e) => { if (dragIdx != null) { e.preventDefault(); e.stopPropagation(); moveImage(dragIdx, i); } setDragIdx(null); setOverIdx(null); }}
                  onDragEnd={() => { setDragIdx(null); setOverIdx(null); }}
                  className={`relative group cursor-grab active:cursor-grabbing rounded-xl ${dragIdx === i ? "opacity-40" : ""} ${overIdx === i && dragIdx !== i ? "ring-2 ring-gray-900" : ""}`}
                >
                  <img src={url} alt="" draggable={false} className="w-full aspect-square object-cover rounded-xl border border-gray-100" />
                  <span className="absolute top-1 left-1 px-1.5 py-0.5 rounded-md bg-black/60 text-white text-[10px] font-medium">사진{i + 1}</span>
                  <button
                    type="button"
                    onClick={() => removeImage(url)}
                    aria-label={`사진${i + 1} 지우기`}
                    className="absolute -top-1.5 -right-1.5 w-5 h-5 bg-gray-900 text-white rounded-full text-xs flex items-center justify-center"
                  >
                    ✕
                  </button>
                  {/* 순서 바꾸기 — 휴대폰처럼 끌어 놓기 어려울 때 */}
                  {imageUrls.length > 1 && (
                    <div className="absolute bottom-1 inset-x-1 flex justify-between">
                      <button type="button" onClick={() => moveImage(i, i - 1)} disabled={i === 0} aria-label="앞으로" className="w-5 h-5 rounded-full bg-white/90 text-gray-700 text-xs leading-none shadow disabled:opacity-0">‹</button>
                      <button type="button" onClick={() => moveImage(i, i + 1)} disabled={i === imageUrls.length - 1} aria-label="뒤로" className="w-5 h-5 rounded-full bg-white/90 text-gray-700 text-xs leading-none shadow disabled:opacity-0">›</button>
                    </div>
                  )}
                  <button
                    type="button"
                    onClick={() => insertPhoto(i + 1)}
                    className={`mt-1 w-full text-[11px] py-1 rounded-lg border ${body.includes(`[사진${i + 1}]`) ? "border-gray-100 text-gray-300" : "border-gray-200 text-gray-600 hover:bg-gray-50"}`}
                  >
                    {body.includes(`[사진${i + 1}]`) ? "본문에 있음" : "본문에 넣기"}
                  </button>
                </div>
              ))}
            </div>
          )}
          <input
            ref={fileInputRef}
            type="file"
            accept="image/*"
            multiple
            onChange={(e) => onFiles(e.target.files)}
            disabled={uploading}
            className="hidden"
          />
          {/* 사진 추가 — 눌러서 고르거나, 사진 파일을 여러 장 끌어다 놓기 (예약 추가의 점선 칸과 같은 모양) */}
          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            onDragOver={(e) => { if (dragIdx == null) { e.preventDefault(); setFileOver(true); } }}
            onDragLeave={() => setFileOver(false)}
            onDrop={(e) => { if (dragIdx != null) return; e.preventDefault(); setFileOver(false); onFiles(e.dataTransfer.files); }}
            disabled={uploading}
            className={`w-full py-5 flex flex-col items-center justify-center gap-1 border-2 border-dashed rounded-xl transition-colors disabled:opacity-50 ${fileOver ? "border-gray-500 bg-gray-50 text-gray-700" : "border-gray-200 text-gray-400 hover:border-gray-400 hover:text-gray-600"}`}
          >
            <svg xmlns="http://www.w3.org/2000/svg" className="w-5 h-5" fill="none" viewBox="0 0 24 24" strokeWidth={1.5} stroke="currentColor">
              <path strokeLinecap="round" strokeLinejoin="round" d="M12 4.5v15m7.5-7.5h-15" />
            </svg>
            <span className="text-sm">{uploading ? "사진 준비 중…" : "이미지 추가"}</span>
            <span className="text-[11px] text-gray-400">눌러서 고르거나 여러 장을 끌어다 놓으세요</span>
          </button>
        </div>

        {error && <p className="text-xs text-red-500 bg-red-50 rounded-lg px-3 py-2">{error}</p>}

        <div className="flex gap-2 pt-1">
          <button
            onClick={onClose}
            className="flex-1 text-sm px-4 py-2.5 rounded-xl border border-gray-200 text-gray-600 hover:bg-gray-50 transition-colors"
          >
            취소
          </button>
          <button
            onClick={onSave}
            disabled={saving || uploading}
            className="flex-1 text-sm px-4 py-2.5 rounded-xl bg-gray-900 text-white font-medium hover:bg-gray-700 transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
          >
            {saving ? "저장 중…" : "저장"}
          </button>
        </div>
      </div>
    </div>
  );
}

// 본문 속 사진 자리 — [사진1], [사진2] … (번호는 이미지 순서, 1부터)
const PHOTO_TOKEN = /\[사진(\d+)\]/g;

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
        return text.trim() ? <p key={k} className="text-sm text-gray-600 whitespace-pre-line leading-relaxed">{text}</p> : null;
      })}
    </div>
  );
}
