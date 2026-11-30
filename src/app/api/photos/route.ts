import path from "path";
import crypto from "crypto";
import { NextResponse } from "next/server";
import { PARTICIPANTS } from "@/lib/constants";
import { fetchPhotos, uploadPhotoToSupabase } from "@/lib/storage";
import { getSupabaseErrorMessage } from "@/lib/supabase";

export const dynamic = "force-dynamic";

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

const MAX_FILE_SIZE_BYTES = 10 * 1024 * 1024;

export async function GET() {
  try {
    const photos = await fetchPhotos();
    return NextResponse.json({ photos });
  } catch (error) {
    console.error("Failed to read photos from Supabase:", error);
    const errorMessage = getSupabaseErrorMessage(error);
    return NextResponse.json(
      {
        error: `Supabase에서 사진 목록을 불러오지 못했습니다. (${errorMessage})`,
        details: errorMessage,
      },
      { status: 500 }
    );
  }
}

export async function POST(request: Request) {
  try {
    const formData = await request.formData();
    const authorName = String(formData.get("authorName") ?? "").trim();
    const caption = String(formData.get("caption") ?? "").trim();
    const file = formData.get("file");

    if (!PARTICIPANTS.includes(authorName)) {
      return NextResponse.json(
        { error: "참가자 이름을 선택해 주세요." },
        { status: 400 }
      );
    }

    if (!caption) {
      return NextResponse.json(
        { error: "짧은 사진 소개글을 입력해 주세요." },
        { status: 400 }
      );
    }

    if (caption.length > 120) {
      return NextResponse.json(
        { error: "소개글은 120자 이내로 입력해 주세요." },
        { status: 400 }
      );
    }

    if (!(file instanceof File) || file.size === 0) {
      return NextResponse.json(
        { error: "사진 파일을 첨부해 주세요." },
        { status: 400 }
      );
    }

    if (file.size > MAX_FILE_SIZE_BYTES) {
      return NextResponse.json(
        { error: "사진 파일 크기는 10MB 이하만 업로드할 수 있습니다." },
        { status: 400 }
      );
    }

    const mimeType = file.type.toLowerCase();
    const matchedMime = ALLOWED_EXTENSIONS[mimeType];
    const extFromName = path.extname(file.name).toLowerCase();
    const fallbackMime = EXT_FALLBACK_MIME[extFromName];

    const validExt = matchedMime?.ext ?? (fallbackMime ? extFromName : null);
    const contentType = matchedMime?.mime ?? fallbackMime ?? null;

    if (!validExt || !contentType) {
      return NextResponse.json(
        { error: "JPG, PNG, WEBP, GIF 형식의 이미지 파일만 지원합니다." },
        { status: 400 }
      );
    }

    const storagePath = `${Date.now()}-${crypto.randomUUID()}${validExt}`;
    const arrayBuffer = await file.arrayBuffer();
    const buffer = Buffer.from(arrayBuffer);

    const { photo, photos } = await uploadPhotoToSupabase({
      authorName,
      caption,
      storagePath,
      buffer,
      contentType,
    });

    return NextResponse.json({ photo, photos }, { status: 201 });
  } catch (error) {
    console.error("Failed to upload photo to Supabase:", error);
    const errorMessage = getSupabaseErrorMessage(error);
    return NextResponse.json(
      {
        error: `Supabase Storage 업로드 또는 DB 저장 중 오류가 발생했습니다. (${errorMessage})`,
        details: errorMessage,
      },
      { status: 500 }
    );
  }
}
