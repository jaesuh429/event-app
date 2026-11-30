import type { DrinkMenuItem } from "./types";

export const PARTICIPANTS: readonly string[] = [
  "차재근",
  "최효섬",
  "박재서",
  "김기분",
  "박정주",
  "진현정",
  "차종만",
  "이태규",
  "지형준",
  "김재희",
] as const;

export const DRINK_MENUS: readonly DrinkMenuItem[] = [
  { name: "아메리카노", iceOnly: false },
  { name: "라떼", iceOnly: false },
  { name: "애플초", iceOnly: false },
  { name: "레몬 아이스티", iceOnly: true },
  { name: "복숭아 아이스티", iceOnly: true },
  { name: "솔잎차", iceOnly: false },
] as const;

export const MAX_PHOTOS_PER_POST = 10;

export function getMenuByName(name: string | null): DrinkMenuItem | undefined {
  if (!name) return undefined;
  return DRINK_MENUS.find((menu) => menu.name === name);
}

export function isIceOnlyMenu(name: string | null): boolean {
  return Boolean(getMenuByName(name)?.iceOnly);
}
