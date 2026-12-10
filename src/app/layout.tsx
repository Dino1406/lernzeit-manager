import type { Metadata } from "next";
import "./globals.css";
import { Providers } from "@/trpc/react";

export const metadata: Metadata = {
  title: "Lernzeit-Manager",
  description: "Lernziele planen, ungestörte Lernzeit messen und Zielerreichung reflektieren.",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="de">
      <body>
        <Providers>{children}</Providers>
      </body>
    </html>
  );
}
