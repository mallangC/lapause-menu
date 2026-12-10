"use client";

// 공지 작성·수정 — 공지 보기 화면과 같은 모양 그대로 글을 고치고, 사진을 원하는 자리에 끌어다 놓는다.
// 저장 형식은 예전 그대로(글 + 사진 자리 [사진N]) — 이미 올린 공지·보기 화면은 바꾸지 않는다.
// 이 파일(편집기 도구 포함)은 운영자가 작성 화면을 열 때만 받는다.
import { useEffect, useRef, useState } from "react";
import { useEditor, EditorContent, type Editor } from "@tiptap/react";
import { Extension, type JSONContent } from "@tiptap/core";
import { Plugin } from "@tiptap/pm/state";
import { Decoration, DecorationSet } from "@tiptap/pm/view";
import Document from "@tiptap/extension-document";
import Paragraph from "@tiptap/extension-paragraph";
import Text from "@tiptap/extension-text";
import Image from "@tiptap/extension-image";
import { Dropcursor, Gapcursor, Placeholder, TrailingNode, UndoRedo } from "@tiptap/extensions";
import { ANNOUNCEMENT_CATEGORIES, LIST_LINE, PHOTO_TOKEN, listMarkerWidth, type Announcement, type AnnouncementCategory } from "./announcementShared";

