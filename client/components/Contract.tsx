"use client";

import { useState, useCallback } from "react";
import {
  initBridge,
  depositToken,
  withdrawToken,
  initiateBridgeTransfer,
  getVaultBalance,
  getTotalLocked,
  getBridgeTransfer,
  CONTRACT_ADDRESS,
} from "@/hooks/contract";
import { AnimatedCard } from "@/components/ui/animated-card";
import { Spotlight } from "@/components/ui/spotlight";
import { ShimmerButton } from "@/components/ui/shimmer-button";
import { Badge } from "@/components/ui/badge";
import { cn } from "@/lib/utils";

// ── Icons ────────────────────────────────────────────────────

function SpinnerIcon() {
  return (
    <svg className="animate-spin" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5">
      <path d="M21 12a9 9 0 1 1-6.219-8.56" />
    </svg>
  );
}

function WalletIcon() {
  return (
    <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <path d="M21 12V7H5a2 2 0 0 1 0-4h14v4" />
      <path d="M3 5v14a2 2 0 0 0 2 2h16v-5" />
      <path d="M18 12a2 2 0 0 0 0 4h4v-4Z" />
    </svg>
  );
}

function ArrowRightIcon() {
  return (
    <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <path d="M5 12h14" />
      <path d="m12 5 7 7-7 7" />
    </svg>
  );
}

function ArrowDownIcon() {
  return (
    <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <path d="M12 5v14" />
      <path d="m19 12-7 7-7-7" />
    </svg>
  );
}

function RefreshIcon() {
  return (
    <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <path d="M3 12a9 9 0 0 1 9-9 9.75 9.75 0 0 1 6.74 2.74L21 8" />
      <path d="M21 3v5h-5" />
      <path d="M21 12a9 9 0 0 1-9 9 9.75 9.75 0 0 1-6.74-2.74L3 16" />
      <path d="M8 16H3v5" />
    </svg>
  );
}

function LinkIcon() {
  return (
    <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <path d="M10 13a5 5 0 0 0 7.54.54l3-3a5 5 0 0 0-7.07-7.07l-1.72 1.71" />
      <path d="M14 11a5 5 0 0 0-7.54-.54l-3 3a5 5 0 0 0 7.07 7.07l1.71-1.71" />
    </svg>
  );
}

function CheckIcon() {
  return (
    <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
      <polyline points="20 6 9 17 4 12" />
    </svg>
  );
}

function AlertIcon() {
  return (
    <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <circle cx="12" cy="12" r="10" />
      <line x1="12" y1="8" x2="12" y2="12" />
      <line x1="12" y1="16" x2="12.01" y2="16" />
    </svg>
  );
}

// ── Styled Input ─────────────────────────────────────────────

function Input({
  label,
  ...props
}: { label: string } & React.InputHTMLAttributes<HTMLInputElement>) {
  return (
    <div className="space-y-2">
      <label className="block text-[11px] font-medium uppercase tracking-wider text-white/30">
        {label}
      </label>
      <div className="group rounded-xl border border-white/[0.06] bg-white/[0.02] p-px transition-all focus-within:border-[#f093fb]/30 focus-within:shadow-[0_0_20px_rgba(240,147,251,0.08)]">
        <input
          {...props}
          className="w-full rounded-[11px] bg-transparent px-4 py-3 font-mono text-sm text-white/90 placeholder:text-white/15 outline-none"
        />
      </div>
    </div>
  );
}

// ── Method Signature ─────────────────────────────────────────

function MethodSignature({
  name,
  params,
  returns,
  color,
}: {
  name: string;
  params: string;
  returns?: string;
  color: string;
}) {
  return (
    <div className="flex items-center gap-2 rounded-xl border border-white/[0.04] bg-white/[0.02] px-4 py-3 font-mono text-sm">
      <span style={{ color }} className="font-semibold">fn</span>
      <span className="text-white/70">{name}</span>
      <span className="text-white/20 text-xs">{params}</span>
      {returns && (
        <span className="ml-auto text-white/15 text-[10px]">{returns}</span>
      )}
    </div>
  );
}

