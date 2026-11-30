"use client";

import { useState } from "react";
import { AlertTriangle, Camera, Coffee, Leaf } from "lucide-react";
import type { DrinkOrder, PhotoEntry } from "@/lib/types";
import DrinkPreorderTab from "./DrinkPreorderTab";
import BestPhotoVoteTab from "./BestPhotoVoteTab";

interface MoimAppProps {
  initialOrders: DrinkOrder[];
  initialPhotos: PhotoEntry[];
  setupError?: string;
}

type ActiveTab = "drinks" | "photos";

export default function MoimApp({
  initialOrders,
  initialPhotos,
  setupError,
}: MoimAppProps) {
  const [activeTab, setActiveTab] = useState<ActiveTab>("drinks");
  const [orders, setOrders] = useState<DrinkOrder[]>(initialOrders);
  const [photos, setPhotos] = useState<PhotoEntry[]>(initialPhotos);

  const orderedCount = orders.filter((o) => Boolean(o.drink)).length;

  return (
    <div className="min-h-screen bg-[#F7F3EB] pb-12">
      {/* 상단 헤더 & 탭 네비게이션 */}
      <header className="sticky top-0 z-30 border-b border-[#E3D9C8] bg-[#FAF7F0]/95 backdrop-blur-md">
        <div className="mx-auto max-w-xl px-4 pt-4 pb-3">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2.5">
              <span className="flex h-9 w-9 items-center justify-center rounded-2xl bg-[#2F5D46] text-[#FAF7F0] shadow-xs">
                <Leaf className="h-4.5 w-4.5" />
              </span>
              <div>
                <p className="text-[11px] font-semibold tracking-wide text-[#3A6B52]">
                  OUR GATHERING
                </p>
                <h1 className="text-lg font-extrabold tracking-tight text-[#2C2822]">
                  우리 모임 라운지
                </h1>
              </div>
            </div>

            <span className="rounded-full border border-[#DCE5DD] bg-[#E8F1EB] px-2.5 py-1 text-xs font-semibold text-[#2F5D46]">
              참가자 {orders.length}명
            </span>
          </div>

          {/* 2개 전환 탭 */}
          <nav
            aria-label="주요 기능 탭"
            className="mt-3.5 grid grid-cols-2 gap-1.5 rounded-2xl bg-[#EDE6D8] p-1"
          >
            <button
              type="button"
              onClick={() => setActiveTab("drinks")}
              className={`flex items-center justify-center gap-1.5 rounded-xl py-2.5 text-sm font-bold transition-all ${
                activeTab === "drinks"
                  ? "bg-[#2F5D46] text-[#FAF7F0] shadow-xs"
                  : "text-[#63594D] hover:bg-[#E4DCCB]/70"
              }`}
            >
              <Coffee className="h-4 w-4" />
              <span>음료 사전주문</span>
              <span
                className={`rounded-full px-1.5 py-0.5 text-[11px] font-bold ${
                  activeTab === "drinks"
                    ? "bg-[#3E7559] text-[#FAF7F0]"
                    : "bg-[#DFD6C5] text-[#5C5347]"
                }`}
              >
                {orderedCount}/{orders.length}
              </span>
            </button>

            <button
              type="button"
              onClick={() => setActiveTab("photos")}
              className={`flex items-center justify-center gap-1.5 rounded-xl py-2.5 text-sm font-bold transition-all ${
                activeTab === "photos"
                  ? "bg-[#2F5D46] text-[#FAF7F0] shadow-xs"
                  : "text-[#63594D] hover:bg-[#E4DCCB]/70"
              }`}
            >
              <Camera className="h-4 w-4" />
              <span>베스트사진 투표</span>
              <span
                className={`rounded-full px-1.5 py-0.5 text-[11px] font-bold ${
                  activeTab === "photos"
                    ? "bg-[#3E7559] text-[#FAF7F0]"
                    : "bg-[#DFD6C5] text-[#5C5347]"
                }`}
              >
                {photos.length}
              </span>
            </button>
          </nav>
        </div>
      </header>

      {/* 메인 콘텐츠 */}
      <main className="mx-auto max-w-xl px-4 pt-5">
        {setupError && (
          <div className="mb-4 flex items-start gap-2.5 rounded-2xl border border-amber-300 bg-amber-50 p-3.5 text-xs text-amber-950 shadow-xs">
            <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-600" />
            <div className="space-y-1 leading-relaxed">
              <p className="font-bold">Supabase 초기 설정이 필요합니다</p>
              <p>{setupError}</p>
            </div>
          </div>
        )}
        {activeTab === "drinks" ? (
          <DrinkPreorderTab orders={orders} onOrdersUpdated={setOrders} />
        ) : (
          <BestPhotoVoteTab photos={photos} onPhotosUpdated={setPhotos} />
        )}
      </main>
    </div>
  );
}
