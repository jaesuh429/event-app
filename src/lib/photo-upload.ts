import crypto from "crypto";
import path from "path";
import { MAX_PHOTOS_PER_POST } from "./constants";

const ALLOWED_EXTENSIONS: Record<string, { ext: string; mime: string }> = {
  "image/jpeg": { ext: ".jpg", mime: "image/jpeg" },
  "image/jpg": { ext: ".jpg", mime: "image/jpeg" },
  "image/png": { ext: ".png", mime: "image/png" },
  "image/webp": { ext: ".webp", mime: "image/webp" },
  "image/gif": { ext: ".gif", mime: "image/gif" },
  "image/heic": { ext: ".heic", mime: "image/heic" },
  "image/heif": { ext: ".heif", mime: "image/heif" },
};

const EXT_FALLBACK_MIME: Record<string, string> = {
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".png": "image/png",
  ".webp": "image/webp",
  ".gif": "image/gif",
};

export const MAX_FILE_SIZE_BYTES = 10 * 1024 * 1024;
export { MAX_PHOTOS_PER_POST };

export interface PreparedPhotoFile {
  storagePath: string;
  buffer: Buffer;
  contentType: string;
}

export async function preparePhotoFiles(
  files: File[]
): Promise<{ files?: PreparedPhotoFile[]; error?: string }> {
  if (files.length > MAX_PHOTOS_PER_POST) {
    return {
      error: `사진은 한 번에 최대 ${MAX_PHOTOS_PER_POST}장까지 등록할 수 있습니다.`,
    };
  }

  const prepared: PreparedPhotoFile[] = [];

  for (const file of files) {
    if (file.size === 0) {
      return { error: "빈 사진 파일은 업로드할 수 없습니다." };
    }

    if (file.size > MAX_FILE_SIZE_BYTES) {
      return {
        error: "사진 파일 크기는 1장당 10MB 이하만 업로드할 수 있습니다.",
      };
    }

    const mimeType = file.type.toLowerCase();
    const matchedMime = ALLOWED_EXTENSIONS[mimeType];
    const extFromName = path.extname(file.name).toLowerCase();
    const fallbackMime = EXT_FALLBACK_MIME[extFromName];

    const validExt = matchedMime?.ext ?? (fallbackMime ? extFromName : null);
    const contentType = matchedMime?.mime ?? fallbackMime ?? null;

    if (!validExt || !contentType) {
      return {
        error: "JPG, PNG, WEBP, GIF 형식의 이미지 파일만 지원합니다.",
      };
    }

    const arrayBuffer = await file.arrayBuffer();
    prepared.push({
      storagePath: `${Date.now()}-${crypto.randomUUID()}${validExt}`,
      buffer: Buffer.from(arrayBuffer),
      contentType,
    });
  }

  return { files: prepared };
}
