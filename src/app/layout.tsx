import type { Metadata } from "next";
import { Geist, Geist_Mono } from "next/font/google";
import Link from "next/link";
import { getUserAndRole } from "@/lib/supabase-server";
import "./globals.css";

const geistSans = Geist({
  variable: "--font-geist-sans",
  subsets: ["latin"],
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
});

export const metadata: Metadata = {
  title: "Afterglow '27 Ticketing",
  description: "Ticket booking and gate check-in for college fest event",
  icons: {
    icon: "/afterglow.svg",
  },
};

export default async function RootLayout({
  children,
}: LayoutProps<"/">) {
  const { user, role } = await getUserAndRole();

  return (
    <html
      lang="en"
      className={`${geistSans.variable} ${geistMono.variable} h-full antialiased`}
    >
      <body className="min-h-full flex flex-col">
        {/* Navigation */}
        <nav className="bg-background border-b border-border">
          <div className="mx-auto flex max-w-3xl items-center justify-between px-4 py-3">
            <Link href="/" className="text-xl font-bold text-foreground">
              Afterglow&nbsp;&apos;27
            </Link>
            <div className="flex items-center gap-3">
              {user && (
                <>
                  <Link href="/tickets" className="text-sm text-foreground hover:text-primary">
                    My ticket
                  </Link>
                  {(role === 'volunteer' || role === 'admin') && (
                    <Link href="/scan" className="text-sm text-foreground hover:text-primary">
                      Scan
                    </Link>
                  )}
                  {role === 'admin' && (
                    <Link href="/admin" className="text-sm text-foreground hover:text-primary">
                      Admin
                    </Link>
                  )}
                </>
              )}
              {!user ? (
                <Link href="/login" className="text-sm text-foreground hover:text-primary">
                  Login
                </Link>
              ) : (
                <form action="/api/signout" method="post">
                  <button type="submit" className="text-sm text-foreground hover:text-primary underline">
                    Sign out
                  </button>
                </form>
              )}
            </div>
          </div>
        </nav>

        {/* Main content */}
        <main className="flex-1">{children}</main>
      </body>
    </html>
  );
}