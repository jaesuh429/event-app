import { NextResponse } from "next/server";
import { MAX_PHOTOS_PER_POST, PARTICIPANTS } from "@/lib/constants";
import { preparePhotoFiles } from "@/lib/photo-upload";
import {
  deletePhotoFromSupabase,
  updatePhotoInSupabase,
} from "@/lib/storage";
import {
  getSupabaseErrorMessage,
  isValidSupabasePhotoUrl,
} from "@/lib/supabase";
import type { PhotoMediaItem } from "@/lib/types";

export const dynamic = "force-dynamic";

function parseStringArray(raw: unknown): string[] {
  if (!Array.isArray(raw)) return [];
  return raw.filter(
    (item): item is string => typeof item === "string" && item.length > 0
  );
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

export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await context.params;
    const contentType = request.headers.get("content-type") ?? "";

    let authorName = "";
    let caption = "";
    let keptStoragePaths: string[] = [];
    let newUploadedItems: PhotoMediaItem[] = [];
    let newRawFiles: File[] = [];

    if (contentType.includes("application/json")) {
      const body = (await request.json()) as {
        authorName?: unknown;
        caption?: unknown;
        keptStoragePaths?: unknown;
        newItems?: unknown;
      };
      authorName =
        typeof body.authorName === "string" ? body.authorName.trim() : "";
      caption = typeof body.caption === "string" ? body.caption.trim() : "";
      keptStoragePaths = parseStringArray(body.keptStoragePaths);
      newUploadedItems = parseMediaItems(body.newItems);
    } else {
      const formData = await request.formData();
      authorName = String(formData.get("authorName") ?? "").trim();
      caption = String(formData.get("caption") ?? "").trim();
      const keptRaw = String(formData.get("keptStoragePaths") ?? "[]");

      try {
        keptStoragePaths = parseStringArray(JSON.parse(keptRaw) as unknown);
      } catch {
        return NextResponse.json(
          { error: "유지할 사진 목록 형식이 올바르지 않습니다." },
          { status: 400 }
        );
      }

      newRawFiles = formData
        .getAll("files")
        .filter((item): item is File => item instanceof File && item.size > 0);
    }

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

    const totalCount =
      keptStoragePaths.length + newUploadedItems.length + newRawFiles.length;
    if (totalCount === 0) {
      return NextResponse.json(
        { error: "최소 1장 이상의 사진이 필요합니다." },
        { status: 400 }
      );
    }

    if (totalCount > MAX_PHOTOS_PER_POST) {
      return NextResponse.json(
        {
          error: `사진은 한 게시글에 최대 ${MAX_PHOTOS_PER_POST}장까지 등록할 수 있습니다.`,
        },
        { status: 400 }
      );
    }

    const prepared =
      newRawFiles.length > 0 ? await preparePhotoFiles(newRawFiles) : { files: [] };
    if (prepared.error || !prepared.files) {
      return NextResponse.json(
        { error: prepared.error ?? "사진 파일 형식을 확인해 주세요." },
        { status: 400 }
      );
    }

    const photos = await updatePhotoInSupabase({
      photoId: id,
      authorName,
      caption,
      keptStoragePaths,
      newFiles: prepared.files,
      newUploadedItems,
    });

    if (!photos) {
      return NextResponse.json(
        { error: "수정할 사진글을 찾을 수 없습니다." },
        { status: 404 }
      );
    }

    return NextResponse.json({ photos });
  } catch (error) {
    console.error("Failed to update photo post in Supabase:", error);
    const errorMessage = getSupabaseErrorMessage(error);
    return NextResponse.json(
      {
        error: `사진글 수정 중 오류가 발생했습니다. (${errorMessage})`,
        details: errorMessage,
      },
      { status: 500 }
    );
  }
}

export async function DELETE(
  _request: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await context.params;
    const deleted = await deletePhotoFromSupabase(id);

    if (!deleted) {
      return NextResponse.json(
        { error: "삭제할 사진을 찾을 수 없습니다." },
        { status: 404 }
      );
    }

    return NextResponse.json({ deletedId: id });
  } catch (error) {
    console.error("Failed to delete photo from Supabase:", error);
    const errorMessage = getSupabaseErrorMessage(error);
    return NextResponse.json(
      {
        error: `사진 삭제 중 오류가 발생했습니다. (${errorMessage})`,
        details: errorMessage,
      },
      { status: 500 }
    );
  }
}
