import type { Metadata, Viewport } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "우리 모임 라운지 | 음료 사전주문 & 베스트사진 투표",
  description:
    "모임 참가자 음료 사전주문 집계 및 베스트사진 실시간 인기 투표 웹 앱",
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  maximumScale: 1,
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="ko">
      <body className="min-h-screen bg-[#f7f3eb] text-[#2c2822] antialiased">
        {children}
      </body>
    </html>
  );
}
