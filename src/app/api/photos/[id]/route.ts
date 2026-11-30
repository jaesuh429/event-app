import { NextResponse } from "next/server";
import { deletePhotoFromSupabase } from "@/lib/storage";

export const dynamic = "force-dynamic";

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
    return NextResponse.json(
      { error: "사진 삭제 중 오류가 발생했습니다." },
      { status: 500 }
    );
  }
}
