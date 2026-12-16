import type { Metadata } from "next";
import { Barlow_Condensed, Chakra_Petch, Rajdhani, Teko } from "next/font/google";
import localFont from "next/font/local";
import LayoutWrapper from "@/components/layout/LayoutWrapper";
import "./globals.css";

const geistSans = localFont({
  src: "./fonts/GeistVF.woff",
  variable: "--font-geist-sans",
  weight: "100 900",
});
const geistMono = localFont({
  src: "./fonts/GeistMonoVF.woff",
  variable: "--font-geist-mono",
  weight: "100 900",
});
const barlowCondensed = Barlow_Condensed({
  subsets: ["latin"],
  weight: ["600", "700", "800", "900"],
  display: "swap",
  variable: "--font-barlow-condensed",
});
const rajdhani = Rajdhani({
  subsets: ["latin"],
  weight: ["600", "700"],
  display: "swap",
  variable: "--font-rajdhani",
});
const teko = Teko({
  subsets: ["latin"],
  weight: ["600", "700"],
  display: "swap",
  variable: "--font-teko",
});
const chakraPetch = Chakra_Petch({
  subsets: ["latin"],
  weight: ["600", "700"],
  display: "swap",
  variable: "--font-chakra-petch",
});

export const metadata: Metadata = {
  title: "JamCric | Your Cricket. Your Score. Your Game.",
  description: "Live cricket scoring, teams, tournaments, and transparent broadcast overlays.",
  manifest: "/manifest.json",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en">
      <body className={`${geistSans.variable} ${geistMono.variable} ${barlowCondensed.variable} ${rajdhani.variable} ${teko.variable} ${chakraPetch.variable} antialiased`}>
        <LayoutWrapper>{children}</LayoutWrapper>
      </body>
    </html>
  );
}
