# Nexus

Connect **Phantom**, **MetaMask** (Solana) or **Backpack** and:

1. Request an airdrop (opens faucet.solana.com with your address copied)
2. Show SOL balance (live, via account subscription)
3. Send a transaction (SOL transfer)
4. Sign a message and verify it (proves wallet ownership)

## Run

```bash
npm install
npm run dev
# open http://localhost:3000
```

Use the Mainnet / Testnet / Devnet switch in the header (choice is remembered). Optional custom RPCs in `.env.local`:
`NEXT_PUBLIC_RPC_MAINNET`, `NEXT_PUBLIC_RPC_TESTNET`, `NEXT_PUBLIC_RPC_DEVNET` — the public mainnet RPC is heavily rate limited, so use your own for mainnet.

## Notes

- Some wallets keep their own network setting (e.g. Phantom's testnet mode); set it to match the network selected in the app.
- Phantom and Backpack use their adapters; MetaMask and any other Wallet Standard wallet are auto-detected.
  For MetaMask, enable Solana in the extension and switch it to a devnet/testnet account network if available.
- The faucet is the official web app (GitHub login required), so it opens in a new tab rather than being called from code.
- Theme colours live in `app/globals.css` (`--c1`…`--c7`, `--g1`…`--g7`).
