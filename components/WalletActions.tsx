"use client";

import dynamic from "next/dynamic";
import { FormEvent, ReactNode, useCallback, useEffect, useState } from "react";
import { useConnection, useWallet } from "@solana/wallet-adapter-react";
import {
  LAMPORTS_PER_SOL,
  PublicKey,
  SystemProgram,
  Transaction,
} from "@solana/web3.js";
import nacl from "tweetnacl";
import bs58 from "bs58";
import { NETWORKS, Network, useNetwork } from "./WalletContextProvider";

// Rendered client-side only to avoid hydration mismatches
const WalletMultiButton = dynamic(
  async () => (await import("@solana/wallet-adapter-react-ui")).WalletMultiButton,
  { ssr: false }
);

type Result = { kind: "ok" | "error"; text: string; sig?: string } | null;

const short = (s: string, n = 6) => `${s.slice(0, n)}…${s.slice(-n)}`;
const explorer = (sig: string, network: Network) =>
  `https://explorer.solana.com/tx/${sig}${network === "mainnet-beta" ? "" : `?cluster=${network}`}`;

const netLabel = (n: Network) => NETWORKS.find((x) => x.id === n)?.label ?? n;

function Card(props: {
  accent: string;
  step: number;
  title: string;
  subtitle: string;
  children: ReactNode;
  result: Result;
}) {
  const { accent, step, title, subtitle, children, result } = props;
  const { network } = useNetwork();
  return (
    <section className="card">
      <div className="card-bar" style={{ background: `var(${accent})` }} />
      <div className="card-body">
        <div className="card-head">
          <span className="step" style={{ background: `var(${accent})` }}>
            {step}
          </span>
          <div>
            <h2>{title}</h2>
            <p className="muted">{subtitle}</p>
          </div>
        </div>
        {children}
        {result && (
          <div className={`result ${result.kind}`}>
            <span>{result.text}</span>
            {result.sig && (
              <a href={explorer(result.sig, network)} target="_blank" rel="noreferrer">
                View on Explorer ↗
              </a>
            )}
          </div>
        )}
      </div>
    </section>
  );
}

