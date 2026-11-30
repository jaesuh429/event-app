import { NextResponse } from "next/server";
import { togglePhotoLikeInSupabase } from "@/lib/storage";

export const dynamic = "force-dynamic";

export async function POST(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await context.params;
    const body = (await request.json()) as { voterId?: unknown };
    const voterId = typeof body.voterId === "string" ? body.voterId.trim() : "";

    if (!voterId) {
      return NextResponse.json(
        { error: "투표자 식별 정보가 필요합니다." },
        { status: 400 }
      );
    }

    const outcome = await togglePhotoLikeInSupabase(id, voterId);

    if (!outcome) {
      return NextResponse.json(
        { error: "해당 사진을 찾을 수 없습니다." },
        { status: 404 }
      );
    }

    return NextResponse.json(outcome);
  } catch (error) {
    console.error("Failed to toggle like in Supabase:", error);
    return NextResponse.json(
      { error: "좋아요 처리에 실패했습니다." },
      { status: 500 }
    );
  }
}
