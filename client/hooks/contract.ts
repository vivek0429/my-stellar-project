"use client";

import {
  Contract,
  Networks,
  TransactionBuilder,
  Keypair,
  xdr,
  Address,
  nativeToScVal,
  scValToNative,
  rpc,
} from "@stellar/stellar-sdk";
import {
  isConnected,
  getAddress,
  signTransaction,
  setAllowed,
  isAllowed,
  requestAccess,
} from "@stellar/freighter-api";

// ============================================================
// CONSTANTS — Update these for your contract
// ============================================================

/** Your deployed Soroban contract ID */
export const CONTRACT_ADDRESS =
  "CDJVMAX34YRCQ5JFC6SIOQOVSUY6XWEFYJOLF3SBCKU7CMI3IAP6HPWN";

/** Network passphrase (testnet by default) */
export const NETWORK_PASSPHRASE = Networks.TESTNET;

/** Soroban RPC URL */
export const RPC_URL = "https://soroban-testnet.stellar.org";

/** Horizon URL */
export const HORIZON_URL = "https://horizon-testnet.stellar.org";

/** Network name for Freighter */
export const NETWORK = "TESTNET";

// ============================================================
// RPC Server Instance
// ============================================================

const server = new rpc.Server(RPC_URL);

// ============================================================
// Wallet Helpers
// ============================================================

export async function checkConnection(): Promise<boolean> {
  const result = await isConnected();
  return result.isConnected;
}

export async function connectWallet(): Promise<string> {
  const connResult = await isConnected();
  if (!connResult.isConnected) {
    throw new Error("Freighter extension is not installed or not available.");
  }

  const allowedResult = await isAllowed();
  if (!allowedResult.isAllowed) {
    await setAllowed();
    await requestAccess();
  }

  const { address } = await getAddress();
  if (!address) {
    throw new Error("Could not retrieve wallet address from Freighter.");
  }
  return address;
}

export async function getWalletAddress(): Promise<string | null> {
  try {
    const connResult = await isConnected();
    if (!connResult.isConnected) return null;

    const allowedResult = await isAllowed();
    if (!allowedResult.isAllowed) return null;

    const { address } = await getAddress();
    return address || null;
  } catch {
    return null;
  }
}

// ============================================================
// Contract Interaction Helpers
// ============================================================

/**
 * Build, simulate, and optionally sign + submit a Soroban contract call.
 *
 * @param method   - The contract method name to invoke
 * @param params   - Array of xdr.ScVal parameters for the method
 * @param caller   - The public key (G...) of the calling account
 * @param sign     - If true, signs via Freighter and submits. If false, only simulates.
 * @returns        The result of the simulation or submission
 */
export async function callContract(
  method: string,
  params: xdr.ScVal[] = [],
  caller: string,
  sign: boolean = true
) {
  const contract = new Contract(CONTRACT_ADDRESS);
  const account = await server.getAccount(caller);

  const tx = new TransactionBuilder(account, {
    fee: "100",
    networkPassphrase: NETWORK_PASSPHRASE,
  })
    .addOperation(contract.call(method, ...params))
    .setTimeout(30)
    .build();

  const simulated = await server.simulateTransaction(tx);

  if (rpc.Api.isSimulationError(simulated)) {
    throw new Error(
      `Simulation failed: ${(simulated as rpc.Api.SimulateTransactionErrorResponse).error}`
    );
  }

  if (!sign) {
    // Read-only call — just return the simulation result
    return simulated;
  }

  // Prepare the transaction with the simulation result
  const prepared = rpc.assembleTransaction(tx, simulated).build();

  // Sign with Freighter
  const { signedTxXdr } = await signTransaction(prepared.toXDR(), {
    networkPassphrase: NETWORK_PASSPHRASE,
  });

  const txToSubmit = TransactionBuilder.fromXDR(
    signedTxXdr,
    NETWORK_PASSPHRASE
  );

  const result = await server.sendTransaction(txToSubmit);

  if (result.status === "ERROR") {
    throw new Error(`Transaction submission failed: ${result.status}`);
  }

  // Poll for confirmation
  let getResult = await server.getTransaction(result.hash);
  while (getResult.status === "NOT_FOUND") {
    await new Promise((resolve) => setTimeout(resolve, 1000));
    getResult = await server.getTransaction(result.hash);
  }

  if (getResult.status === "FAILED") {
    throw new Error("Transaction failed on chain.");
  }

  return getResult;
}

