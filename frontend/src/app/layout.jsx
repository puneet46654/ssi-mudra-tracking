import { Suspense } from "react";
import { Toasts } from "@/components/ui/toast";
import { figtree, jetbrainsMono } from "@/lib/fonts";
import "./globals.css";

export const metadata = {
  description: "Follow every SSI Mudra instrument from RFID burn to store",
};

export const viewport = { themeColor: "#f4f6f8" };

export default function RootLayout({ children }) {
  return (
    <html lang="en" className={`${figtree.variable} ${jetbrainsMono.variable} antialiased`}>
      <body>
        <Suspense>{children}</Suspense>
        <Toasts />
      </body>
    </html>
  );
}