// ── Main Component ───────────────────────────────────────────

type Tab = "deposit" | "withdraw" | "bridge" | "stats";

interface ContractUIProps {
  walletAddress: string | null;
  onConnect: () => void;
  isConnecting: boolean;
}

export default function ContractUI({ walletAddress, onConnect, isConnecting }: ContractUIProps) {
  const [activeTab, setActiveTab] = useState<Tab>("deposit");
  const [error, setError] = useState<string | null>(null);
  const [txStatus, setTxStatus] = useState<string | null>(null);

  // Deposit state
  const [tokenAddr, setTokenAddr] = useState("");
  const [depositAmount, setDepositAmount] = useState("");
  const [isDepositing, setIsDepositing] = useState(false);

  // Withdraw state
  const [withdrawAmount, setWithdrawAmount] = useState("");
  const [isWithdrawing, setIsWithdrawing] = useState(false);

  // Bridge state
  const [bridgeDest, setBridgeDest] = useState("");
  const [bridgeAmount, setBridgeAmount] = useState("");
  const [bridgeTransferId, setBridgeTransferId] = useState<number | null>(null);
  const [isBridging, setIsBridging] = useState(false);

  // Stats state
  const [totalLocked, setTotalLocked] = useState<bigint | null>(null);
  const [vaultBalance, setVaultBalance] = useState<bigint | null>(null);
  const [isLoadingStats, setIsLoadingStats] = useState(false);

  const truncate = (addr: string) => `${addr.slice(0, 6)}...${addr.slice(-4)}`;

  const formatAmount = (amount: bigint | null | undefined) => {
    if (amount === null || amount === undefined) return "0";
    return amount.toString();
  };

  const handleDeposit = useCallback(async () => {
    if (!walletAddress) return setError("Connect wallet first");
    if (!tokenAddr.trim() || !depositAmount.trim()) return setError("Fill in all fields");
    const amount = BigInt(depositAmount.trim());
    if (amount <= BigInt(0)) return setError("Amount must be positive");
    
    setError(null);
    setIsDepositing(true);
    setTxStatus("Awaiting signature...");
    try {
      await depositToken(walletAddress, tokenAddr.trim(), amount);
      setTxStatus("Tokens deposited to vault!");
      setDepositAmount("");
      setTimeout(() => setTxStatus(null), 5000);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : "Transaction failed");
      setTxStatus(null);
    } finally {
      setIsDepositing(false);
    }
  }, [walletAddress, tokenAddr, depositAmount]);

  const handleWithdraw = useCallback(async () => {
    if (!walletAddress) return setError("Connect wallet first");
    if (!tokenAddr.trim() || !withdrawAmount.trim()) return setError("Fill in all fields");
    const amount = BigInt(withdrawAmount.trim());
    if (amount <= BigInt(0)) return setError("Amount must be positive");
    
    setError(null);
    setIsWithdrawing(true);
    setTxStatus("Awaiting signature...");
    try {
      await withdrawToken(walletAddress, tokenAddr.trim(), amount);
      setTxStatus("Tokens withdrawn from vault!");
      setWithdrawAmount("");
      setTimeout(() => setTxStatus(null), 5000);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : "Transaction failed");
      setTxStatus(null);
    } finally {
      setIsWithdrawing(false);
    }
  }, [walletAddress, tokenAddr, withdrawAmount]);

  const handleBridge = useCallback(async () => {
    if (!walletAddress) return setError("Connect wallet first");
    if (!tokenAddr.trim() || !bridgeAmount.trim() || !bridgeDest.trim()) return setError("Fill in all fields");
    const amount = BigInt(bridgeAmount.trim());
    if (amount <= BigInt(0)) return setError("Amount must be positive");
    
    setError(null);
    setIsBridging(true);
    setTxStatus("Initiating bridge transfer...");
    try {
      const transferId = await initiateBridgeTransfer(walletAddress, tokenAddr.trim(), amount, bridgeDest.trim());
      setBridgeTransferId(transferId);
      setTxStatus(`Bridge transfer initiated! Transfer ID: ${transferId}`);
      setBridgeAmount("");
      setTimeout(() => setTxStatus(null), 8000);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : "Transaction failed");
      setTxStatus(null);
    } finally {
      setIsBridging(false);
    }
  }, [walletAddress, tokenAddr, bridgeAmount, bridgeDest]);

  const handleLoadStats = useCallback(async () => {
    if (!walletAddress) return setError("Connect wallet first");
    setError(null);
    setIsLoadingStats(true);
    try {
      const [locked, balance] = await Promise.all([
        getTotalLocked(),
        getVaultBalance(walletAddress)
      ]);
      setTotalLocked(locked);
      setVaultBalance(balance);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : "Query failed");
    } finally {
      setIsLoadingStats(false);
    }
  }, [walletAddress]);

  const tabs: { key: Tab; label: string; icon: React.ReactNode; color: string }[] = [
    { key: "deposit", label: "Deposit", icon: <ArrowDownIcon />, color: "#34d399" },
    { key: "withdraw", label: "Withdraw", icon: <ArrowRightIcon />, color: "#f093fb" },
    { key: "bridge", label: "Bridge", icon: <LinkIcon />, color: "#f5576c" },
    { key: "stats", label: "Stats", icon: <RefreshIcon />, color: "#4fc3f7" },
  ];

  return (
    <div className="w-full max-w-2xl animate-fade-in-up-delayed">
      {/* Toasts */}
      {error && (
        <div className="mb-4 flex items-start gap-3 rounded-xl border border-[#f87171]/15 bg-[#f87171]/[0.05] px-4 py-3 backdrop-blur-sm animate-slide-down">
          <span className="mt-0.5 text-[#f87171]"><AlertIcon /></span>
          <div className="min-w-0 flex-1">
            <p className="text-sm font-medium text-[#f87171]/90">Error</p>
            <p className="text-xs text-[#f87171]/50 mt-0.5 break-all">{error}</p>
          </div>
          <button onClick={() => setError(null)} className="shrink-0 text-[#f87171]/30 hover:text-[#f87171]/70 text-lg leading-none">&times;</button>
        </div>
      )}

      {txStatus && (
        <div className="mb-4 flex items-center gap-3 rounded-xl border border-[#34d399]/15 bg-[#34d399]/[0.05] px-4 py-3 backdrop-blur-sm shadow-[0_0_30px_rgba(52,211,153,0.05)] animate-slide-down">
          <span className="text-[#34d399]">
            {txStatus.includes("on-chain") || txStatus.includes("initiated") || txStatus.includes("deposited") || txStatus.includes("withdrawn") || txStatus.includes("Transfer ID") ? <CheckIcon /> : <SpinnerIcon />}
          </span>
          <span className="text-sm text-[#34d399]/90">{txStatus}</span>
        </div>
      )}

      {/* Main Card */}
      <Spotlight className="rounded-2xl">
        <AnimatedCard className="p-0" containerClassName="rounded-2xl">
          {/* Header */}
          <div className="flex items-center justify-between border-b border-white/[0.06] px-6 py-4">
            <div className="flex items-center gap-3">
              <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-gradient-to-br from-[#f093fb]/20 to-[#f5576c]/20 border border-white/[0.06]">
                <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className="text-[#f093fb]">
                  <path d="M12 2L2 7l10 5 10-5-10-5z" />
                  <path d="M2 17l10 5 10-5" />
                  <path d="M2 12l10 5 10-5" />
                </svg>
              </div>
              <div>
                <h3 className="text-sm font-semibold text-white/90">Token Bridge</h3>
                <p className="text-[10px] text-white/25 font-mono mt-0.5">{truncate(CONTRACT_ADDRESS)}</p>
              </div>
            </div>
            <Badge variant="info" className="text-[10px]">Soroban</Badge>
          </div>

          {/* Tabs */}
          <div className="flex border-b border-white/[0.06] px-2">
            {tabs.map((t) => (
              <button
                key={t.key}
                onClick={() => { setActiveTab(t.key); setError(null); setBridgeTransferId(null); }}
                className={cn(
                  "relative flex items-center gap-2 px-5 py-3.5 text-sm font-medium transition-all",
                  activeTab === t.key ? "text-white/90" : "text-white/35 hover:text-white/55"
                )}
              >
                <span style={activeTab === t.key ? { color: t.color } : undefined}>{t.icon}</span>
                {t.label}
                {activeTab === t.key && (
                  <span
                    className="absolute bottom-0 left-2 right-2 h-[2px] rounded-full transition-all"
                    style={{ background: `linear-gradient(to right, ${t.color}, ${t.color}66)` }}
                  />
                )}
              </button>
            ))}
          </div>

          {/* Tab Content */}
          <div className="p-6">
            {/* Deposit */}
            {activeTab === "deposit" && (
              <div className="space-y-5">
                <MethodSignature name="deposit" params="(token: Address, amount: i128)" color="#34d399" />
                <Input label="Token Address" value={tokenAddr} onChange={(e) => setTokenAddr(e.target.value)} placeholder="e.g. CA... (SOROBAN TOKEN)" />
                <Input label="Amount" type="number" value={depositAmount} onChange={(e) => setDepositAmount(e.target.value)} placeholder="e.g. 1000" />
                {walletAddress ? (
                  <ShimmerButton onClick={handleDeposit} disabled={isDepositing} shimmerColor="#34d399" className="w-full">
                    {isDepositing ? <><SpinnerIcon /> Depositing...</> : <><ArrowDownIcon /> Deposit to Vault</>}
                  </ShimmerButton>
                ) : (
                  <button
                    onClick={onConnect}
                    disabled={isConnecting}
                    className="w-full rounded-xl border border-dashed border-[#34d399]/20 bg-[#34d399]/[0.03] py-4 text-sm text-[#34d399]/60 hover:border-[#34d399]/30 hover:text-[#34d399]/80 active:scale-[0.99] transition-all disabled:opacity-50"
                  >
                    Connect wallet to deposit tokens
                  </button>
                )}
              </div>
            )}

            {/* Withdraw */}
            {activeTab === "withdraw" && (
              <div className="space-y-5">
                <MethodSignature name="withdraw" params="(token: Address, amount: i128)" color="#f093fb" />
                <Input label="Token Address" value={tokenAddr} onChange={(e) => setTokenAddr(e.target.value)} placeholder="e.g. CA... (SOROBAN TOKEN)" />
                <Input label="Amount" type="number" value={withdrawAmount} onChange={(e) => setWithdrawAmount(e.target.value)} placeholder="e.g. 500" />
                {walletAddress ? (
                  <ShimmerButton onClick={handleWithdraw} disabled={isWithdrawing} shimmerColor="#f093fb" className="w-full">
                    {isWithdrawing ? <><SpinnerIcon /> Withdrawing...</> : <><ArrowRightIcon /> Withdraw from Vault</>}
                  </ShimmerButton>
                ) : (
                  <button
                    onClick={onConnect}
                    disabled={isConnecting}
                    className="w-full rounded-xl border border-dashed border-[#f093fb]/20 bg-[#f093fb]/[0.03] py-4 text-sm text-[#f093fb]/60 hover:border-[#f093fb]/30 hover:text-[#f093fb]/80 active:scale-[0.99] transition-all disabled:opacity-50"
                  >
                    Connect wallet to withdraw tokens
                  </button>
                )}
              </div>
            )}

            {/* Bridge */}
            {activeTab === "bridge" && (
              <div className="space-y-5">
                <MethodSignature name="initiate_bridge" params="(token, amount, dest) -> u64" color="#f5576c" />
                <Input label="Token Address" value={tokenAddr} onChange={(e) => setTokenAddr(e.target.value)} placeholder="e.g. CA... (SOROBAN TOKEN)" />
                <Input label="Amount" type="number" value={bridgeAmount} onChange={(e) => setBridgeAmount(e.target.value)} placeholder="e.g. 1000" />
                <Input label="Destination Chain" value={bridgeDest} onChange={(e) => setBridgeDest(e.target.value)} placeholder="e.g. ethereum:0xABC123" />
                
                {bridgeTransferId && (
                  <div className="rounded-xl border border-[#f5576c]/20 bg-[#f5576c]/[0.05] px-4 py-3 animate-fade-in-up">
                    <div className="flex items-center justify-between">
                      <span className="text-[10px] font-medium uppercase tracking-wider text-white/25">Transfer ID</span>
                      <span className="font-mono text-lg text-[#f5576c]">{bridgeTransferId}</span>
                    </div>
                    <p className="text-xs text-white/40 mt-2">Save this ID to complete your bridge transfer</p>
                  </div>
                )}

                {walletAddress ? (
                  <ShimmerButton onClick={handleBridge} disabled={isBridging} shimmerColor="#f5576c" className="w-full">
                    {isBridging ? <><SpinnerIcon /> Initiating...</> : <><LinkIcon /> Initiate Bridge Transfer</>}
                  </ShimmerButton>
                ) : (
                  <button
                    onClick={onConnect}
                    disabled={isConnecting}
                    className="w-full rounded-xl border border-dashed border-[#f5576c]/20 bg-[#f5576c]/[0.03] py-4 text-sm text-[#f5576c]/60 hover:border-[#f5576c]/30 hover:text-[#f5576c]/80 active:scale-[0.99] transition-all disabled:opacity-50"
                  >
                    Connect wallet to bridge tokens
                  </button>
                )}
              </div>
            )}

            {/* Stats */}
            {activeTab === "stats" && (
              <div className="space-y-5">
                <MethodSignature name="get_vault_balance / get_total_locked" params="(user?: Address)" returns="-> i128" color="#4fc3f7" />
                
                <div className="grid grid-cols-2 gap-4">
                  <div className="rounded-xl border border-white/[0.06] bg-white/[0.02] p-4">
                    <span className="text-[10px] font-medium uppercase tracking-wider text-white/25">Your Balance</span>
                    <p className="font-mono text-2xl text-white/80 mt-2">{formatAmount(vaultBalance)}</p>
                  </div>
                  <div className="rounded-xl border border-white/[0.06] bg-white/[0.02] p-4">
                    <span className="text-[10px] font-medium uppercase tracking-wider text-white/25">Total Locked</span>
                    <p className="font-mono text-2xl text-white/80 mt-2">{formatAmount(totalLocked)}</p>
                  </div>
                </div>

                {walletAddress ? (
                  <ShimmerButton onClick={handleLoadStats} disabled={isLoadingStats} shimmerColor="#4fc3f7" className="w-full">
                    {isLoadingStats ? <><SpinnerIcon /> Loading...</> : <><RefreshIcon /> Refresh Stats</>}
                  </ShimmerButton>
                ) : (
                  <button
                    onClick={onConnect}
                    disabled={isConnecting}
                    className="w-full rounded-xl border border-dashed border-[#4fc3f7]/20 bg-[#4fc3f7]/[0.03] py-4 text-sm text-[#4fc3f7]/60 hover:border-[#4fc3f7]/30 hover:text-[#4fc3f7]/80 active:scale-[0.99] transition-all disabled:opacity-50"
                  >
                    Connect wallet to view stats
                  </button>
                )}
              </div>
            )}
          </div>

          {/* Footer */}
          <div className="border-t border-white/[0.04] px-6 py-3 flex items-center justify-between">
            <p className="text-[10px] text-white/15">TokenBridge &middot; Soroban</p>
            <div className="flex items-center gap-2">
              {["Deposit", "Withdraw", "Bridge"].map((s, i) => (
                <span key={s} className="flex items-center gap-1.5">
                  <span className="h-1 w-1 rounded-full bg-white/20" />
                  <span className="font-mono text-[9px] text-white/15">{s}</span>
                  {i < 2 && <span className="text-white/10 text-[8px]">&rarr;</span>}
                </span>
              ))}
            </div>
          </div>
        </AnimatedCard>
      </Spotlight>
    </div>
  );
}