export default function WalletActions() {
  const { connection } = useConnection();
  const { network, setNetwork } = useNetwork();
  const { publicKey, connected, wallet, sendTransaction, signMessage } = useWallet();

  const [balance, setBalance] = useState<number | null>(null);
  const [busy, setBusy] = useState<string | null>(null);

  const [airdropRes, setAirdropRes] = useState<Result>(null);
  const [balanceRes, setBalanceRes] = useState<Result>(null);
  const [sendRes, setSendRes] = useState<Result>(null);
  const [signRes, setSignRes] = useState<Result>(null);

  const [recipient, setRecipient] = useState("");
  const [amount, setAmount] = useState("0.01");
  const [message, setMessage] = useState("Hello Solana! I own this wallet.");

  // Clear stale results when the network changes
  useEffect(() => {
    setAirdropRes(null);
    setBalanceRes(null);
    setSendRes(null);
    setSignRes(null);
    setBalance(null);
  }, [network]);

  /* ---------- 2. Show SOL balance (GET data from the blockchain) ---------- */
  const fetchBalance = useCallback(async () => {
    if (!publicKey) return;
    try {
      const lamports = await connection.getBalance(publicKey, "confirmed");
      setBalance(lamports / LAMPORTS_PER_SOL);
      setBalanceRes(null);
    } catch (e) {
      setBalanceRes({ kind: "error", text: errMsg(e) });
    }
  }, [connection, publicKey]);

  // Load balance on connect and keep it live via an account subscription
  useEffect(() => {
    if (!publicKey) {
      setBalance(null);
      return;
    }
    fetchBalance();
    const id = connection.onAccountChange(
      publicKey,
      (info) => setBalance(info.lamports / LAMPORTS_PER_SOL),
      "confirmed"
    );
    return () => {
      connection.removeAccountChangeListener(id);
    };
  }, [connection, publicKey, fetchBalance]);

  /* ---------- 1. Request airdrop ---------- */
  // The official faucet (faucet.solana.com) is a web app with GitHub login, so it can't be
  // called from code. We copy the connected address and open the faucet; the live balance
  // subscription below picks up the SOL as soon as it lands.
  async function requestAirdrop() {
    if (!publicKey || network === "mainnet-beta") return;
    let copied = false;
    try {
      await navigator.clipboard.writeText(publicKey.toBase58());
      copied = true;
    } catch {
      /* clipboard may be blocked; fall back to manual copy */
    }
    window.open("https://faucet.solana.com", "_blank", "noopener,noreferrer");
    setAirdropRes({
      kind: "ok",
      text: copied
        ? `Address copied. On the faucet, paste it, select ${netLabel(network)}, and confirm. Your balance here updates automatically.`
        : `Copy your address from the top of the page, paste it on the faucet, and select ${netLabel(network)}. Your balance here updates automatically.`,
    });
  }

  /* ---------- 3. Send a transaction (to the blockchain) ---------- */
  async function sendSol(e: FormEvent) {
    e.preventDefault();
    if (!publicKey) return;
    setSendRes(null);

    let to: PublicKey;
    try {
      to = new PublicKey(recipient.trim());
    } catch {
      setSendRes({ kind: "error", text: "Invalid recipient address." });
      return;
    }
    const sol = Number(amount);
    if (!Number.isFinite(sol) || sol <= 0) {
      setSendRes({ kind: "error", text: "Enter an amount greater than 0." });
      return;
    }

    setBusy("send");
    try {
      const tx = new Transaction().add(
        SystemProgram.transfer({
          fromPubkey: publicKey,
          toPubkey: to,
          lamports: Math.round(sol * LAMPORTS_PER_SOL),
        })
      );
      const sig = await sendTransaction(tx, connection);
      const latest = await connection.getLatestBlockhash();
      await connection.confirmTransaction({ signature: sig, ...latest }, "confirmed");
      setSendRes({ kind: "ok", text: `Sent ${sol} SOL to ${short(to.toBase58())}.`, sig });
      fetchBalance();
    } catch (err) {
      setSendRes({ kind: "error", text: errMsg(err) });
    } finally {
      setBusy(null);
    }
  }

  /* ---------- 4. Sign a message (verify wallet ownership) ---------- */
  async function signAndVerify() {
    if (!publicKey) return;
    if (!signMessage) {
      setSignRes({ kind: "error", text: "This wallet does not support message signing." });
      return;
    }
    setBusy("sign");
    setSignRes(null);
    try {
      const bytes = new TextEncoder().encode(message);
      const signature = await signMessage(bytes);
      const valid = nacl.sign.detached.verify(bytes, signature, publicKey.toBytes());
      setSignRes({
        kind: valid ? "ok" : "error",
        text: valid
          ? `Signature verified ✓  ${short(bs58.encode(signature), 8)}`
          : "Signature verification FAILED.",
      });
    } catch (err) {
      setSignRes({ kind: "error", text: errMsg(err) });
    } finally {
      setBusy(null);
    }
  }

  return (
    <>
      <header className="hero">
        <div>
          <h1>
            Nexus
          </h1>
          <p className="muted">
            Phantom · MetaMask · Backpack — running on <b>{netLabel(network)}</b>
          </p>
        </div>
        <div className="hero-right">
          <div className="net-switch" role="tablist" aria-label="Network">
            {NETWORKS.map((n) => (
              <button
                key={n.id}
                role="tab"
                aria-selected={network === n.id}
                className={network === n.id ? "active" : ""}
                onClick={() => setNetwork(n.id)}
              >
                {n.label}
              </button>
            ))}
          </div>
          <WalletMultiButton />
        </div>
      </header>

      {network === "mainnet-beta" && (
        <div className="warn">
          Mainnet uses real SOL — transactions are irreversible. Make sure your wallet is also set to mainnet.
        </div>
      )}

      {!connected || !publicKey ? (
        <div className="empty">
          <h2>Connect a wallet to get started</h2>
          <p className="muted">
            Use the button above. Phantom, Backpack and MetaMask (Solana) are detected automatically.
          </p>
        </div>
      ) : (
        <>
          <div className="account">
            <div>
              <span className="muted">{wallet?.adapter.name} connected</span>
              <code>{publicKey.toBase58()}</code>
            </div>
            <div className="bal">
              <span className="muted">Balance</span>
              <strong>{balance === null ? "…" : balance.toFixed(4)} SOL</strong>
            </div>
          </div>

          <div className="grid">
            <Card
              accent="--g1"
              step={1}
              title="Request Airdrop"
              subtitle={
                network === "mainnet-beta"
                  ? "No faucet on mainnet — switch to Devnet or Testnet"
                  : `Get ${netLabel(network)} SOL from faucet.solana.com`
              }
              result={airdropRes}
            >
              <button
                className="btn"
                style={{ background: "var(--g1)" }}
                disabled={!!busy || network === "mainnet-beta"}
                onClick={requestAirdrop}
              >
                Open Solana Faucet ↗
              </button>
            </Card>

            <Card
              accent="--g4"
              step={2}
              title="Show SOL Balance"
              subtitle="GET data from the blockchain"
              result={balanceRes}
            >
              <div className="big">{balance === null ? "…" : `${balance.toFixed(6)} SOL`}</div>
              <button className="btn" style={{ background: "var(--g4)" }} disabled={!!busy} onClick={fetchBalance}>
                Refresh
              </button>
            </Card>

            <Card
              accent="--g2"
              step={3}
              title="Send a Transaction"
              subtitle="Send SOL to another address"
              result={sendRes}
            >
              <form onSubmit={sendSol} className="form">
                <input
                  placeholder="Recipient address"
                  value={recipient}
                  onChange={(e) => setRecipient(e.target.value)}
                  spellCheck={false}
                />
                <input
                  placeholder="Amount (SOL)"
                  value={amount}
                  onChange={(e) => setAmount(e.target.value)}
                  inputMode="decimal"
                />
                <button className="btn" style={{ background: "var(--g2)" }} disabled={!!busy} type="submit">
                  {busy === "send" ? "Sending…" : "Send SOL"}
                </button>
              </form>
            </Card>

            <Card
              accent="--g5"
              step={4}
              title="Sign a Message"
              subtitle="Verify ownership of the wallet"
              result={signRes}
            >
              <div className="form">
                <textarea rows={3} value={message} onChange={(e) => setMessage(e.target.value)} />
                <button className="btn" style={{ background: "var(--g5)" }} disabled={!!busy} onClick={signAndVerify}>
                  {busy === "sign" ? "Waiting for wallet…" : "Sign & Verify"}
                </button>
              </div>
            </Card>
          </div>
        </>
      )}
    </>
  );
}

function errMsg(e: unknown): string {
  if (e instanceof Error) return e.message || e.name;
  return String(e);
}