/**
 * Read-only contract call (does not require signing).
 */
export async function readContract(
  method: string,
  params: xdr.ScVal[] = [],
  caller?: string
) {
  const account =
    caller || Keypair.random().publicKey(); // Use a random keypair for read-only
  const sim = await callContract(method, params, account, false);
  if (
    rpc.Api.isSimulationSuccess(sim as rpc.Api.SimulateTransactionResponse) &&
    (sim as rpc.Api.SimulateTransactionSuccessResponse).result
  ) {
    return scValToNative(
      (sim as rpc.Api.SimulateTransactionSuccessResponse).result!.retval
    );
  }
  return null;
}

// ============================================================
// ScVal Conversion Helpers
// ============================================================

export function toScValString(value: string): xdr.ScVal {
  return nativeToScVal(value, { type: "string" });
}

export function toScValU32(value: number): xdr.ScVal {
  return nativeToScVal(value, { type: "u32" });
}

export function toScValI128(value: bigint): xdr.ScVal {
  return nativeToScVal(value, { type: "i128" });
}

export function toScValAddress(address: string): xdr.ScVal {
  return new Address(address).toScVal();
}

export function toScValBool(value: boolean): xdr.ScVal {
  return nativeToScVal(value, { type: "bool" });
}

export function toScValU64(value: bigint): xdr.ScVal {
  return nativeToScVal(value, { type: "u64" });
}

// ============================================================
// Token Bridge — Contract Methods
// ============================================================

/**
 * Initialize the bridge contract.
 * Calls: init()
 */
export async function initBridge(caller: string) {
  return callContract("init", [], caller, true);
}

/**
 * Deposit tokens into the bridge vault.
 * Calls: deposit(from: Address, token: Address, amount: i128)
 */
export async function depositToken(
  caller: string,
  tokenAddress: string,
  amount: bigint
) {
  return callContract(
    "deposit",
    [toScValAddress(caller), toScValAddress(tokenAddress), toScValI128(amount)],
    caller,
    true
  );
}

/**
 * Withdraw tokens from the bridge vault.
 * Calls: withdraw(to: Address, token: Address, amount: i128)
 */
export async function withdrawToken(
  caller: string,
  tokenAddress: string,
  amount: bigint
) {
  return callContract(
    "withdraw",
    [toScValAddress(caller), toScValAddress(tokenAddress), toScValI128(amount)],
    caller,
    true
  );
}

/**
 * Initiate a bridge transfer to another chain.
 * Calls: initiate_bridge(from: Address, token: Address, amount: i128, destination: String) -> u64
 * Returns: transfer ID
 */
export async function initiateBridgeTransfer(
  caller: string,
  tokenAddress: string,
  amount: bigint,
  destination: string
): Promise<number> {
  const result = await callContract(
    "initiate_bridge",
    [
      toScValAddress(caller),
      toScValAddress(tokenAddress),
      toScValI128(amount),
      toScValString(destination),
    ],
    caller,
    true
  );
  return Number(result);
}

/**
 * Complete a bridge transfer.
 * Calls: complete_bridge(transfer_id: u64, recipient: Address)
 */
export async function completeBridgeTransfer(
  caller: string,
  transferId: number,
  recipientAddress: string
) {
  return callContract(
    "complete_bridge",
    [toScValU64(BigInt(transferId)), toScValAddress(recipientAddress)],
    caller,
    true
  );
}

/**
 * Get vault balance for a user.
 * Calls: get_vault_balance(user: Address) -> i128
 */
export async function getVaultBalance(userAddress: string): Promise<bigint> {
  const result = await readContract(
    "get_vault_balance",
    [toScValAddress(userAddress)]
  );
  return result ? BigInt(result) : BigInt(0);
}

/**
 * Get total tokens locked in the bridge.
 * Calls: get_total_locked() -> i128
 */
export async function getTotalLocked(): Promise<bigint> {
  const result = await readContract("get_total_locked", []);
  return result ? BigInt(result) : BigInt(0);
}

/**
 * Get bridge transfer details.
 * Calls: get_bridge_transfer(transfer_id: u64) -> Transfer
 */
export async function getBridgeTransfer(transferId: number) {
  return readContract("get_bridge_transfer", [toScValU64(BigInt(transferId))]);
}

export { nativeToScVal, scValToNative, Address, xdr };