// 상품 이미지 업로드와 동일한 방식: 긴 변 기준 1200px로 리사이즈 후 webp로 압축
function compressImage(file: File, maxPx = 1200, quality = 0.9): Promise<Blob> {
  return new Promise((resolve, reject) => {
    const img = new window.Image();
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

// 저장된 글 → 편집기 문서: 한 줄 = 한 문단, [사진N] = 사진 칸 (사진 앞뒤 줄바꿈 한 개는 사진 칸이 대신한다)
function bodyToDoc(body: string, urls: string[]): JSONContent {
  const content: JSONContent[] = [];
  const pushText = (raw: string, afterImg: boolean, beforeImg: boolean) => {
    let t = raw;
    if (afterImg) t = t.replace(/^\n/, "");
    if (beforeImg) t = t.replace(/\n$/, "");
    if (!t && (afterImg || beforeImg)) return;
    for (const line of t.split("\n")) content.push(line ? { type: "paragraph", content: [{ type: "text", text: line }] } : { type: "paragraph" });
  };
  let last = 0;
  let afterImg = false;
  for (const m of body.matchAll(PHOTO_TOKEN)) {
    pushText(body.slice(last, m.index), afterImg, true);
    const url = urls[Number(m[1]) - 1];
    if (url) content.push({ type: "image", attrs: { src: url } });
    last = m.index! + m[0].length;
    afterImg = true;
  }
  pushText(body.slice(last), afterImg, false);
  if (!content.length) content.push({ type: "paragraph" });
  return { type: "doc", content };
}

// 편집기 문서 → 저장할 글: 문단은 줄바꿈으로 잇고, 사진은 지금 사진 순서의 [사진N]으로
function docToBody(editor: Editor, urls: string[]): string {
  const lines: string[] = [];
  editor.state.doc.forEach((node) => {
    if (node.type.name === "image") {
      const n = urls.indexOf(node.attrs.src as string);
      if (n >= 0) lines.push(`[사진${n + 1}]`);
    } else {
      lines.push(node.textContent);
    }
  });
  return lines.join("\n").trimEnd();
}

// 본문에 들어 있는 사진 주소
function srcsInDoc(editor: Editor): Set<string> {
  const s = new Set<string>();
  editor.state.doc.forEach((node) => { if (node.type.name === "image") s.add(node.attrs.src as string); });
  return s;
}

// 목록 줄 — 보기 화면처럼 번호 뒤 글자 시작점에 맞춰 줄이 넘어가고,
// 엔터를 누르면 다음 번호(2. → 3.)나 같은 기호(-)가 붙는다. 빈 목록 줄에서 엔터·지우기는 기호만 뺀다
const ListLines = Extension.create({
  name: "listLines",
  addProseMirrorPlugins() {
    return [new Plugin({
      props: {
        decorations: (state) => {
          const decos: Decoration[] = [];
          state.doc.forEach((node, offset) => {
            if (node.type.name !== "paragraph") return;
            const m = node.textContent.match(LIST_LINE);
            if (!m) return;
            const w = `${listMarkerWidth(m[1])}em`;
            decos.push(Decoration.node(offset, offset + node.nodeSize, { class: "list-line", style: `padding-left:${w}` }));
            decos.push(Decoration.inline(offset + 1, offset + 1 + m[0].length, { class: "list-marker", style: `width:${w};margin-left:-${w}` }));
          });
          return DecorationSet.create(state.doc, decos);
        },
      },
    })];
  },
  addKeyboardShortcuts() {
    const markerAtCursor = () => {
      const { $from, empty } = this.editor.state.selection;
      if (!empty || $from.parent.type.name !== "paragraph") return null;
      const m = $from.parent.textContent.match(LIST_LINE);
      if (!m || $from.parentOffset < m[0].length) return null;
      return { m, $from, text: $from.parent.textContent };
    };
    return {
      Enter: () => {
        const hit = markerAtCursor();
        if (!hit) return false;
        const { m, $from, text } = hit;
        // 기호만 있는 줄에서 엔터 — 목록을 끝낸다 (기호를 지운다)
        if (!text.slice(m[0].length).trim()) {
          return this.editor.commands.deleteRange({ from: $from.start(), to: $from.start() + text.length });
        }
        const num = m[1].match(/^(\d+)([.)])$/);
        const next = num ? `${Number(num[1]) + 1}${num[2]} ` : `${m[1]} `;
        return this.editor.chain().splitBlock().insertContent(next).run();
      },
      Backspace: () => {
        const hit = markerAtCursor();
        if (!hit || hit.$from.parentOffset !== hit.m[0].length) return false;
        // 기호 바로 뒤에서 지우기 — 기호만 뺀다
        return this.editor.commands.deleteRange({ from: hit.$from.start(), to: hit.$from.start() + hit.m[0].length });
      },
    };
  },
});

const PHOTO_DRAG_TYPE = "application/x-announcement-photo";

interface Props {
  /** 고칠 공지 (없으면 새 공지) */
  editing: Announcement | null;
  onSaved: (saved: Announcement) => void;
  onCancel: () => void;
}

export default function AnnouncementEditor({ editing, onSaved, onCancel }: Props) {
  const [title, setTitle] = useState(editing?.title ?? "");
  const [category, setCategory] = useState<AnnouncementCategory | null>(editing?.category ?? null);
  const [pinned, setPinned] = useState(editing?.pinned ?? false);
  const [imageUrls, setImageUrls] = useState<string[]>(editing?.image_urls ?? []);
  const [usedSrcs, setUsedSrcs] = useState<Set<string>>(new Set());
  const [dirty, setDirty] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  // 사진 순서 끌어 놓기 (끄는 사진 · 놓을 자리) / 사진 파일을 점선 칸 위로 끌고 왔는지
  const [dragIdx, setDragIdx] = useState<number | null>(null);
  const [overIdx, setOverIdx] = useState<number | null>(null);
  const [fileOver, setFileOver] = useState(false);
  // 아직 올리지 않은 사진 — 미리보기 주소(blob:) → 줄인 사진. [저장] 때 올리고 진짜 주소로 바꾼다
  const pendingFiles = useRef(new Map<string, { blob: Blob; name: string }>());
  const dropPending = (url?: string) => {
    for (const u of url ? [url] : [...pendingFiles.current.keys()]) {
      URL.revokeObjectURL(u);
      pendingFiles.current.delete(u);
    }
  };
  // 화면을 떠나면 올리지 않은 사진은 그냥 버린다 (서버에 남는 것 없음)
  // eslint-disable-next-line react-hooks/exhaustive-deps
  useEffect(() => () => dropPending(), []);

  // 고른 사진을 브라우저에만 담아 둔다 (줄인 사진 + 미리보기 주소) — [저장]을 눌러야 올라간다
  const prepareFiles = async (files: FileList | File[] | null): Promise<string[]> => {
    const images = Array.from(files ?? []).filter((f) => f.type.startsWith("image/"));
    if (!images.length) return [];
    setUploading(true);
    setError(null);
    try {
      const urls = await Promise.all(images.map(async (file) => {
        const compressed = await compressImage(file).catch(() => file);
        const url = URL.createObjectURL(compressed);
        pendingFiles.current.set(url, { blob: compressed, name: `${file.name.split(".")[0] || "image"}.webp` });
        return url;
      }));
      setImageUrls((prev) => [...prev, ...urls]);
      setDirty(true);
      return urls;
    } finally {
      setUploading(false);
      if (fileInputRef.current) fileInputRef.current.value = "";
    }
  };

  // 편집기 안 원하는 자리(pos)에 사진 칸 넣기 — 이미 본문에 있는 사진이면 그 자리에서 옮긴다
  const placePhotos = (ed: Editor, srcs: string[], pos?: number) => {
    let at = pos ?? ed.state.selection.to;
    const tr = ed.state.tr;
    // 같은 사진이 이미 본문에 있으면 빼고 (뒤에서부터 지워야 위치가 안 꼬인다)
    const remove: { from: number; to: number }[] = [];
    ed.state.doc.forEach((node, offset) => {
      if (node.type.name === "image" && srcs.includes(node.attrs.src as string)) remove.push({ from: offset, to: offset + node.nodeSize });
    });
    for (const r of remove.reverse()) {
      tr.delete(r.from, r.to);
      if (r.to <= at) at -= r.to - r.from;
      else if (r.from < at) at = r.from;
    }
    const imageType = ed.schema.nodes.image;
    tr.insert(Math.min(at, tr.doc.content.size), srcs.map((src) => imageType.create({ src })));
    ed.view.dispatch(tr.scrollIntoView());
    ed.commands.focus();
  };

  const editor = useEditor({
    immediatelyRender: false,
    extensions: [
      Document, Paragraph, Text, UndoRedo, Gapcursor, TrailingNode, ListLines,
      Dropcursor.configure({ color: "#111827", width: 2 }),
      Image.configure({ inline: false, allowBase64: false }),
      Placeholder.configure({ placeholder: "내용을 입력하세요 (이모지 🎉도 그대로 사용 가능합니다)" }),
    ],
    content: bodyToDoc(editing?.body ?? "", editing?.image_urls ?? []),
    onCreate: ({ editor: ed }) => setUsedSrcs(srcsInDoc(ed)),
    onUpdate: ({ editor: ed }) => { setUsedSrcs(srcsInDoc(ed)); setDirty(true); },
    editorProps: {
      attributes: { "aria-label": "공지 내용" },
      // 아래 사진 목록에서 끌어 온 사진 · 컴퓨터에서 끌어 온 사진 파일을 놓은 자리에 넣는다
      handleDrop: (view, event, _slice, moved) => {
        if (moved) return false; // 본문 안에서 옮기기는 편집기가 알아서
        const dt = event.dataTransfer;
        if (!dt) return false;
        const coords = view.posAtCoords({ left: event.clientX, top: event.clientY });
        const pos = coords ? posBetweenBlocks(view.state.doc, coords.pos) : undefined;
        const photo = dt.getData(PHOTO_DRAG_TYPE);
        if (photo) {
          event.preventDefault();
          if (editorRef.current) placePhotos(editorRef.current, [photo], pos);
          return true;
        }
        if (dt.files?.length) {
          event.preventDefault();
          void prepareFiles(dt.files).then((urls) => { if (urls.length && editorRef.current) placePhotos(editorRef.current, urls, pos); });
          return true;
        }
        return false;
      },
      // 사진을 복사해서 붙여 넣으면 그 자리에
      handlePaste: (_view, event) => {
        const files = Array.from(event.clipboardData?.files ?? []).filter((f) => f.type.startsWith("image/"));
        if (!files.length) return false;
        event.preventDefault();
        void prepareFiles(files).then((urls) => { if (urls.length && editorRef.current) placePhotos(editorRef.current, urls); });
        return true;
      },
    },
  });
  const editorRef = useRef<Editor | null>(null);
  editorRef.current = editor;

  // 새로고침·창 닫기 전에 — 고친 게 있으면 한 번 묻는다
  useEffect(() => {
    if (!dirty) return;
    const onBeforeUnload = (e: BeforeUnloadEvent) => { e.preventDefault(); };
    window.addEventListener("beforeunload", onBeforeUnload);
    return () => window.removeEventListener("beforeunload", onBeforeUnload);
  }, [dirty]);

  const removeImage = (url: string) => {
    // 본문 속 그 사진 칸도 함께 뺀다 (번호는 저장할 때 다시 매긴다)
    if (editor) {
      const tr = editor.state.tr;
      const ranges: { from: number; to: number }[] = [];
      editor.state.doc.forEach((node, offset) => {
        if (node.type.name === "image" && node.attrs.src === url) ranges.push({ from: offset, to: offset + node.nodeSize });
      });
      for (const r of ranges.reverse()) tr.delete(r.from, r.to);
      if (ranges.length) editor.view.dispatch(tr);
    }
    setImageUrls((prev) => prev.filter((u) => u !== url));
    setDirty(true);
    if (pendingFiles.current.has(url)) dropPending(url);
  };

  // 사진 순서 바꾸기 — 본문 속 사진은 주소로 가리키므로 그대로 같은 사진
  const moveImage = (from: number, to: number) => {
    if (from === to || to < 0 || to >= imageUrls.length) return;
    const next = [...imageUrls];
    const [moved] = next.splice(from, 1);
    next.splice(to, 0, moved);
    setImageUrls(next);
    setDirty(true);
  };

  const cancel = () => {
    if (saving || uploading) return;
    if (dirty && !confirm("작성 중인 내용이 저장되지 않아요. 나갈까요?")) return;
    onCancel();
  };

  const handleSave = async () => {
    if (!editor) return;
    if (!title.trim()) { setError("제목을 입력해주세요."); return; }
    setSaving(true);
    setError(null);

    try {
      // 글은 올리기 전 사진 순서로 먼저 만든다 (올린 뒤에도 순서는 같다)
      const body = docToBody(editor, imageUrls);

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
        return data.url as string;
      }));
      // 올라간 사진은 진짜 주소로 바꿔 둔다 (다시 [저장]을 눌러도 또 올리지 않게) — 본문 속 사진 칸도 함께
      const swapped = new Map(imageUrls.map((u, i) => [u, finalUrls[i]] as const).filter(([a, b]) => a !== b));
      if (swapped.size) {
        const tr = editor.state.tr;
        editor.state.doc.forEach((node, offset) => {
          const to = node.type.name === "image" ? swapped.get(node.attrs.src as string) : undefined;
          if (to) tr.setNodeMarkup(offset, undefined, { ...node.attrs, src: to });
        });
        tr.setMeta("addToHistory", false);
        editor.view.dispatch(tr);
        for (const u of swapped.keys()) dropPending(u);
        setImageUrls(finalUrls);
      }
      if (failed) { setError(failed); return; }

      // 2) 공지 저장
      const res = await fetch(
        editing ? `/api/operator/announcements/${editing.id}` : "/api/operator/announcements",
        {
          method: editing ? "PATCH" : "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ title, body, imageUrls: finalUrls, pinned, category }),
        }
      );
      const data = await res.json();
      if (!res.ok) { setError(data.error ?? "저장 중 오류가 발생했습니다."); return; }

      setDirty(false);
      onSaved(editing
        ? { ...editing, title, body, image_urls: finalUrls, pinned, category, updated_at: new Date().toISOString() }
        : { ...data, image_urls: data.image_urls ?? [], pinned, category });
    } catch {
      setError("네트워크 오류가 발생했습니다.");
    } finally {
      setSaving(false);
    }
  };

  const today = new Date();
  const dateStr = editing
    ? editing.created_at.slice(0, 10).replaceAll("-", ".")
    : `${today.getFullYear()}.${String(today.getMonth() + 1).padStart(2, "0")}.${String(today.getDate()).padStart(2, "0")}`;

  return (
    <div className="space-y-4">
      <button
        onClick={cancel}
        className="text-sm text-gray-500 hover:text-gray-800 transition-colors flex items-center gap-1"
      >
        ← {editing ? "공지로 돌아가기" : "목록으로"}
      </button>

      {/* 공지 보기 화면과 같은 칸 — 보이는 그대로 고친다 */}
      <div className="bg-white border border-gray-200 rounded-2xl p-6 space-y-4">
        <div>
          <p className="text-[11px] font-medium text-gold-500 mb-3">{editing ? "공지 수정 중" : "새 공지 작성 중"}</p>
          {/* 분류 · 중요 공지 고정 — 목록에서 제목 앞 [분류], 중요 공지는 맨 위에 */}
          <div className="flex flex-wrap items-center gap-1.5 mb-3">
            {([null, ...ANNOUNCEMENT_CATEGORIES] as const).map((c) => (
              <button
                key={c ?? "none"}
                type="button"
                onClick={() => { setCategory(c); setDirty(true); }}
                aria-pressed={category === c}
                className={`text-xs px-2.5 py-1 rounded-full border transition-colors ${category === c ? "bg-gray-900 border-gray-900 text-white" : "border-gray-200 text-gray-500 hover:bg-gray-50"}`}
              >
                {c ?? "분류 없음"}
              </button>
            ))}
            <span className="w-px h-4 bg-gray-200 mx-1" aria-hidden />
            <label className="flex items-center gap-1.5 text-xs text-gray-600 cursor-pointer select-none">
              <input type="checkbox" checked={pinned} onChange={(e) => { setPinned(e.target.checked); setDirty(true); }} className="accent-gold-500" />
              중요 공지로 맨 위에 고정
            </label>
          </div>
          <input
            type="text"
            value={title}
            onChange={(e) => { setTitle(e.target.value); setDirty(true); }}
            placeholder="제목을 입력하세요"
            aria-label="제목"
            className="w-full text-lg font-semibold text-gray-900 outline-none placeholder-gray-300 bg-transparent"
          />
          <p className="text-xs text-gray-400 mt-1">{dateStr}</p>
        </div>

        <div className="announce-editor border-t border-gray-100 pt-4">
          <EditorContent editor={editor} />
        </div>
      </div>

      {/* 사진 — 본문에 끌어다 놓거나 [본문에 넣기]. 본문에 넣지 않은 사진은 공지에서 글 아래에 모인다 */}
      <div className="bg-white border border-gray-200 rounded-2xl p-5 space-y-3">
        <div className="flex items-baseline justify-between gap-3">
          <h3 className="text-sm font-semibold text-gray-900">사진</h3>
          {imageUrls.length > 0 && <span className="text-[11px] text-gray-400 tabular-nums">{imageUrls.length}장</span>}
        </div>
        {imageUrls.length > 0 && (
          <p className="text-[11px] text-gray-400 break-keep">
            사진을 본문의 원하는 자리로 끌어다 놓거나, 본문에 커서를 두고 [본문에 넣기]를 누르세요. 본문 속 사진도 끌어서 옮길 수 있고, 눌러서 고른 뒤 지우기(⌫)로 뺄 수 있어요. 본문에 넣지 않은 사진은 글 아래에 모여요.
          </p>
        )}
        {imageUrls.length > 0 && (
          <div className="grid grid-cols-3 sm:grid-cols-5 gap-2">
            {imageUrls.map((url, i) => {
              const inBody = usedSrcs.has(url);
              return (
                <div
                  key={url}
                  draggable
                  onDragStart={(e) => {
                    setDragIdx(i);
                    e.dataTransfer.effectAllowed = "copyMove";
                    // 본문으로 끌어 넣을 때 쓰는 값
                    e.dataTransfer.setData(PHOTO_DRAG_TYPE, url);
                  }}
                  onDragOver={(e) => { if (dragIdx != null) { e.preventDefault(); setOverIdx(i); } }}
                  onDrop={(e) => { if (dragIdx != null) { e.preventDefault(); e.stopPropagation(); moveImage(dragIdx, i); } setDragIdx(null); setOverIdx(null); }}
                  onDragEnd={() => { setDragIdx(null); setOverIdx(null); }}
                  className={`relative group cursor-grab active:cursor-grabbing rounded-xl ${dragIdx === i ? "opacity-40" : ""} ${overIdx === i && dragIdx !== i ? "ring-2 ring-gray-900" : ""}`}
                >
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={url} alt="" draggable={false} className="w-full aspect-square object-cover rounded-xl border border-gray-100" />
                  <button
                    type="button"
                    onClick={() => removeImage(url)}
                    aria-label={`사진 ${i + 1} 지우기`}
                    className="absolute -top-1.5 -right-1.5 w-5 h-5 bg-gray-900 text-white rounded-full text-xs flex items-center justify-center"
                  >
                    ✕
                  </button>
                  {/* 순서 바꾸기 — 휴대폰처럼 끌어 놓기 어려울 때 */}
                  {imageUrls.length > 1 && (
                    <div className="absolute top-[calc(50%-0.625rem)] inset-x-1 flex justify-between">
                      <button type="button" onClick={() => moveImage(i, i - 1)} disabled={i === 0} aria-label="앞으로" className="w-5 h-5 rounded-full bg-white/90 text-gray-700 text-xs leading-none shadow disabled:opacity-0">‹</button>
                      <button type="button" onClick={() => moveImage(i, i + 1)} disabled={i === imageUrls.length - 1} aria-label="뒤로" className="w-5 h-5 rounded-full bg-white/90 text-gray-700 text-xs leading-none shadow disabled:opacity-0">›</button>
                    </div>
                  )}
                  <button
                    type="button"
                    onClick={() => { if (editor && !inBody) placePhotos(editor, [url]); }}
                    disabled={inBody}
                    className={`mt-1 w-full text-[11px] py-1 rounded-lg border ${inBody ? "border-gray-100 text-gray-300" : "border-gray-200 text-gray-600 hover:bg-gray-50"}`}
                  >
                    {inBody ? "본문에 있음" : "본문에 넣기"}
                  </button>
                </div>
              );
            })}
          </div>
        )}
        <input
          ref={fileInputRef}
          type="file"
          accept="image/*"
          multiple
          onChange={(e) => void prepareFiles(e.target.files)}
          disabled={uploading}
          className="hidden"
        />
        {/* 사진 추가 — 눌러서 고르거나, 사진 파일을 여러 장 끌어다 놓기 (예약 추가의 점선 칸과 같은 모양) */}
        <button
          type="button"
          onClick={() => fileInputRef.current?.click()}
          onDragOver={(e) => { if (dragIdx == null) { e.preventDefault(); setFileOver(true); } }}
          onDragLeave={() => setFileOver(false)}
          onDrop={(e) => { if (dragIdx != null) return; e.preventDefault(); setFileOver(false); void prepareFiles(e.dataTransfer.files); }}
          disabled={uploading}
          className={`w-full py-5 flex flex-col items-center justify-center gap-1 border-2 border-dashed rounded-xl transition-colors disabled:opacity-50 ${fileOver ? "border-gray-500 bg-gray-50 text-gray-700" : "border-gray-200 text-gray-400 hover:border-gray-400 hover:text-gray-600"}`}
        >
          <svg xmlns="http://www.w3.org/2000/svg" className="w-5 h-5" fill="none" viewBox="0 0 24 24" strokeWidth={1.5} stroke="currentColor">
            <path strokeLinecap="round" strokeLinejoin="round" d="M12 4.5v15m7.5-7.5h-15" />
          </svg>
          <span className="text-sm">{uploading ? "사진 준비 중…" : "이미지 추가"}</span>
          <span className="text-[11px] text-gray-400">눌러서 고르거나 여러 장을 끌어다 놓으세요 (본문에 바로 놓아도 돼요)</span>
        </button>
      </div>

      {error && <p className="text-xs text-red-500 bg-red-50 rounded-lg px-3 py-2">{error}</p>}

      {/* 아래에 붙어 있는 저장 줄 — 글이 길어도 바로 저장 */}
      <div className="sticky bottom-0 -mx-5 px-5 py-3 bg-gray-100/90 backdrop-blur-sm flex gap-2">
        <button
          onClick={cancel}
          className="flex-1 text-sm px-4 py-2.5 rounded-xl border border-gray-200 bg-white text-gray-600 hover:bg-gray-50 transition-colors"
        >
          취소
        </button>
        <button
          onClick={handleSave}
          disabled={saving || uploading || !editor}
          className="flex-1 text-sm px-4 py-2.5 rounded-xl bg-gray-900 text-white font-medium hover:bg-gray-700 transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
        >
          {saving ? "저장 중…" : "저장"}
        </button>
      </div>
    </div>
  );
}

// 놓은 자리를 문단 사이로 맞춘다 — 문단 한가운데 놓으면 그 문단 뒤로 (사진은 한 줄을 차지한다)
// eslint-disable-next-line @typescript-eslint/no-explicit-any
function posBetweenBlocks(doc: any, pos: number): number {
  const $pos = doc.resolve(Math.min(pos, doc.content.size));
  if ($pos.depth === 0) return $pos.pos;
  return $pos.after(1);
}
