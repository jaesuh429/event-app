import { NextResponse } from "next/server";
import { getMenuByName } from "@/lib/constants";
import { fetchOrders, updateOrder } from "@/lib/storage";
import type { Temperature } from "@/lib/types";

export const dynamic = "force-dynamic";

export async function GET() {
  try {
    const orders = await fetchOrders();
    return NextResponse.json({ orders });
  } catch (error) {
    console.error("Failed to read orders from Supabase:", error);
    return NextResponse.json(
      { error: "Supabase에서 주문 목록을 불러오지 못했습니다." },
      { status: 500 }
    );
  }
}

interface PatchOrderBody {
  participantId?: unknown;
  drink?: unknown;
  temperature?: unknown;
}

export async function PATCH(request: Request) {
  try {
    const body = (await request.json()) as PatchOrderBody;
    const participantId = Number(body.participantId);

    if (!Number.isInteger(participantId) || participantId < 1 || participantId > 10) {
      return NextResponse.json(
        { error: "유효하지 않은 참가자입니다." },
        { status: 400 }
      );
    }

    const rawDrink = typeof body.drink === "string" ? body.drink.trim() : null;
    const rawTemp = typeof body.temperature === "string" ? body.temperature : null;

    let nextDrink: string | null = null;
    let nextTemp: Temperature | null = null;

    if (rawDrink) {
      const menu = getMenuByName(rawDrink);
      if (!menu) {
        return NextResponse.json(
          { error: "존재하지 않는 음료 메뉴입니다." },
          { status: 400 }
        );
      }
      if (rawTemp !== "HOT" && rawTemp !== "ICE") {
        return NextResponse.json(
          { error: "HOT 또는 ICE를 선택해 주세요." },
          { status: 400 }
        );
      }
      if (menu.iceOnly && rawTemp === "HOT") {
        return NextResponse.json(
          { error: `${menu.name}는 ICE만 선택 가능합니다.` },
          { status: 400 }
        );
      }
      nextDrink = menu.name;
      nextTemp = rawTemp;
    }

    const orders = await updateOrder(participantId, nextDrink, nextTemp);
    return NextResponse.json({ orders });
  } catch (error) {
    console.error("Failed to update order in Supabase:", error);
    return NextResponse.json(
      { error: "Supabase에 음료 주문을 저장하지 못했습니다. 테이블 및 RLS 설정을 확인해 주세요." },
      { status: 500 }
    );
  }
}
