import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "Contracampo — Operação por trás da operação",
  description: "Service desk interno, ativos, incidentes e mudanças controladas em uma única operação.",
  icons: {
    icon: "/favicon.svg",
    shortcut: "/favicon.svg",
  },
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="pt-BR">
      <body className="antialiased">{children}</body>
    </html>
  );
}
