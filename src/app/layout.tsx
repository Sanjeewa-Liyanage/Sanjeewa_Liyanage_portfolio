import type { Metadata } from "next";
import { Geist, Geist_Mono } from "next/font/google";
import "./globals.css";

const geistSans = Geist({
  variable: "--font-geist-sans",
  subsets: ["latin"],
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
});

import AdminOverlay from "@/components/AdminOverlay";

export const metadata: Metadata = {
  metadataBase: new URL("https://sanjeewa-liyanage.netlify.app/"),
  title: {
    default: "Sanjeewa Liyanage | Prabath Sanjeewa | Full Stack Developer",
    template: "%s | Sanjeewa Liyanage"
  },
  description: "Portfolio of Sanjeewa Liyanage (Prabath Sanjeewa Liyanage). Full-Stack Developer and IT undergraduate at Uva Wellassa University. Experienced at UnicusX, Web Wizards, and CSI Dev Team. Creator of The Maths Class LMS and Stock Analyzing Python Model.",
  keywords: [
    "Sanjeewa Liyanage", 
    "Prabath Sanjeewa", 
    "Prabath Liyanage", 
    "Prabath Sanjeewa Liyanage", 
    "The Maths Class", 
    "Full Stack Developer Sri Lanka",
    "Uva Wellassa University of Sri Lanka",
    "Esoft Metro College Jaela",
    "UnicusX Private Limited",
    "Web Wizards",
    "MCS Computer Systems",
    "CSI Dev Team"
  ],
  authors: [{ name: "Sanjeewa Liyanage", url: "https://sanjeewa-liyanage.netlify.app/" }],
  creator: "Sanjeewa Liyanage",
  openGraph: {
    type: "website",
    locale: "en_US",
    url: "https://sanjeewa-liyanage.netlify.app/",
    title: "Sanjeewa Liyanage (Prabath Sanjeewa) | Full Stack Developer",
    description: "Portfolio of Sanjeewa Liyanage. Full-Stack Developer and IT undergraduate at Uva Wellassa University of Sri Lanka.",
    siteName: "Sanjeewa Liyanage Portfolio",
  },
  twitter: {
    card: "summary_large_image",
    title: "Sanjeewa Liyanage (Prabath Sanjeewa) | Full Stack Developer",
    description: "Portfolio of Sanjeewa Liyanage. Full-Stack Developer and IT undergraduate at Uva Wellassa University of Sri Lanka.",
  },
  alternates: {
    canonical: "https://sanjeewa-liyanage.netlify.app/"
  },
  verification: {
    google: "ww4_nUKEpfUBEbA7Ca5gW4Y67TJfnfJv7xbm3w0ERtg",
  }
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html
      lang="en"
      className={`${geistSans.variable} ${geistMono.variable} h-full antialiased`}
    >
      <body className="min-h-full flex flex-col">
        {children}
        <AdminOverlay />
      </body>
    </html>
  );
}
