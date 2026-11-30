"use client";

import { useEffect, useMemo, useState } from "react";
import {
  AlertCircle,
  Check,
  Coffee,
  Flame,
  Lock,
  RotateCcw,
  Snowflake,
  UserCheck,
  X,
} from "lucide-react";
import { DRINK_MENUS, isIceOnlyMenu } from "@/lib/constants";
import type { DrinkOrder, Temperature } from "@/lib/types";

interface DrinkPreorderTabProps {
  orders: DrinkOrder[];
  onOrdersUpdated: (orders: DrinkOrder[]) => void;
}

interface MenuSummaryRow {
  name: string;
  iceOnly: boolean;
  hotCount: number;
  iceCount: number;
  totalCount: number;
}

const MY_PARTICIPANT_KEY = "moim_my_participant_id";

export default function DrinkPreorderTab({
  orders,
  onOrdersUpdated,
}: DrinkPreorderTabProps) {
  const [myParticipantId, setMyParticipantId] = useState<number | null>(null);
  const [duplicateNotice, setDuplicateNotice] = useState<string | null>(null);
  const [editingOrder, setEditingOrder] = useState<DrinkOrder | null>(null);
  const [selectedDrink, setSelectedDrink] = useState<string | null>(null);
  const [selectedTemp, setSelectedTemp] = useState<Temperature | null>(null);
  const [isSaving, setIsSaving] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [isResetModalOpen, setIsResetModalOpen] = useState(false);
  const [resetPassword, setResetPassword] = useState("");
  const [isResetting, setIsResetting] = useState(false);
  const [resetError, setResetError] = useState<string | null>(null);
  const [resetSuccessMessage, setResetSuccessMessage] = useState<string | null>(null);

  useEffect(() => {
    if (typeof window === "undefined") return;
    const saved = window.localStorage.getItem(MY_PARTICIPANT_KEY);
    if (!saved) return;
    const parsed = Number(saved);
    if (Number.isInteger(parsed) && parsed >= 1 && parsed <= 10) {
      setMyParticipantId(parsed);
    } else {
      window.localStorage.removeItem(MY_PARTICIPANT_KEY);
    }
  }, []);

  useEffect(() => {
    if (myParticipantId === null || typeof window === "undefined") return;
    const myOrder = orders.find((o) => o.participantId === myParticipantId);
    if (myOrder && !myOrder.drink) {
      setMyParticipantId(null);
      window.localStorage.removeItem(MY_PARTICIPANT_KEY);
    }
  }, [orders, myParticipantId]);

  const myActiveOrder = useMemo(() => {
    if (myParticipantId === null) return null;
    const found = orders.find((o) => o.participantId === myParticipantId);
    return found && found.drink ? found : null;
  }, [orders, myParticipantId]);

  const summary = useMemo(() => {
    const rows: MenuSummaryRow[] = DRINK_MENUS.map((menu) => ({
      name: menu.name,
      iceOnly: menu.iceOnly,
      hotCount: 0,
      iceCount: 0,
      totalCount: 0,
    }));

    const rowMap = new Map(rows.map((row) => [row.name, row]));

    let totalHot = 0;
    let totalIce = 0;
    let orderedParticipants = 0;

    for (const order of orders) {
      if (!order.drink || !order.temperature) continue;
      const row = rowMap.get(order.drink);
      if (!row) continue;

      orderedParticipants += 1;
      if (order.temperature === "HOT") {
        row.hotCount += 1;
        totalHot += 1;
      } else {
        row.iceCount += 1;
        totalIce += 1;
      }
      row.totalCount += 1;
    }

    return {
      rows,
      totalHot,
      totalIce,
      grandTotal: totalHot + totalIce,
      orderedParticipants,
    };
  }, [orders]);

  const handleCardClick = (order: DrinkOrder) => {
    if (myActiveOrder && myActiveOrder.participantId !== order.participantId) {
      setDuplicateNotice(
        `이 기기에서는 이미 '${myActiveOrder.name}'님 음료를 선택했습니다. 한 사람이 여러 음료를 중복 체크할 수 없어요. (다른 분으로 변경하려면 '${myActiveOrder.name}' 카드를 눌러 주문을 비운 뒤 선택해 주세요.)`
      );
      return;
    }

    if (!myActiveOrder && order.drink) {
      setDuplicateNotice(
        `'${order.name}'님은 이미 주문이 완료되었습니다. 본인 이름 카드를 선택해 주세요.`
      );
      return;
    }

    setDuplicateNotice(null);
    setEditingOrder(order);
    setSelectedDrink(order.drink);
    setSelectedTemp(order.temperature);
    setErrorMessage(null);
  };

  const closeEditModal = () => {
    if (isSaving) return;
    setEditingOrder(null);
    setErrorMessage(null);
  };

  const handleSelectDrink = (drinkName: string | null) => {
    setErrorMessage(null);
    if (drinkName === null) {
      setSelectedDrink(null);
      setSelectedTemp(null);
      return;
    }

    setSelectedDrink(drinkName);
    if (isIceOnlyMenu(drinkName)) {
      setSelectedTemp("ICE");
    } else if (!selectedTemp) {
      setSelectedTemp("ICE");
    }
  };

  const handleSelectTemp = (temp: Temperature) => {
    if (!selectedDrink) return;
    if (isIceOnlyMenu(selectedDrink) && temp === "HOT") return;
    setErrorMessage(null);
    setSelectedTemp(temp);
  };

  const handleSave = async () => {
    if (!editingOrder || isSaving) return;

    if (selectedDrink && !selectedTemp) {
      setErrorMessage("HOT 또는 ICE를 선택해 주세요.");
      return;
    }

    setIsSaving(true);
    setErrorMessage(null);

    try {
      const response = await fetch("/api/orders", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          participantId: editingOrder.participantId,
          drink: selectedDrink,
          temperature: selectedDrink ? selectedTemp : null,
        }),
      });

      const data = (await response.json()) as {
        orders?: DrinkOrder[];
        error?: string;
      };

      if (!response.ok || !data.orders) {
        setErrorMessage(data.error ?? "저장에 실패했습니다.");
        return;
      }

      if (typeof window !== "undefined") {
        if (selectedDrink) {
          window.localStorage.setItem(
            MY_PARTICIPANT_KEY,
            String(editingOrder.participantId)
          );
          setMyParticipantId(editingOrder.participantId);
        } else {
          window.localStorage.removeItem(MY_PARTICIPANT_KEY);
          setMyParticipantId(null);
        }
      }

      setDuplicateNotice(null);
      onOrdersUpdated(data.orders);
      setEditingOrder(null);
    } catch {
      setErrorMessage("네트워크 오류가 발생했습니다. 다시 시도해 주세요.");
    } finally {
      setIsSaving(false);
    }
  };

  const iceOnlySelected = isIceOnlyMenu(selectedDrink);

  const openResetModal = () => {
    setResetPassword("");
    setResetError(null);
    setIsResetModalOpen(true);
  };

  const closeResetModal = () => {
    if (isResetting) return;
    setIsResetModalOpen(false);
    setResetPassword("");
    setResetError(null);
  };

  const handleResetOrders = async (event: React.FormEvent) => {
    event.preventDefault();
    if (isResetting) return;

    if (!resetPassword.trim()) {
      setResetError("비밀번호를 입력해 주세요.");
      return;
    }

    setIsResetting(true);
    setResetError(null);

    try {
      const response = await fetch("/api/orders/reset", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ password: resetPassword.trim() }),
      });

      const data = (await response.json()) as {
        orders?: DrinkOrder[];
        error?: string;
      };

      if (!response.ok || !data.orders) {
        setResetError(data.error ?? "음료 주문 리셋에 실패했습니다.");
        return;
      }

      if (typeof window !== "undefined") {
        window.localStorage.removeItem(MY_PARTICIPANT_KEY);
      }
      setMyParticipantId(null);
      setDuplicateNotice(null);
      onOrdersUpdated(data.orders);
      setIsResetModalOpen(false);
      setResetPassword("");
      setResetSuccessMessage("모든 음료 주문 내역이 초기화되었습니다.");
    } catch {
      setResetError("네트워크 오류가 발생했습니다. 다시 시도해 주세요.");
    } finally {
      setIsResetting(false);
    }
  };

  return (
    <div className="space-y-5">
      {/* 상단 집계표 */}
      <section className="rounded-2xl border border-[#E3D9C8] bg-[#FFFDF8] p-4 shadow-sm sm:p-5">
        <div className="mb-3.5 flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-[#E8F1EB] text-[#2F5D46]">
              <Coffee className="h-4 w-4" />
            </span>
            <div>
              <h2 className="text-base font-bold text-[#2C2822]">
                음료 주문 집계표
              </h2>
              <p className="text-xs text-[#73695D]">
                선택 시 실시간으로 자동 합산됩니다
              </p>
            </div>
          </div>

          <div className="flex items-center gap-1.5">
            <span className="rounded-full bg-[#EFE9DC] px-2.5 py-1 text-xs font-medium text-[#5D5449]">
              참여 {summary.orderedParticipants}/{orders.length}명
            </span>
            <span className="rounded-full bg-[#2F5D46] px-3 py-1 text-xs font-bold text-[#FAF7F0]">
              총 {summary.grandTotal}잔
            </span>
          </div>
        </div>

        <div className="overflow-hidden rounded-xl border border-[#E7DEC9]">
          <table className="w-full border-collapse text-sm">
            <thead>
              <tr className="bg-[#F2ECE0] text-xs font-semibold text-[#5C5347]">
                <th className="px-3 py-2.5 text-left">메뉴</th>
                <th className="w-16 px-2 py-2.5 text-center text-red-600">
                  HOT
                </th>
                <th className="w-16 px-2 py-2.5 text-center text-blue-600">
                  ICE
                </th>
                <th className="w-16 px-3 py-2.5 text-right text-[#2F5D46]">
                  합계
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#EFE8DA] bg-white">
              {summary.rows.map((row) => (
                <tr
                  key={row.name}
                  className="transition-colors hover:bg-[#FAF7F1]"
                >
                  <td className="px-3 py-2.5 font-medium text-[#2C2822]">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span>{row.name}</span>
                      {row.iceOnly && (
                        <span className="rounded-md bg-sky-50 px-1.5 py-0.5 text-[10px] font-semibold text-blue-600 ring-1 ring-sky-200">
                          ICE 전용
                        </span>
                      )}
                    </div>
                  </td>
                  <td className="px-2 py-2.5 text-center tabular-nums">
                    {row.iceOnly ? (
                      <span className="text-xs text-[#BDB3A4]">-</span>
                    ) : (
                      <span
                        className={
                          row.hotCount > 0
                            ? "font-bold text-red-600"
                            : "text-[#B5AB9C]"
                        }
                      >
                        {row.hotCount}
                      </span>
                    )}
                  </td>
                  <td className="px-2 py-2.5 text-center tabular-nums">
                    <span
                      className={
                        row.iceCount > 0
                          ? "font-bold text-blue-600"
                          : "text-[#B5AB9C]"
                      }
                    >
                      {row.iceCount}
                    </span>
                  </td>
                  <td className="px-3 py-2.5 text-right tabular-nums">
                    <span
                      className={
                        row.totalCount > 0
                          ? "font-bold text-[#2F5D46]"
                          : "text-[#B5AB9C]"
                      }
                    >
                      {row.totalCount}
                    </span>
                  </td>
                </tr>
              ))}
            </tbody>
            <tfoot>
              <tr className="border-t-2 border-[#DFD4C1] bg-[#EEF4EF] font-bold">
                <td className="px-3 py-2.5 text-[#244836]">전체 총 잔 수</td>
                <td className="px-2 py-2.5 text-center tabular-nums text-red-600">
                  {summary.totalHot}
                </td>
                <td className="px-2 py-2.5 text-center tabular-nums text-blue-600">
                  {summary.totalIce}
                </td>
                <td className="px-3 py-2.5 text-right tabular-nums text-[#244836]">
                  {summary.grandTotal}잔
                </td>
              </tr>
            </tfoot>
          </table>
        </div>

        <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
          <p className="text-xs font-medium text-[#2F5D46]">
            {resetSuccessMessage ?? ""}
          </p>
          <button
            type="button"
            onClick={openResetModal}
            className="inline-flex items-center gap-1.5 rounded-xl border border-[#DDD2C0] bg-[#FAF6EE] px-3 py-1.5 text-xs font-semibold text-[#63594D] transition-colors hover:border-rose-300 hover:bg-rose-50 hover:text-red-600"
          >
            <RotateCcw className="h-3.5 w-3.5" />
            음료주문 리셋
          </button>
        </div>
      </section>

      {/* 참가자 명단 (10명) */}
      <section className="space-y-3">
        <div className="flex flex-wrap items-end justify-between gap-2 px-1">
          <div>
            <h2 className="text-base font-bold text-[#2C2822]">
              참가자 명단 ({orders.length}명)
            </h2>
            <p className="text-xs text-[#73695D]">
              본인 이름 카드를 눌러 1인 1음료를 선택하세요
            </p>
          </div>
          <div className="flex shrink-0 items-center gap-1.5 text-[11px] font-medium">
            <span className="inline-flex shrink-0 items-center gap-1 whitespace-nowrap rounded-full bg-rose-50 px-2 py-0.5 text-red-600 ring-1 ring-rose-200">
              ● HOT
            </span>
            <span className="inline-flex shrink-0 items-center gap-1 whitespace-nowrap rounded-full bg-sky-50 px-2 py-0.5 text-blue-600 ring-1 ring-sky-200">
              ● ICE
            </span>
          </div>
        </div>

        {/* 내 기기 선택 상태 안내 */}
        {myActiveOrder && (
          <div className="flex items-center gap-2 rounded-2xl border border-[#C6DBC9] bg-[#E8F1EB] px-3.5 py-2.5 text-xs text-[#244836]">
            <UserCheck className="h-4 w-4 shrink-0 text-[#2F5D46]" />
            <p className="leading-relaxed">
              <span className="font-bold">
                내 주문: {myActiveOrder.name} ({myActiveOrder.drink} ·{" "}
                {myActiveOrder.temperature})
              </span>{" "}
              · 중복 방지 중 (수정하려면 본인 카드를 눌러주세요)
            </p>
          </div>
        )}

        {/* 중복 선택 차단 경고 */}
        {duplicateNotice && (
          <div className="flex items-start justify-between gap-2 rounded-2xl border border-amber-300 bg-amber-50 px-3.5 py-2.5 text-xs text-amber-950">
            <div className="flex items-start gap-2">
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-amber-600" />
              <p className="font-medium leading-relaxed">{duplicateNotice}</p>
            </div>
            <button
              type="button"
              onClick={() => setDuplicateNotice(null)}
              aria-label="안내 닫기"
              className="shrink-0 rounded-full p-0.5 text-amber-700 hover:bg-amber-100"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
        )}

        <div className="grid grid-cols-2 gap-2.5 sm:gap-3">
          {orders.map((order) => {
            const isHot = order.temperature === "HOT" && Boolean(order.drink);
            const isIce = order.temperature === "ICE" && Boolean(order.drink);
            const isMyOrder = myActiveOrder?.participantId === order.participantId;
            const isLockedByOther =
              (Boolean(myActiveOrder) && !isMyOrder) ||
              (!myActiveOrder && Boolean(order.drink));

            const cardClass = isHot
              ? "border-rose-300 bg-rose-50/90 hover:border-rose-400 hover:bg-rose-50"
              : isIce
              ? "border-sky-300 bg-sky-50/90 hover:border-sky-400 hover:bg-sky-50"
              : "border-[#E3D9C8] bg-[#FFFDF8] hover:border-[#3A6B52] hover:bg-[#FAF6EE]";

            const badgeClass = isHot
              ? "bg-rose-100 text-red-600"
              : isIce
              ? "bg-sky-100 text-blue-600"
              : "bg-[#EFE9DC] text-[#6E6458]";

            return (
              <button
                key={order.participantId}
                type="button"
                onClick={() => handleCardClick(order)}
                className={`group flex flex-col justify-between rounded-2xl border p-3.5 text-left shadow-xs transition-all active:scale-[0.98] ${cardClass} ${
                  isMyOrder ? "ring-2 ring-[#2F5D46]/60" : ""
                } ${isLockedByOther && !order.drink ? "opacity-75" : ""}`}
              >
                <div className="flex items-center justify-between gap-1.5">
                  <div className="flex min-w-0 items-center gap-1.5">
                    <span
                      className={`inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-xs font-bold ${badgeClass}`}
                    >
                      {order.participantId}
                    </span>
                    <span
                      className={`truncate text-base font-bold ${
                        isHot
                          ? "text-red-600"
                          : isIce
                          ? "text-blue-600"
                          : "text-[#2C2822]"
                      }`}
                    >
                      {order.name}
                    </span>
                  </div>

                  {isHot && (
                    <span className="inline-flex shrink-0 items-center gap-0.5 rounded-full bg-red-100 px-2 py-0.5 text-[11px] font-bold text-red-600">
                      <Flame className="h-3 w-3" />
                      HOT
                    </span>
                  )}
                  {isIce && (
                    <span className="inline-flex shrink-0 items-center gap-0.5 rounded-full bg-sky-100 px-2 py-0.5 text-[11px] font-bold text-blue-600">
                      <Snowflake className="h-3 w-3" />
                      ICE
                    </span>
                  )}
                </div>

                <div className="mt-2.5 flex min-h-[22px] items-center justify-between gap-1.5">
                  {order.drink ? (
                    <>
                      <p
                        className={`truncate text-sm font-semibold ${
                          isHot ? "text-red-600" : "text-blue-600"
                        }`}
                      >
                        {order.drink}
                      </p>
                      {isMyOrder ? (
                        <span className="shrink-0 rounded-full bg-[#2F5D46] px-1.5 py-0.5 text-[10px] font-bold text-[#FAF7F0]">
                          내 주문
                        </span>
                      ) : (
                        <Lock className="h-3.5 w-3.5 shrink-0 text-[#9B9082]" />
                      )}
                    </>
                  ) : (
                    <p className="text-xs font-medium text-[#9B9082] group-hover:text-[#3A6B52]">
                      {myActiveOrder ? "다른 참가자" : "미선택 · 터치하여 주문"}
                    </p>
                  )}
                </div>
              </button>
            );
          })}
        </div>
      </section>

      {/* 주문 수정 모달 */}
      {editingOrder && (
        <div
          className="fixed inset-0 z-50 flex items-end justify-center bg-black/40 p-0 backdrop-blur-[1px] sm:items-center sm:p-4"
          onClick={closeEditModal}
        >
          <div
            className="w-full max-w-md rounded-t-3xl border border-[#E3D9C8] bg-[#FAF7F0] p-5 shadow-xl sm:rounded-3xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="mb-4 flex items-center justify-between">
              <div>
                <span className="text-xs font-semibold text-[#2F5D46]">
                  참가자 #{editingOrder.participantId} · 1인 1음료 선택
                </span>
                <h3 className="text-lg font-bold text-[#2C2822]">
                  {editingOrder.name}님 음료 선택
                </h3>
              </div>
              <button
                type="button"
                onClick={closeEditModal}
                className="flex h-8 w-8 items-center justify-center rounded-full bg-[#EDE6D8] text-[#5D5449] hover:bg-[#E2D8C6]"
                aria-label="닫기"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            {/* 메뉴 선택 */}
            <div className="space-y-2">
              <p className="text-xs font-semibold text-[#665C50]">
                1. 메뉴 선택 (1개만 선택 가능)
              </p>
              <div className="grid grid-cols-2 gap-2">
                {DRINK_MENUS.map((menu) => {
                  const active = selectedDrink === menu.name;
                  return (
                    <button
                      key={menu.name}
                      type="button"
                      onClick={() => handleSelectDrink(menu.name)}
                      className={`flex items-center justify-between rounded-xl border px-3 py-2.5 text-left text-sm font-semibold transition-all ${
                        active
                          ? "border-[#2F5D46] bg-[#E8F1EB] text-[#244836] ring-1 ring-[#2F5D46]"
                          : "border-[#E3D9C8] bg-white text-[#2C2822] hover:border-[#B9CBBF]"
                      }`}
                    >
                      <div>
                        <div>{menu.name}</div>
                        {menu.iceOnly && (
                          <span className="text-[10px] font-medium text-blue-600">
                            ICE만 선택 가능
                          </span>
                        )}
                      </div>
                      {active && (
                        <Check className="h-4 w-4 shrink-0 text-[#2F5D46]" />
                      )}
                    </button>
                  );
                })}
              </div>

              <button
                type="button"
                onClick={() => handleSelectDrink(null)}
                className={`mt-1 w-full rounded-xl border px-3 py-2 text-xs font-semibold transition-all ${
                  selectedDrink === null
                    ? "border-[#7E7467] bg-[#EAE3D5] text-[#2C2822]"
                    : "border-[#E3D9C8] bg-white/70 text-[#73695D] hover:bg-[#EFE9DC]"
                }`}
              >
                미선택 (주문 비우기)
              </button>
            </div>

            {/* 온도 선택 */}
            <div className="mt-4 space-y-2">
              <div className="flex items-center justify-between">
                <p className="text-xs font-semibold text-[#665C50]">
                  2. 온도 선택 (HOT / ICE)
                </p>
                {iceOnlySelected && (
                  <span className="text-[11px] font-semibold text-blue-600">
                    * {selectedDrink}는 ICE 전용입니다
                  </span>
                )}
              </div>

              <div className="grid grid-cols-2 gap-2.5">
                <button
                  type="button"
                  disabled={!selectedDrink || iceOnlySelected}
                  onClick={() => handleSelectTemp("HOT")}
                  className={`flex items-center justify-center gap-1.5 rounded-xl border py-3 text-sm font-bold transition-all ${
                    !selectedDrink || iceOnlySelected
                      ? "cursor-not-allowed border-[#E7DEC9] bg-[#F2ECE0] text-[#B8AEA0]"
                      : selectedTemp === "HOT"
                      ? "border-rose-400 bg-rose-50 text-red-600 ring-1 ring-rose-400"
                      : "border-[#E3D9C8] bg-white text-red-600 hover:bg-rose-50/50"
                  }`}
                >
                  <Flame className="h-4 w-4" />
                  HOT (따뜻하게)
                </button>

                <button
                  type="button"
                  disabled={!selectedDrink}
                  onClick={() => handleSelectTemp("ICE")}
                  className={`flex items-center justify-center gap-1.5 rounded-xl border py-3 text-sm font-bold transition-all ${
                    !selectedDrink
                      ? "cursor-not-allowed border-[#E7DEC9] bg-[#F2ECE0] text-[#B8AEA0]"
                      : selectedTemp === "ICE"
                      ? "border-sky-400 bg-sky-50 text-blue-600 ring-1 ring-sky-400"
                      : "border-[#E3D9C8] bg-white text-blue-600 hover:bg-sky-50/50"
                  }`}
                >
                  <Snowflake className="h-4 w-4" />
                  ICE (차갑게)
                </button>
              </div>
            </div>

            {errorMessage && (
              <p className="mt-3 rounded-lg bg-red-50 px-3 py-2 text-xs font-medium text-red-600">
                {errorMessage}
              </p>
            )}

            <div className="mt-5 flex gap-2.5">
              <button
                type="button"
                onClick={closeEditModal}
                disabled={isSaving}
                className="flex-1 rounded-xl border border-[#DDD2C0] bg-white py-3 text-sm font-semibold text-[#5D5449] hover:bg-[#F2ECE0]"
              >
                취소
              </button>
              <button
                type="button"
                onClick={handleSave}
                disabled={isSaving}
                className="flex-1 rounded-xl bg-[#2F5D46] py-3 text-sm font-bold text-[#FAF7F0] shadow-sm transition-colors hover:bg-[#264C39] disabled:opacity-60"
              >
                {isSaving ? "저장 중..." : "저장하기"}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* 음료주문 리셋 비밀번호 모달 */}
      {isResetModalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-end justify-center bg-black/45 p-0 backdrop-blur-[1px] sm:items-center sm:p-4"
          onClick={closeResetModal}
        >
          <div
            className="w-full max-w-sm rounded-t-3xl border border-[#E3D9C8] bg-[#FAF7F0] p-5 shadow-xl sm:rounded-3xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="mb-3 flex items-center justify-between">
              <div className="flex items-center gap-2">
                <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-rose-100 text-red-600">
                  <RotateCcw className="h-4 w-4" />
                </span>
                <h3 className="text-base font-bold text-[#2C2822]">
                  음료주문 전체 리셋
                </h3>
              </div>
              <button
                type="button"
                onClick={closeResetModal}
                aria-label="닫기"
                className="flex h-8 w-8 items-center justify-center rounded-full bg-[#EDE6D8] text-[#5D5449] hover:bg-[#E2D8C6]"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <p className="text-xs leading-relaxed text-[#665C50]">
              모든 참가자(10명)의 음료 주문 내역이{" "}
              <span className="font-semibold text-[#2C2822]">미선택</span>으로
              초기화됩니다. 계속하려면 관리자 비밀번호를 입력해 주세요.
            </p>

            <form onSubmit={handleResetOrders} className="mt-4 space-y-3">
              <div>
                <label
                  htmlFor="reset-pin-input"
                  className="mb-1 block text-xs font-semibold text-[#5D5449]"
                >
                  비밀번호
                </label>
                <input
                  id="reset-pin-input"
                  type="password"
                  inputMode="numeric"
                  autoFocus
                  value={resetPassword}
                  onChange={(e) => {
                    setResetPassword(e.target.value);
                    setResetError(null);
                  }}
                  placeholder="비밀번호 입력"
                  className="w-full rounded-xl border border-[#DDD2C0] bg-white px-3 py-2.5 text-sm text-[#2C2822] placeholder:text-[#B4A999] focus:border-[#2F5D46] focus:outline-none"
                />
              </div>

              {resetError && (
                <p className="rounded-lg bg-red-50 px-3 py-2 text-xs font-medium text-red-600">
                  {resetError}
                </p>
              )}

              <div className="flex gap-2.5 pt-1">
                <button
                  type="button"
                  onClick={closeResetModal}
                  disabled={isResetting}
                  className="flex-1 rounded-xl border border-[#DDD2C0] bg-white py-2.5 text-sm font-semibold text-[#5D5449] hover:bg-[#F2ECE0]"
                >
                  취소
                </button>
                <button
                  type="submit"
                  disabled={isResetting}
                  className="flex-1 rounded-xl bg-red-600 py-2.5 text-sm font-bold text-white shadow-sm transition-colors hover:bg-red-700 disabled:opacity-60"
                >
                  {isResetting ? "리셋 중..." : "리셋하기"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
