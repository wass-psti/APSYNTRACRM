import type { Metadata } from "next";
import "./globals.css";
export const metadata: Metadata = { title: "WASS/PSTI Inventory — Preview", description: "APSYNTRA inventory frontend demonstration with synthetic data." };
export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return <html lang="en"><body>{children}</body></html>;
}
