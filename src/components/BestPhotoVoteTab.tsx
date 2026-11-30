"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import {
  Award,
  Camera,
  ChevronLeft,
  ChevronRight,
  Heart,
  ImagePlus,
  Pencil,
  Trash2,
  Upload,
  X,
} from "lucide-react";
import { MAX_PHOTOS_PER_POST, PARTICIPANTS } from "@/lib/constants";
import {
  isAcceptedImageFile,
  parseApiJson,
  uploadFilesDirectlyToSupabase,
} from "@/lib/client-upload";
import type { PhotoEntry, PhotoMediaItem } from "@/lib/types";

interface BestPhotoVoteTabProps {
  photos: PhotoEntry[];
  onPhotosUpdated: (photos: PhotoEntry[]) => void;
}

interface PreviewFileItem {
  id: string;
  file: File;
  previewUrl: string;
}

interface LightboxState {
  images: PhotoMediaItem[];
  index: number;
  caption: string;
  authorName: string;
}

const VOTER_ID_KEY = "moim_voter_id";

function getOrCreateVoterId(): string {
  if (typeof window === "undefined") return "";
  let existing = window.localStorage.getItem(VOTER_ID_KEY);
  if (!existing) {
    existing =
      typeof crypto !== "undefined" && typeof crypto.randomUUID === "function"
        ? crypto.randomUUID()
        : `voter-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
    window.localStorage.setItem(VOTER_ID_KEY, existing);
  }
  return existing;
}

function getRankBadgeStyle(rank: number): {
  label: string;
  className: string;
} | null {
  if (rank === 1) {
    return {
      label: "1위",
      className:
        "bg-gradient-to-r from-amber-400 to-yellow-500 text-amber-950 shadow-sm ring-1 ring-amber-300",
    };
  }
  if (rank === 2) {
    return {
      label: "2위",
      className:
        "bg-gradient-to-r from-slate-200 to-slate-300 text-slate-800 shadow-sm ring-1 ring-slate-300",
    };
  }
  if (rank === 3) {
    return {
      label: "3위",
      className:
        "bg-gradient-to-r from-orange-200 to-amber-300 text-amber-950 shadow-sm ring-1 ring-orange-300",
    };
  }
  return null;
}

function getCardImages(photo: PhotoEntry): PhotoMediaItem[] {
  if (photo.images && photo.images.length > 0) return photo.images;
  if (photo.imageUrl) {
    return [{ url: photo.imageUrl, storagePath: photo.storagePath }];
  }
  return [];
}

function makePreviewItem(file: File): PreviewFileItem {
  return {
    id: `${file.name}-${file.size}-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
    file,
    previewUrl: URL.createObjectURL(file),
  };
}

