"use client";

import {
  ReactNode,
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
} from "react";
import { ConnectionProvider, WalletProvider } from "@solana/wallet-adapter-react";
import { WalletModalProvider } from "@solana/wallet-adapter-react-ui";
import { PhantomWalletAdapter } from "@solana/wallet-adapter-phantom";
import { BackpackWalletAdapter } from "@solana/wallet-adapter-backpack";
import { clusterApiUrl } from "@solana/web3.js";

import "@solana/wallet-adapter-react-ui/styles.css";

export type Network = "devnet" | "testnet" | "mainnet-beta";

export const NETWORKS: { id: Network; label: string }[] = [
  { id: "mainnet-beta", label: "Mainnet" },
  { id: "testnet", label: "Testnet" },
  { id: "devnet", label: "Devnet" },
];

// Optional custom RPC per network (the public mainnet RPC is heavily rate limited)
const ENV_RPC: Record<Network, string | undefined> = {
  "mainnet-beta": process.env.NEXT_PUBLIC_RPC_MAINNET,
  testnet: process.env.NEXT_PUBLIC_RPC_TESTNET,
  devnet: process.env.NEXT_PUBLIC_RPC_DEVNET,
};

const STORAGE_KEY = "solana-dapp-network";

const NetworkContext = createContext<{
  network: Network;
  setNetwork: (n: Network) => void;
}>({ network: "devnet", setNetwork: () => {} });

export const useNetwork = () => useContext(NetworkContext);

/**
 * Wallet support:
 *  - Phantom  -> explicit adapter (+ Wallet Standard auto-detect)
 *  - Backpack -> explicit adapter (+ Wallet Standard auto-detect)
 *  - MetaMask -> detected automatically through the Wallet Standard
 *                (MetaMask exposes its Solana support that way, so no adapter package is needed)
 * Any other Wallet Standard wallet (Solflare, etc.) shows up automatically too.
 */
export default function WalletContextProvider({ children }: { children: ReactNode }) {
  const [network, setNetworkState] = useState<Network>("devnet");

  // Restore the last chosen network
  useEffect(() => {
    try {
      const saved = localStorage.getItem(STORAGE_KEY) as Network | null;
      if (saved && NETWORKS.some((n) => n.id === saved)) setNetworkState(saved);
    } catch {
      /* storage unavailable */
    }
  }, []);

  const setNetwork = useCallback((n: Network) => {
    setNetworkState(n);
    try {
      localStorage.setItem(STORAGE_KEY, n);
    } catch {
      /* storage unavailable */
    }
  }, []);

  const endpoint = useMemo(
    () => ENV_RPC[network] ?? clusterApiUrl(network),
    [network]
  );

  const wallets = useMemo(
    () => [new PhantomWalletAdapter(), new BackpackWalletAdapter()],
    []
  );

  return (
    <NetworkContext.Provider value={{ network, setNetwork }}>
      <ConnectionProvider endpoint={endpoint}>
        <WalletProvider wallets={wallets} autoConnect>
          <WalletModalProvider>{children}</WalletModalProvider>
        </WalletProvider>
      </ConnectionProvider>
    </NetworkContext.Provider>
  );
}
