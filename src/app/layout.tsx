import type { Metadata } from "next";
import type { ReactNode } from "react";
import Link from "next/link";
import "./globals.css";

export const metadata: Metadata = {
  title: "Pharmacy Assistance",
  description: "Inventory, WhatsApp-style assistant, orders (demo)",
};

function NavLink({ href, children }: { href: string; children: ReactNode }) {
  return (
    <Link
      href={href}
      className="rounded-md px-3 py-2 text-sm font-medium text-slate-600 transition hover:bg-slate-100 hover:text-slate-900"
    >
      {children}
    </Link>
  );
}

export default function RootLayout({
  children,
}: Readonly<{
  children: ReactNode;
}>) {
  return (
    <html lang="en">
      <body className="min-h-screen antialiased">
        <header className="border-b border-slate-200 bg-white">
          <div className="mx-auto flex max-w-5xl items-center justify-between gap-4 px-4 py-3">
            <Link href="/" className="text-lg font-semibold text-teal-700">
              Pharmacy Assistance
            </Link>
            <nav className="flex flex-wrap items-center gap-1">
              <NavLink href="/">Dashboard</NavLink>
              <NavLink href="/inventory">Inventory</NavLink>
              <NavLink href="/orders">Orders</NavLink>
              <NavLink href="/whatsapp">WhatsApp simulator</NavLink>
            </nav>
          </div>
        </header>
        <main className="mx-auto max-w-5xl px-4 py-8">{children}</main>
      </body>
    </html>
  );
}
