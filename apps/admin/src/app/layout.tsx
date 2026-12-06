import type { Metadata } from "next";
import localFont from "next/font/local";
import { Suspense } from "react";
import { AuthProvider } from "@/lib/auth";
import { LanguageProvider } from "@/lib/language";
import "./globals.css";

const inter = localFont({
  src: "../../public/brand/fonts/Inter-Variable.ttf",
  variable: "--font-inter",
  weight: "100 900",
});

const sora = localFont({
  src: "../../public/brand/fonts/Sora-Variable.ttf",
  variable: "--font-sora",
  weight: "100 800",
});

export const metadata: Metadata = {
  description: "People, Opportunities, Growth. Administration console.",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en" className={`${inter.variable} ${sora.variable}`}>
      <body>
        <LanguageProvider>
          <Suspense>
            <AuthProvider>{children}</AuthProvider>
          </Suspense>
        </LanguageProvider>
      </body>
    </html>
  );
}
