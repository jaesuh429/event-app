import { NextResponse } from "next/server";
import { resetAllOrders } from "@/lib/storage";
import { getSupabaseErrorMessage } from "@/lib/supabase";

export const dynamic = "force-dynamic";

const RESET_PIN = process.env.DRINK_RESET_PIN ?? "5533";

export async function POST(request: Request) {
  try {
    const body = (await request.json()) as { password?: unknown };
    const password = typeof body.password === "string" ? body.password.trim() : "";

    if (password !== RESET_PIN) {
      return NextResponse.json(
        { error: "비밀번호가 올바르지 않습니다." },
        { status: 403 }
      );
    }

    const orders = await resetAllOrders();
    return NextResponse.json({ orders });
  } catch (error) {
    console.error("Failed to reset orders in Supabase:", error);
    const errorMessage = getSupabaseErrorMessage(error);
    return NextResponse.json(
      {
        error: `음료 주문 초기화 중 오류가 발생했습니다. (${errorMessage})`,
      },
      { status: 500 }
    );
  }
}
