import type { Metadata } from "next";
import "./globals.css";
export const metadata: Metadata = { title: "HomeOpt | Mortgage Calculator", description: "Compare mortgage down payments and discount points with HomeOpt." };
export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return <html lang="en"><body>{children}</body></html>;
}
