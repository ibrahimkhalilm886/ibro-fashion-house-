import type { Metadata } from "next";
import { DM_Sans, Hind_Siliguri, Playfair_Display } from "next/font/google";
import "./globals.css";

const dmSans = DM_Sans({
  subsets: ["latin"],
  weight: ["400", "500", "700"],
  variable: "--font-dm-sans",
  display: "swap",
});

const hindSiliguri = Hind_Siliguri({
  subsets: ["bengali", "latin"],
  weight: ["400", "500", "600", "700"],
  variable: "--font-hind-siliguri",
  display: "swap",
});

const playfairDisplay = Playfair_Display({
  subsets: ["latin"],
  weight: ["500"],
  style: ["normal", "italic"],
  variable: "--font-playfair",
  display: "swap",
});

export const metadata: Metadata = {
  title: "IBRO Fashion House",
  description: "Modern fashion for everyday confidence.",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html
      lang="bn"
      suppressHydrationWarning
      className={`${dmSans.variable} ${hindSiliguri.variable} ${playfairDisplay.variable}`}
    >
      <body className="bg-[#fcf9f7] text-[#26211f] antialiased overflow-x-hidden">
        {children}
      </body>
    </html>
  );
}
