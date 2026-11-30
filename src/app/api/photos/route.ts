import { NextResponse } from "next/server";
import { PARTICIPANTS } from "@/lib/constants";
import { preparePhotoFiles } from "@/lib/photo-upload";
import { fetchPhotos, uploadPhotosToSupabase } from "@/lib/storage";
import { getSupabaseErrorMessage } from "@/lib/supabase";

export const dynamic = "force-dynamic";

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

    const rawFiles = [
      ...formData.getAll("files"),
      ...formData.getAll("file"),
    ].filter((item): item is File => item instanceof File && item.size > 0);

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
