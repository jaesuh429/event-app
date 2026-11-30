"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import {
  Award,
  Camera,
  Heart,
  ImagePlus,
  Trash2,
  Upload,
  X,
} from "lucide-react";
import { PARTICIPANTS } from "@/lib/constants";
import type { PhotoEntry } from "@/lib/types";

interface BestPhotoVoteTabProps {
  photos: PhotoEntry[];
  onPhotosUpdated: (photos: PhotoEntry[]) => void;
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

export default function BestPhotoVoteTab({
  photos,
  onPhotosUpdated,
}: BestPhotoVoteTabProps) {
  const [voterId, setVoterId] = useState<string>("");
  const [authorName, setAuthorName] = useState<string>(PARTICIPANTS[0]);
  const [caption, setCaption] = useState<string>("");
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [likingIds, setLikingIds] = useState<Record<string, boolean>>({});
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    setVoterId(getOrCreateVoterId());
  }, []);

  useEffect(() => {
    return () => {
      if (previewUrl) URL.revokeObjectURL(previewUrl);
    };
  }, [previewUrl]);

  const sortedPhotos = useMemo(() => {
    return [...photos].sort((a, b) => {
      const diff = b.likedBy.length - a.likedBy.length;
      if (diff !== 0) return diff;
      return new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime();
    });
  }, [photos]);

  const handleFileChange = (event: React.ChangeEvent<HTMLInputElement>) => {
    setFormError(null);
    const file = event.target.files?.[0] ?? null;
    if (previewUrl) {
      URL.revokeObjectURL(previewUrl);
    }

    if (!file) {
      setSelectedFile(null);
      setPreviewUrl(null);
      return;
    }

    if (!file.type.startsWith("image/")) {
      setFormError("이미지 파일(JPG, PNG, WEBP 등)만 업로드할 수 있습니다.");
      setSelectedFile(null);
      setPreviewUrl(null);
      return;
    }

    setSelectedFile(file);
    setPreviewUrl(URL.createObjectURL(file));
  };

  const clearSelectedFile = () => {
    if (previewUrl) {
      URL.revokeObjectURL(previewUrl);
    }
    setSelectedFile(null);
    setPreviewUrl(null);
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
    if (!selectedFile) {
      setFormError("사진 파일을 선택해 주세요.");
      return;
    }

    setIsSubmitting(true);
    try {
      const formData = new FormData();
      formData.append("authorName", authorName);
      formData.append("caption", caption.trim());
      formData.append("file", selectedFile);

      const response = await fetch("/api/photos", {
        method: "POST",
        body: formData,
      });

      const data = (await response.json()) as {
        photos?: PhotoEntry[];
        error?: string;
      };

      if (!response.ok || !data.photos) {
        setFormError(data.error ?? "사진 등록에 실패했습니다.");
        return;
      }

      onPhotosUpdated(data.photos);
      setCaption("");
      clearSelectedFile();
    } catch {
      setFormError("업로드 중 네트워크 오류가 발생했습니다.");
    } finally {
      setIsSubmitting(false);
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
              모임의 즐거운 순간을 올려 투표를 받아보세요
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

          {/* 사진 업로드 + 미리보기 */}
          <div>
            <label className="mb-1 block text-xs font-semibold text-[#5D5449]">
              사진 파일 업로드
            </label>
            <input
              ref={fileInputRef}
              id="photo-file-input"
              type="file"
              accept="image/*"
              onChange={handleFileChange}
              className="hidden"
            />

            {previewUrl ? (
              <div className="relative overflow-hidden rounded-2xl border border-[#D8CEBC] bg-[#F4EFE4]">
                <img
                  src={previewUrl}
                  alt="업로드 미리보기"
                  className="max-h-72 w-full object-contain"
                />
                <div className="flex items-center justify-between border-t border-[#E3D9C8] bg-[#FAF7F0] px-3 py-2">
                  <span className="truncate text-xs font-medium text-[#5D5449]">
                    {selectedFile?.name}
                  </span>
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => fileInputRef.current?.click()}
                      className="rounded-lg bg-[#E8F1EB] px-2.5 py-1 text-xs font-semibold text-[#2F5D46] hover:bg-[#DCEAE0]"
                    >
                      변경
                    </button>
                    <button
                      type="button"
                      onClick={clearSelectedFile}
                      className="inline-flex items-center gap-0.5 rounded-lg bg-[#EFE9DC] px-2 py-1 text-xs font-semibold text-[#6E6458] hover:bg-[#E4DCCB]"
                    >
                      <X className="h-3.5 w-3.5" />
                      삭제
                    </button>
                  </div>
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
                    눌러서 사진 선택하기
                  </p>
                  <p className="mt-0.5 text-xs text-[#8A7F71]">
                    JPG, PNG, WEBP, GIF (최대 10MB)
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
            {isSubmitting ? "사진 등록 중..." : "사진 등록하기"}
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
            총 {sortedPhotos.length}장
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
                    <img
                      src={photo.imageUrl}
                      alt={`${photo.authorName}님의 사진 - ${photo.caption}`}
                      className="max-h-96 w-full object-cover"
                    />

                    {rankBadge && (
                      <div
                        className={`absolute top-3 left-3 inline-flex items-center gap-1 rounded-full px-3 py-1 text-xs font-extrabold ${rankBadge.className}`}
                      >
                        <Award className="h-3.5 w-3.5" />
                        {rankBadge.label}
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
                            isLiked ? "scale-110 fill-rose-500 text-rose-500" : ""
                          }`}
                        />
                        <span className="tabular-nums">{likesCount}</span>
                      </button>
                    </div>

                    <div className="mt-3 flex items-center justify-end border-t border-[#F1EAE0] pt-2">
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
                          className="inline-flex items-center gap-1 text-[11px] font-medium text-[#A39889] hover:text-red-500"
                        >
                          <Trash2 className="h-3 w-3" />
                          사진 삭제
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
    </div>
  );
}
