import { MAX_PHOTOS_PER_POST } from "./constants";
import { getSupabaseClient, getSupabaseErrorMessage, PHOTOS_BUCKET } from "./supabase";
import type { PhotoMediaItem } from "./types";

const MAX_DIMENSION = 1920;
const JPEG_QUALITY = 0.85;
const COMPRESS_THRESHOLD_BYTES = 900 * 1024;
const ALLOWED_IMAGE_EXTS = [".jpg", ".jpeg", ".png", ".webp", ".gif", ".heic", ".heif"];

export function isAcceptedImageFile(file: File): boolean {
  if (file.type && file.type.toLowerCase().startsWith("image/")) {
    return true;
  }
  const lowerName = file.name.toLowerCase();
  return ALLOWED_IMAGE_EXTS.some((ext) => lowerName.endsWith(ext));
}

function getFileExtension(file: File): string {
  const mime = file.type.toLowerCase();
  if (mime === "image/jpeg" || mime === "image/jpg") return ".jpg";
  if (mime === "image/png") return ".png";
  if (mime === "image/webp") return ".webp";
  if (mime === "image/gif") return ".gif";
  if (mime === "image/heic") return ".heic";
  if (mime === "image/heif") return ".heif";

  const match = /\.[a-z0-9]+$/i.exec(file.name);
  const ext = match ? match[0].toLowerCase() : "";
  return ALLOWED_IMAGE_EXTS.includes(ext) ? ext : ".jpg";
}

function generateUniqueStoragePath(ext: string): string {
  const randomId =
    typeof crypto !== "undefined" && typeof crypto.randomUUID === "function"
      ? crypto.randomUUID()
      : `${Math.random().toString(36).slice(2, 10)}${Math.random().toString(36).slice(2, 10)}`;
  return `${Date.now()}-${randomId}${ext}`;
}

async function compressImageIfNeeded(
  file: File
): Promise<{ blob: Blob; ext: string; contentType: string }> {
  const originalExt = getFileExtension(file);
  const originalMime = file.type || (originalExt === ".png" ? "image/png" : "image/jpeg");

  // GIF 애니메이션 유지 및 작은 파일은 원본 유지
  if (originalExt === ".gif" || file.size <= COMPRESS_THRESHOLD_BYTES) {
    return { blob: file, ext: originalExt, contentType: originalMime };
  }

  try {
    const objectUrl = URL.createObjectURL(file);
    try {
      const img = await new Promise<HTMLImageElement>((resolve, reject) => {
        const image = new Image();
        image.onload = () => resolve(image);
        image.onerror = () => reject(new Error("decode_failed"));
        image.src = objectUrl;
      });

      const { naturalWidth: width, naturalHeight: height } = img;
      if (!width || !height) {
        return { blob: file, ext: originalExt, contentType: originalMime };
      }

      const scale = Math.min(1, MAX_DIMENSION / Math.max(width, height));
      const targetWidth = Math.max(1, Math.round(width * scale));
      const targetHeight = Math.max(1, Math.round(height * scale));

      const canvas = document.createElement("canvas");
      canvas.width = targetWidth;
      canvas.height = targetHeight;

      const ctx = canvas.getContext("2d");
      if (!ctx) {
        return { blob: file, ext: originalExt, contentType: originalMime };
      }

      ctx.drawImage(img, 0, 0, targetWidth, targetHeight);

      const compressedBlob = await new Promise<Blob | null>((resolve) =>
        canvas.toBlob(resolve, "image/jpeg", JPEG_QUALITY)
      );

      if (!compressedBlob || compressedBlob.size >= file.size) {
        return { blob: file, ext: originalExt, contentType: originalMime };
      }

      return {
        blob: compressedBlob,
        ext: ".jpg",
        contentType: "image/jpeg",
      };
    } finally {
      URL.revokeObjectURL(objectUrl);
    }
  } catch {
    // HEIC 등 브라우저 디코딩 미지원 포맷은 원본 그대로 업로드
    return { blob: file, ext: originalExt, contentType: originalMime };
  }
}

export async function uploadFilesDirectlyToSupabase(
  files: File[]
): Promise<PhotoMediaItem[]> {
  if (files.length === 0) return [];
  if (files.length > MAX_PHOTOS_PER_POST) {
    throw new Error(`사진은 최대 ${MAX_PHOTOS_PER_POST}장까지 업로드할 수 있습니다.`);
  }

  const supabase = getSupabaseClient();
  const uploaded: PhotoMediaItem[] = [];

  try {
    for (const file of files) {
      const { blob, ext, contentType } = await compressImageIfNeeded(file);
      const storagePath = generateUniqueStoragePath(ext);

      const { error: uploadError } = await supabase.storage
        .from(PHOTOS_BUCKET)
        .upload(storagePath, blob, {
          contentType,
          upsert: false,
        });

      if (uploadError) {
        throw new Error(`Storage 업로드 실패: ${getSupabaseErrorMessage(uploadError)}`);
      }

      const { data: publicUrlData } = supabase.storage
        .from(PHOTOS_BUCKET)
        .getPublicUrl(storagePath);

      uploaded.push({
        url: publicUrlData.publicUrl,
        storagePath,
      });
    }

    return uploaded;
  } catch (error) {
    if (uploaded.length > 0) {
      await supabase.storage
        .from(PHOTOS_BUCKET)
        .remove(uploaded.map((item) => item.storagePath))
        .catch(() => undefined);
    }
    throw error;
  }
}

export async function parseApiJson<T>(response: Response): Promise<T> {
  const text = await response.text();
  if (!text) {
    if (!response.ok) {
      throw new Error(`서버 응답 오류 (HTTP ${response.status})`);
    }
    return {} as T;
  }

  try {
    return JSON.parse(text) as T;
  } catch {
    throw new Error(
      `서버 응답 처리 오류 (HTTP ${response.status}: ${text.slice(0, 120)})`
    );
  }
}
