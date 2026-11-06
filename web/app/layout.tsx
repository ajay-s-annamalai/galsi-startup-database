import type { Metadata } from "next";
import "./globals.css";
export const metadata: Metadata = { title: "GALSI · Customer Dashboard", description: "Customer company profiles and contact directory", robots: { index: false, follow: false } };
export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) { return <html lang="en"><body>{children}</body></html>; }