export default function BestPhotoVoteTab({
  photos,
  onPhotosUpdated,
}: BestPhotoVoteTabProps) {
  const [voterId, setVoterId] = useState<string>("");
  const [authorName, setAuthorName] = useState<string>(PARTICIPANTS[0]);
  const [caption, setCaption] = useState<string>("");
  const [selectedFiles, setSelectedFiles] = useState<PreviewFileItem[]>([]);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [likingIds, setLikingIds] = useState<Record<string, boolean>>({});
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  // 수정 모달 상태
  const [editingPhoto, setEditingPhoto] = useState<PhotoEntry | null>(null);
  const [editAuthorName, setEditAuthorName] = useState<string>(PARTICIPANTS[0]);
  const [editCaption, setEditCaption] = useState<string>("");
  const [editKeptImages, setEditKeptImages] = useState<PhotoMediaItem[]>([]);
  const [editNewFiles, setEditNewFiles] = useState<PreviewFileItem[]>([]);
  const [isUpdating, setIsUpdating] = useState(false);
  const [editError, setEditError] = useState<string | null>(null);
  const editFileInputRef = useRef<HTMLInputElement | null>(null);

  // 확대 보기(라이트박스) 상태
  const [lightbox, setLightbox] = useState<LightboxState | null>(null);

  const selectedFilesRef = useRef<PreviewFileItem[]>([]);
  const editNewFilesRef = useRef<PreviewFileItem[]>([]);
  selectedFilesRef.current = selectedFiles;
  editNewFilesRef.current = editNewFiles;

  useEffect(() => {
    setVoterId(getOrCreateVoterId());
    return () => {
      for (const item of selectedFilesRef.current) {
        URL.revokeObjectURL(item.previewUrl);
      }
      for (const item of editNewFilesRef.current) {
        URL.revokeObjectURL(item.previewUrl);
      }
    };
  }, []);

  const sortedPhotos = useMemo(() => {
    return [...photos].sort((a, b) => {
      const diff = b.likedBy.length - a.likedBy.length;
      if (diff !== 0) return diff;
      return new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime();
    });
  }, [photos]);

  const handleFilesAdded = (event: React.ChangeEvent<HTMLInputElement>) => {
    setFormError(null);
    const picked = Array.from(event.target.files ?? []);
    if (fileInputRef.current) {
      fileInputRef.current.value = "";
    }
    if (picked.length === 0) return;

    const imageFiles = picked.filter(isAcceptedImageFile);
    if (imageFiles.length < picked.length) {
      setFormError("이미지 파일(JPG, PNG, WEBP 등)만 업로드할 수 있습니다.");
    }
    if (imageFiles.length === 0) return;

    const remainingSlots = MAX_PHOTOS_PER_POST - selectedFiles.length;
    if (remainingSlots <= 0) {
      setFormError(`사진은 최대 ${MAX_PHOTOS_PER_POST}장까지 등록할 수 있습니다.`);
      return;
    }

    const toAdd = imageFiles.slice(0, remainingSlots).map(makePreviewItem);
    if (imageFiles.length > remainingSlots) {
      setFormError(`최대 ${MAX_PHOTOS_PER_POST}장까지만 선택할 수 있어 일부만 추가되었습니다.`);
    }

    setSelectedFiles((prev) => [...prev, ...toAdd]);
  };

  const removeSelectedFile = (id: string) => {
    setSelectedFiles((prev) => {
      const target = prev.find((item) => item.id === id);
      if (target) URL.revokeObjectURL(target.previewUrl);
      return prev.filter((item) => item.id !== id);
    });
  };

  const clearSelectedFiles = () => {
    for (const item of selectedFiles) {
      URL.revokeObjectURL(item.previewUrl);
    }
    setSelectedFiles([]);
    if (fileInputRef.current) {
      fileInputRef.current.value = "";
    }
  };

  const handleSubmit = async (event: React.FormEvent) => {
    event.preventDefault();
    setFormError(null);

    if (!authorName) {
      setFormError("올린 사람 이름을 선택해 주세요.");
      return;
    }
    if (!caption.trim()) {
      setFormError("짧은 사진 소개글을 입력해 주세요.");
      return;
    }
    if (selectedFiles.length === 0) {
      setFormError("사진 파일을 1장 이상 선택해 주세요.");
      return;
    }

    setIsSubmitting(true);
    try {
      const uploadedItems = await uploadFilesDirectlyToSupabase(
        selectedFiles.map((item) => item.file)
      );

      const response = await fetch("/api/photos", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          authorName,
          caption: caption.trim(),
          items: uploadedItems,
        }),
      });

      const data = await parseApiJson<{
        photos?: PhotoEntry[];
        error?: string;
      }>(response);

      if (!response.ok || !data.photos) {
        setFormError(data.error ?? "사진 등록에 실패했습니다.");
        return;
      }

      onPhotosUpdated(data.photos);
      setCaption("");
      clearSelectedFiles();
    } catch (error) {
      const detail = error instanceof Error ? error.message : String(error);
      setFormError(`업로드 중 오류가 발생했습니다. (${detail})`);
    } finally {
      setIsSubmitting(false);
    }
  };

  const openEditModal = (photo: PhotoEntry) => {
    setConfirmDeleteId(null);
    setEditingPhoto(photo);
    setEditAuthorName(photo.authorName);
    setEditCaption(photo.caption);
    setEditKeptImages(getCardImages(photo));
    for (const item of editNewFiles) {
      URL.revokeObjectURL(item.previewUrl);
    }
    setEditNewFiles([]);
    setEditError(null);
  };

  const closeEditModal = () => {
    if (isUpdating) return;
    for (const item of editNewFiles) {
      URL.revokeObjectURL(item.previewUrl);
    }
    setEditNewFiles([]);
    setEditingPhoto(null);
    setEditError(null);
  };

  const handleEditAddFiles = (event: React.ChangeEvent<HTMLInputElement>) => {
    setEditError(null);
    const picked = Array.from(event.target.files ?? []);
    if (editFileInputRef.current) {
      editFileInputRef.current.value = "";
    }
    if (picked.length === 0) return;

    const imageFiles = picked.filter(isAcceptedImageFile);
    if (imageFiles.length < picked.length) {
      setEditError("이미지 파일(JPG, PNG, WEBP 등)만 추가할 수 있습니다.");
    }
    if (imageFiles.length === 0) return;

    const currentTotal = editKeptImages.length + editNewFiles.length;
    const remainingSlots = MAX_PHOTOS_PER_POST - currentTotal;
    if (remainingSlots <= 0) {
      setEditError(`한 게시글에 최대 ${MAX_PHOTOS_PER_POST}장까지 등록할 수 있습니다.`);
      return;
    }

    const toAdd = imageFiles.slice(0, remainingSlots).map(makePreviewItem);
    setEditNewFiles((prev) => [...prev, ...toAdd]);
  };

  const removeKeptImage = (storagePathOrUrl: string) => {
    if (editKeptImages.length + editNewFiles.length <= 1) {
      setEditError("최소 1장 이상의 사진이 남아 있어야 합니다.");
      return;
    }
    setEditError(null);
    setEditKeptImages((prev) =>
      prev.filter(
        (img) => (img.storagePath || img.url) !== storagePathOrUrl
      )
    );
  };

  const removeEditNewFile = (id: string) => {
    if (editKeptImages.length + editNewFiles.length <= 1) {
      setEditError("최소 1장 이상의 사진이 남아 있어야 합니다.");
      return;
    }
    setEditError(null);
    setEditNewFiles((prev) => {
      const target = prev.find((item) => item.id === id);
      if (target) URL.revokeObjectURL(target.previewUrl);
      return prev.filter((item) => item.id !== id);
    });
  };

  const handleSaveEdit = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!editingPhoto) return;
    setEditError(null);

    if (!editCaption.trim()) {
      setEditError("짧은 사진 소개글을 입력해 주세요.");
      return;
    }

    if (editKeptImages.length + editNewFiles.length === 0) {
      setEditError("최소 1장 이상의 사진이 필요합니다.");
      return;
    }

    setIsUpdating(true);
    try {
      const newItems =
        editNewFiles.length > 0
          ? await uploadFilesDirectlyToSupabase(
              editNewFiles.map((item) => item.file)
            )
          : [];

      const response = await fetch(`/api/photos/${editingPhoto.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          authorName: editAuthorName,
          caption: editCaption.trim(),
          keptStoragePaths: editKeptImages.map(
            (img) => img.storagePath || img.url
          ),
          newItems,
        }),
      });

      const data = await parseApiJson<{
        photos?: PhotoEntry[];
        error?: string;
      }>(response);

      if (!response.ok || !data.photos) {
        setEditError(data.error ?? "사진글 수정에 실패했습니다.");
        return;
      }

      onPhotosUpdated(data.photos);
      for (const item of editNewFiles) {
        URL.revokeObjectURL(item.previewUrl);
      }
      setEditNewFiles([]);
      setEditingPhoto(null);
    } catch (error) {
      const detail = error instanceof Error ? error.message : String(error);
      setEditError(`수정 중 오류가 발생했습니다. (${detail})`);
    } finally {
      setIsUpdating(false);
    }
  };

  const handleToggleLike = async (photoId: string) => {
    const activeVoterId = voterId || getOrCreateVoterId();
    if (!activeVoterId || likingIds[photoId]) return;

    setLikingIds((prev) => ({ ...prev, [photoId]: true }));

    try {
      const response = await fetch(`/api/photos/${photoId}/like`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ voterId: activeVoterId }),
      });

      const data = (await response.json()) as {
        id?: string;
        likedBy?: string[];
      };

      if (response.ok && data.id && Array.isArray(data.likedBy)) {
        const nextPhotos = photos.map((photo) =>
          photo.id === photoId ? { ...photo, likedBy: data.likedBy! } : photo
        );
        onPhotosUpdated(nextPhotos);
      }
    } finally {
      setLikingIds((prev) => ({ ...prev, [photoId]: false }));
    }
  };

  const handleDeletePhoto = async (photoId: string) => {
    try {
      const response = await fetch(`/api/photos/${photoId}`, {
        method: "DELETE",
      });
      if (response.ok) {
        onPhotosUpdated(photos.filter((photo) => photo.id !== photoId));
        setConfirmDeleteId(null);
      }
    } catch {
      setConfirmDeleteId(null);
    }
  };

  return (
    <div className="space-y-6">
      {/* 사진 등록 영역 */}
      <section className="rounded-2xl border border-[#E3D9C8] bg-[#FFFDF8] p-4 shadow-sm sm:p-5">
        <div className="mb-4 flex items-center gap-2">
          <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-[#E8F1EB] text-[#2F5D46]">
            <Camera className="h-4 w-4" />
          </span>
          <div>
            <h2 className="text-base font-bold text-[#2C2822]">
              베스트사진 등록하기
            </h2>
            <p className="text-xs text-[#73695D]">
              여러 장의 사진을 한 번에 올려 투표를 받을 수 있어요
            </p>
          </div>
        </div>

        <form onSubmit={handleSubmit} className="space-y-3.5">
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <div className="sm:col-span-1">
              <label
                htmlFor="photo-author"
                className="mb-1 block text-xs font-semibold text-[#5D5449]"
              >
                이름 선택
              </label>
              <select
                id="photo-author"
                value={authorName}
                onChange={(e) => setAuthorName(e.target.value)}
                className="w-full rounded-xl border border-[#DDD2C0] bg-white px-3 py-2.5 text-sm font-medium text-[#2C2822] focus:border-[#2F5D46] focus:outline-none"
              >
                {PARTICIPANTS.map((name, idx) => (
                  <option key={name} value={name}>
                    {idx + 1}. {name}
                  </option>
                ))}
              </select>
            </div>

            <div className="sm:col-span-2">
              <div className="mb-1 flex items-center justify-between">
                <label
                  htmlFor="photo-caption"
                  className="block text-xs font-semibold text-[#5D5449]"
                >
                  짧은 사진 소개글
                </label>
                <span className="text-[11px] text-[#9A8F80]">
                  {caption.length}/120
                </span>
              </div>
              <input
                id="photo-caption"
                type="text"
                maxLength={120}
                value={caption}
                onChange={(e) => setCaption(e.target.value)}
                placeholder="예: 다 같이 웃었던 오후 티타임!"
                className="w-full rounded-xl border border-[#DDD2C0] bg-white px-3 py-2.5 text-sm text-[#2C2822] placeholder:text-[#B4A999] focus:border-[#2F5D46] focus:outline-none"
              />
            </div>
          </div>

          {/* 다중 사진 업로드 + 미리보기 */}
          <div>
            <div className="mb-1 flex items-center justify-between">
              <label className="block text-xs font-semibold text-[#5D5449]">
                사진 파일 업로드 (여러 장 선택 가능)
              </label>
              {selectedFiles.length > 0 && (
                <span className="text-[11px] font-semibold text-[#2F5D46]">
                  {selectedFiles.length}/{MAX_PHOTOS_PER_POST}장 선택됨
                </span>
              )}
            </div>

            <input
              ref={fileInputRef}
              id="photo-file-input"
              type="file"
              accept="image/*"
              multiple
              onChange={handleFilesAdded}
              className="hidden"
            />

            {selectedFiles.length > 0 ? (
              <div className="rounded-2xl border border-[#D8CEBC] bg-[#F6F1E7] p-3">
                <div className="grid grid-cols-3 gap-2">
                  {selectedFiles.map((item, idx) => (
                    <div
                      key={item.id}
                      className="group relative aspect-square overflow-hidden rounded-xl border border-[#DFD5C5] bg-white"
                    >
                      <img
                        src={item.previewUrl}
                        alt={`미리보기 ${idx + 1}`}
                        className="h-full w-full object-cover"
                      />
                      <button
                        type="button"
                        onClick={() => removeSelectedFile(item.id)}
                        aria-label="선택한 사진 제거"
                        className="absolute top-1.5 right-1.5 flex h-6 w-6 items-center justify-center rounded-full bg-black/60 text-white hover:bg-black/80"
                      >
                        <X className="h-3.5 w-3.5" />
                      </button>
                      <span className="absolute bottom-1 left-1 rounded bg-black/55 px-1.5 py-0.5 text-[10px] font-semibold text-white">
                        {idx + 1}
                      </span>
                    </div>
                  ))}

                  {selectedFiles.length < MAX_PHOTOS_PER_POST && (
                    <button
                      type="button"
                      onClick={() => fileInputRef.current?.click()}
                      className="flex aspect-square flex-col items-center justify-center gap-1 rounded-xl border-2 border-dashed border-[#CFC4B0] bg-[#FAF7F0] text-[#5D5449] transition-colors hover:border-[#2F5D46] hover:bg-[#EBF2EC] hover:text-[#2F5D46]"
                    >
                      <ImagePlus className="h-5 w-5" />
                      <span className="text-[11px] font-semibold">사진 추가</span>
                    </button>
                  )}
                </div>

                <div className="mt-2.5 flex items-center justify-between border-t border-[#E3D9C8] pt-2">
                  <span className="text-xs text-[#6E6458]">
                    총 {selectedFiles.length}장 업로드 예정
                  </span>
                  <button
                    type="button"
                    onClick={clearSelectedFiles}
                    className="rounded-lg bg-[#EAE2D3] px-2.5 py-1 text-xs font-semibold text-[#5D5449] hover:bg-[#DFD5C3]"
                  >
                    전체 비우기
                  </button>
                </div>
              </div>
            ) : (
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="flex w-full flex-col items-center justify-center gap-2 rounded-2xl border-2 border-dashed border-[#D6CBB8] bg-[#FAF6EE] px-4 py-7 text-center transition-colors hover:border-[#2F5D46] hover:bg-[#F1F6F2]"
              >
                <span className="flex h-10 w-10 items-center justify-center rounded-full bg-[#E8F1EB] text-[#2F5D46]">
                  <ImagePlus className="h-5 w-5" />
                </span>
                <div>
                  <p className="text-sm font-semibold text-[#2C2822]">
                    눌러서 사진 선택하기 (여러 장 가능)
                  </p>
                  <p className="mt-0.5 text-xs text-[#8A7F71]">
                    JPG, PNG, WEBP, GIF (1장당 최대 10MB, 최대 {MAX_PHOTOS_PER_POST}장)
                  </p>
                </div>
              </button>
            )}
          </div>

          {formError && (
            <p className="rounded-xl bg-red-50 px-3 py-2 text-xs font-medium text-red-600">
              {formError}
            </p>
          )}

          <button
            type="submit"
            disabled={isSubmitting}
            className="flex w-full items-center justify-center gap-2 rounded-xl bg-[#2F5D46] py-3 text-sm font-bold text-[#FAF7F0] shadow-sm transition-colors hover:bg-[#254A38] disabled:opacity-60"
          >
            <Upload className="h-4 w-4" />
            {isSubmitting
              ? "사진 등록 중..."
              : selectedFiles.length > 1
              ? `사진 ${selectedFiles.length}장 등록하기`
              : "사진 등록하기"}
          </button>
        </form>
      </section>

      {/* 사진 목록 및 순위 표시 */}
      <section className="space-y-3">
        <div className="flex items-center justify-between px-1">
          <div className="flex items-center gap-1.5">
            <Award className="h-4 w-4 text-[#2F5D46]" />
            <h2 className="text-base font-bold text-[#2C2822]">
              베스트사진 실시간 순위
            </h2>
          </div>
          <span className="rounded-full bg-[#EFE9DC] px-2.5 py-0.5 text-xs font-semibold text-[#5D5449]">
            총 {sortedPhotos.length}건
          </span>
        </div>

        {sortedPhotos.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-[#DDD2C0] bg-[#FFFDF8] px-4 py-12 text-center">
            <p className="text-sm font-semibold text-[#5D5449]">
              아직 등록된 사진이 없습니다.
            </p>
            <p className="mt-1 text-xs text-[#8D8273]">
              위에서 첫 번째 베스트사진 후보를 올려보세요!
            </p>
          </div>
        ) : (
          <div className="grid grid-cols-1 gap-4">
            {sortedPhotos.map((photo, index) => {
              const rank = index + 1;
              const rankBadge = getRankBadgeStyle(rank);
              const likesCount = photo.likedBy.length;
              const isLiked = voterId ? photo.likedBy.includes(voterId) : false;
              const cardImages = getCardImages(photo);
              const isOddMulti =
                cardImages.length >= 3 && cardImages.length % 2 === 1;

              return (
                <article
                  key={photo.id}
                  className={`overflow-hidden rounded-2xl border bg-[#FFFDF8] shadow-sm transition-all ${
                    rank === 1
                      ? "border-amber-300 ring-1 ring-amber-200/70"
                      : "border-[#E3D9C8]"
                  }`}
                >
                  <div className="relative bg-[#F2ECE0]">
                    {cardImages.length <= 1 ? (
                      <button
                        type="button"
                        onClick={() =>
                          cardImages[0] &&
                          setLightbox({
                            images: cardImages,
                            index: 0,
                            caption: photo.caption,
                            authorName: photo.authorName,
                          })
                        }
                        className="block w-full"
                      >
                        <img
                          src={cardImages[0]?.url ?? photo.imageUrl}
                          alt={`${photo.authorName}님의 사진 - ${photo.caption}`}
                          className="max-h-96 w-full object-cover"
                        />
                      </button>
                    ) : (
                      <div className="grid grid-cols-2 gap-1 bg-[#E7DEC9]">
                        {cardImages.map((img, imgIdx) => {
                          const spanFull = isOddMulti && imgIdx === 0;
                          return (
                            <button
                              key={`${photo.id}-${imgIdx}`}
                              type="button"
                              onClick={() =>
                                setLightbox({
                                  images: cardImages,
                                  index: imgIdx,
                                  caption: photo.caption,
                                  authorName: photo.authorName,
                                })
                              }
                              className={`relative overflow-hidden bg-[#F2ECE0] ${
                                spanFull
                                  ? "col-span-2 aspect-[16/10]"
                                  : "aspect-square"
                              }`}
                            >
                              <img
                                src={img.url}
                                alt={`${photo.authorName}님의 사진 ${imgIdx + 1}`}
                                className="h-full w-full object-cover transition-transform hover:scale-[1.02]"
                              />
                            </button>
                          );
                        })}
                      </div>
                    )}

                    {rankBadge && (
                      <div
                        className={`pointer-events-none absolute top-3 left-3 inline-flex items-center gap-1 rounded-full px-3 py-1 text-xs font-extrabold ${rankBadge.className}`}
                      >
                        <Award className="h-3.5 w-3.5" />
                        {rankBadge.label}
                      </div>
                    )}

                    {cardImages.length > 1 && (
                      <div className="pointer-events-none absolute top-3 right-3 rounded-full bg-black/55 px-2.5 py-1 text-[11px] font-bold text-white backdrop-blur-[2px]">
                        사진 {cardImages.length}장
                      </div>
                    )}
                  </div>

                  <div className="p-4">
                    <div className="flex items-start justify-between gap-3">
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-2">
                          <span className="rounded-full bg-[#E8F1EB] px-2.5 py-0.5 text-xs font-bold text-[#2F5D46]">
                            {photo.authorName}
                          </span>
                          {!rankBadge && (
                            <span className="text-xs font-medium text-[#9A8F80]">
                              {rank}위
                            </span>
                          )}
                        </div>
                        <p className="mt-2 break-words text-sm font-medium leading-relaxed text-[#2C2822]">
                          {photo.caption}
                        </p>
                      </div>

                      {/* 좋아요(♥) 토글 버튼 */}
                      <button
                        type="button"
                        onClick={() => handleToggleLike(photo.id)}
                        disabled={Boolean(likingIds[photo.id])}
                        aria-pressed={isLiked}
                        aria-label={`좋아요 ${likesCount}개`}
                        className={`flex shrink-0 items-center gap-1.5 rounded-full border px-3.5 py-2 text-sm font-bold transition-all active:scale-95 ${
                          isLiked
                            ? "border-rose-300 bg-rose-50 text-rose-600 shadow-xs"
                            : "border-[#DDD2C0] bg-white text-[#5D5449] hover:border-rose-200 hover:bg-rose-50/40 hover:text-rose-500"
                        }`}
                      >
                        <Heart
                          className={`h-4 w-4 transition-transform ${
                            isLiked
                              ? "scale-110 fill-rose-500 text-rose-500"
                              : ""
                          }`}
                        />
                        <span className="tabular-nums">{likesCount}</span>
                      </button>
                    </div>

                    <div className="mt-3 flex items-center justify-end gap-3 border-t border-[#F1EAE0] pt-2.5">
                      <button
                        type="button"
                        onClick={() => openEditModal(photo)}
                        className="inline-flex items-center gap-1 text-xs font-semibold text-[#5E6D61] hover:text-[#2F5D46]"
                      >
                        <Pencil className="h-3.5 w-3.5" />
                        수정
                      </button>

                      {confirmDeleteId === photo.id ? (
                        <div className="flex items-center gap-1.5 text-xs">
                          <span className="text-[#73695D]">삭제할까요?</span>
                          <button
                            type="button"
                            onClick={() => handleDeletePhoto(photo.id)}
                            className="rounded-md bg-red-500 px-2 py-1 font-semibold text-white hover:bg-red-600"
                          >
                            삭제
                          </button>
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteId(null)}
                            className="rounded-md bg-[#EFE9DC] px-2 py-1 font-semibold text-[#5D5449]"
                          >
                            취소
                          </button>
                        </div>
                      ) : (
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteId(photo.id)}
                          className="inline-flex items-center gap-1 text-xs font-medium text-[#A39889] hover:text-red-500"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                          삭제
                        </button>
                      )}
                    </div>
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </section>

      {/* 사진글 수정 모달 */}
      {editingPhoto && (
        <div
          className="fixed inset-0 z-50 flex items-end justify-center bg-black/45 p-0 backdrop-blur-[1px] sm:items-center sm:p-4"
          onClick={closeEditModal}
        >
          <div
            className="max-h-[90vh] w-full max-w-md overflow-y-auto rounded-t-3xl border border-[#E3D9C8] bg-[#FAF7F0] p-5 shadow-xl sm:rounded-3xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="mb-4 flex items-center justify-between">
              <div>
                <span className="text-xs font-semibold text-[#2F5D46]">
                  베스트사진 수정
                </span>
                <h3 className="text-lg font-bold text-[#2C2822]">
                  사진글 및 사진 편집
                </h3>
              </div>
              <button
                type="button"
                onClick={closeEditModal}
                aria-label="닫기"
                className="flex h-8 w-8 items-center justify-center rounded-full bg-[#EDE6D8] text-[#5D5449] hover:bg-[#E2D8C6]"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <form onSubmit={handleSaveEdit} className="space-y-4">
              <div>
                <label
                  htmlFor="edit-photo-author"
                  className="mb-1 block text-xs font-semibold text-[#5D5449]"
                >
                  올린 사람
                </label>
                <select
                  id="edit-photo-author"
                  value={editAuthorName}
                  onChange={(e) => setEditAuthorName(e.target.value)}
                  className="w-full rounded-xl border border-[#DDD2C0] bg-white px-3 py-2.5 text-sm font-medium text-[#2C2822] focus:border-[#2F5D46] focus:outline-none"
                >
                  {PARTICIPANTS.map((name, idx) => (
                    <option key={name} value={name}>
                      {idx + 1}. {name}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <div className="mb-1 flex items-center justify-between">
                  <label
                    htmlFor="edit-photo-caption"
                    className="block text-xs font-semibold text-[#5D5449]"
                  >
                    사진 소개글
                  </label>
                  <span className="text-[11px] text-[#9A8F80]">
                    {editCaption.length}/120
                  </span>
                </div>
                <input
                  id="edit-photo-caption"
                  type="text"
                  maxLength={120}
                  value={editCaption}
                  onChange={(e) => setEditCaption(e.target.value)}
                  className="w-full rounded-xl border border-[#DDD2C0] bg-white px-3 py-2.5 text-sm text-[#2C2822] focus:border-[#2F5D46] focus:outline-none"
                />
              </div>

              <div>
                <div className="mb-1.5 flex items-center justify-between">
                  <span className="text-xs font-semibold text-[#5D5449]">
                    등록된 사진 (추가/삭제 가능)
                  </span>
                  <span className="text-[11px] font-semibold text-[#2F5D46]">
                    {editKeptImages.length + editNewFiles.length}/{MAX_PHOTOS_PER_POST}장
                  </span>
                </div>

                <input
                  ref={editFileInputRef}
                  type="file"
                  accept="image/*"
                  multiple
                  onChange={handleEditAddFiles}
                  className="hidden"
                />

                <div className="grid grid-cols-3 gap-2 rounded-2xl border border-[#DFD5C5] bg-[#F3EDE2] p-2.5">
                  {editKeptImages.map((img, idx) => {
                    const key = img.storagePath || img.url;
                    return (
                      <div
                        key={key}
                        className="relative aspect-square overflow-hidden rounded-xl border border-[#DDD2C0] bg-white"
                      >
                        <img
                          src={img.url}
                          alt={`기존 사진 ${idx + 1}`}
                          className="h-full w-full object-cover"
                        />
                        <button
                          type="button"
                          onClick={() => removeKeptImage(key)}
                          aria-label="기존 사진 삭제"
                          className="absolute top-1 right-1 flex h-6 w-6 items-center justify-center rounded-full bg-black/60 text-white hover:bg-red-600"
                        >
                          <X className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    );
                  })}

                  {editNewFiles.map((item, idx) => (
                    <div
                      key={item.id}
                      className="relative aspect-square overflow-hidden rounded-xl border-2 border-[#2F5D46] bg-white"
                    >
                      <img
                        src={item.previewUrl}
                        alt={`새 사진 ${idx + 1}`}
                        className="h-full w-full object-cover"
                      />
                      <span className="absolute bottom-1 left-1 rounded bg-[#2F5D46] px-1.5 py-0.5 text-[10px] font-bold text-white">
                        새 사진
                      </span>
                      <button
                        type="button"
                        onClick={() => removeEditNewFile(item.id)}
                        aria-label="새 사진 삭제"
                        className="absolute top-1 right-1 flex h-6 w-6 items-center justify-center rounded-full bg-black/60 text-white hover:bg-red-600"
                      >
                        <X className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  ))}

                  {editKeptImages.length + editNewFiles.length <
                    MAX_PHOTOS_PER_POST && (
                    <button
                      type="button"
                      onClick={() => editFileInputRef.current?.click()}
                      className="flex aspect-square flex-col items-center justify-center gap-1 rounded-xl border-2 border-dashed border-[#CFC4B0] bg-[#FAF7F0] text-[#5D5449] hover:border-[#2F5D46] hover:bg-[#EBF2EC] hover:text-[#2F5D46]"
                    >
                      <ImagePlus className="h-5 w-5" />
                      <span className="text-[11px] font-semibold">사진 추가</span>
                    </button>
                  )}
                </div>
              </div>

              {editError && (
                <p className="rounded-xl bg-red-50 px-3 py-2 text-xs font-medium text-red-600">
                  {editError}
                </p>
              )}

              <div className="flex gap-2.5 pt-1">
                <button
                  type="button"
                  onClick={closeEditModal}
                  disabled={isUpdating}
                  className="flex-1 rounded-xl border border-[#DDD2C0] bg-white py-3 text-sm font-semibold text-[#5D5449] hover:bg-[#F2ECE0]"
                >
                  취소
                </button>
                <button
                  type="submit"
                  disabled={isUpdating}
                  className="flex-1 rounded-xl bg-[#2F5D46] py-3 text-sm font-bold text-[#FAF7F0] shadow-sm hover:bg-[#264C39] disabled:opacity-60"
                >
                  {isUpdating ? "저장 중..." : "수정 완료"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* 사진 전체 보기 라이트박스 */}
      {lightbox && (
        <div
          className="fixed inset-0 z-50 flex flex-col items-center justify-center bg-black/85 p-4"
          onClick={() => setLightbox(null)}
        >
          <div
            className="relative flex w-full max-w-2xl flex-col items-center"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="mb-3 flex w-full items-center justify-between text-white">
              <div className="min-w-0">
                <span className="text-xs font-bold text-emerald-300">
                  {lightbox.authorName}
                </span>
                <p className="truncate text-sm font-medium">{lightbox.caption}</p>
              </div>
              <button
                type="button"
                onClick={() => setLightbox(null)}
                aria-label="닫기"
                className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-white/15 text-white hover:bg-white/25"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="relative flex w-full items-center justify-center">
              <img
                src={lightbox.images[lightbox.index]?.url}
                alt={`${lightbox.authorName}님의 사진`}
                className="max-h-[75vh] w-auto rounded-2xl object-contain"
              />

              {lightbox.images.length > 1 && (
                <>
                  <button
                    type="button"
                    onClick={() =>
                      setLightbox((prev) =>
                        prev
                          ? {
                              ...prev,
                              index:
                                (prev.index - 1 + prev.images.length) %
                                prev.images.length,
                            }
                          : null
                      )
                    }
                    aria-label="이전 사진"
                    className="absolute left-2 flex h-10 w-10 items-center justify-center rounded-full bg-black/55 text-white hover:bg-black/80"
                  >
                    <ChevronLeft className="h-5 w-5" />
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      setLightbox((prev) =>
                        prev
                          ? {
                              ...prev,
                              index: (prev.index + 1) % prev.images.length,
                            }
                          : null
                      )
                    }
                    aria-label="다음 사진"
                    className="absolute right-2 flex h-10 w-10 items-center justify-center rounded-full bg-black/55 text-white hover:bg-black/80"
                  >
                    <ChevronRight className="h-5 w-5" />
                  </button>
                </>
              )}
            </div>

            {lightbox.images.length > 1 && (
              <p className="mt-3 text-xs font-semibold text-white/80">
                {lightbox.index + 1} / {lightbox.images.length}
              </p>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
