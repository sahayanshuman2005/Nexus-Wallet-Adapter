import type { Metadata } from "next";
import type { ReactNode } from "react";
import WalletContextProvider from "@/components/WalletContextProvider";
import "./globals.css";

export const metadata: Metadata = {
  title: "Nexus",
  description: "Connect Phantom, MetaMask or Backpack and interact with Solana devnet",
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en">
      <body>
        <WalletContextProvider>{children}</WalletContextProvider>
      </body>
    </html>
  );
}
