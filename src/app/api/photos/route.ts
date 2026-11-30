import { NextResponse } from "next/server";
import { MAX_PHOTOS_PER_POST, PARTICIPANTS } from "@/lib/constants";
import { preparePhotoFiles } from "@/lib/photo-upload";
import {
  fetchPhotos,
  savePhotoRecordToSupabase,
  uploadPhotosToSupabase,
} from "@/lib/storage";
import {
  getSupabaseErrorMessage,
  isValidSupabasePhotoUrl,
} from "@/lib/supabase";
import type { PhotoMediaItem } from "@/lib/types";

export const dynamic = "force-dynamic";

function validatePostFields(authorName: string, caption: string): string | null {
  if (!PARTICIPANTS.includes(authorName)) {
    return "참가자 이름을 선택해 주세요.";
  }
  if (!caption) {
    return "짧은 사진 소개글을 입력해 주세요.";
  }
  if (caption.length > 120) {
    return "소개글은 120자 이내로 입력해 주세요.";
  }
  return null;
}

function parseMediaItems(raw: unknown): PhotoMediaItem[] {
  if (!Array.isArray(raw)) return [];
  return raw.filter(
    (item): item is PhotoMediaItem =>
      typeof item === "object" &&
      item !== null &&
      typeof (item as PhotoMediaItem).url === "string" &&
      isValidSupabasePhotoUrl((item as PhotoMediaItem).url) &&
      typeof (item as PhotoMediaItem).storagePath === "string" &&
      (item as PhotoMediaItem).storagePath.length > 0
  );
}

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
    const contentType = request.headers.get("content-type") ?? "";

    if (contentType.includes("application/json")) {
      const body = (await request.json()) as {
        authorName?: unknown;
        caption?: unknown;
        items?: unknown;
      };
      const authorName =
        typeof body.authorName === "string" ? body.authorName.trim() : "";
      const caption =
        typeof body.caption === "string" ? body.caption.trim() : "";

      const validationError = validatePostFields(authorName, caption);
      if (validationError) {
        return NextResponse.json({ error: validationError }, { status: 400 });
      }

      const items = parseMediaItems(body.items);
      if (items.length === 0) {
        return NextResponse.json(
          { error: "업로드된 사진 정보가 올바르지 않습니다." },
          { status: 400 }
        );
      }
      if (items.length > MAX_PHOTOS_PER_POST) {
        return NextResponse.json(
          { error: `사진은 최대 ${MAX_PHOTOS_PER_POST}장까지 등록할 수 있습니다.` },
          { status: 400 }
        );
      }

      const { photo, photos } = await savePhotoRecordToSupabase({
        authorName,
        caption,
        items,
      });

      return NextResponse.json({ photo, photos }, { status: 201 });
    }

    const formData = await request.formData();
    const authorName = String(formData.get("authorName") ?? "").trim();
    const caption = String(formData.get("caption") ?? "").trim();

    const rawFiles = [
      ...formData.getAll("files"),
      ...formData.getAll("file"),
    ].filter((item): item is File => item instanceof File && item.size > 0);

    const validationError = validatePostFields(authorName, caption);
    if (validationError) {
      return NextResponse.json({ error: validationError }, { status: 400 });
    }

    if (rawFiles.length === 0) {
      return NextResponse.json(
        { error: "사진 파일을 1장 이상 첨부해 주세요." },
        { status: 400 }
      );
    }

    const prepared = await preparePhotoFiles(rawFiles);
    if (prepared.error || !prepared.files) {
      return NextResponse.json(
        { error: prepared.error ?? "사진 파일 형식을 확인해 주세요." },
        { status: 400 }
      );
    }

    const { photo, photos } = await uploadPhotosToSupabase({
      authorName,
      caption,
      files: prepared.files,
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
