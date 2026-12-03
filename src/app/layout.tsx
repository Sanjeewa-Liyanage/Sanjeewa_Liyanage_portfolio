import type { Metadata } from "next";
import { Geist, Geist_Mono } from "next/font/google";
import { SITE_DESCRIPTION, SITE_NAME, SITE_URL } from "@/lib/site";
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
  metadataBase: new URL(SITE_URL),
  title: {
    default: "Sanjeewa Liyanage | Full-Stack Developer",
    template: "%s | Sanjeewa Liyanage"
  },
  description: SITE_DESCRIPTION,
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
  authors: [{ name: "Sanjeewa Liyanage", url: SITE_URL }],
  creator: "Sanjeewa Liyanage",
  publisher: "Sanjeewa Liyanage",
  openGraph: {
    type: "website",
    locale: "en_US",
    url: SITE_URL,
    title: "Sanjeewa Liyanage | Full-Stack Developer",
    description: SITE_DESCRIPTION,
    siteName: SITE_NAME,
  },
  twitter: {
    card: "summary_large_image",
    title: "Sanjeewa Liyanage | Full-Stack Developer",
    description: SITE_DESCRIPTION,
  },
  alternates: {
    canonical: "/"
  },
  robots: {
    index: true,
    follow: true,
    googleBot: {
      index: true,
      follow: true,
      "max-image-preview": "large",
      "max-snippet": -1,
      "max-video-preview": -1,
    },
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
