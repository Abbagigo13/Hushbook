export function friendlyError(error: unknown): string {
  const raw = error instanceof Error ? error : new Error(String(error));
  const name = raw.name || "";
  const message = raw.message || "";
  const lower = message.toLowerCase();

  if (
    lower.includes("user rejected") ||
    lower.includes("user denied") ||
    lower.includes("rejected the request") ||
    (error as { code?: number })?.code === 4001
  ) {
    return "You rejected the request in your wallet.";
  }

  if (name === "RecipientViewingKeyUnregistered" || lower.includes("recipientviewingkeyunregistered")) {
    return "This recipient has not registered a Privacy Pools viewing key yet. Ask them to register first, or pay them through a payment request link.";
  }
  if (name === "FeeCommitmentExpired" || lower.includes("feecommitmentexpired")) {
    return "The relayer quote expired while the proof was generating. Please try again.";
  }
  if (name === "PaymentRequestExpired" || lower.includes("paymentrequestexpired")) {
    return "This payment request has expired. Ask the merchant for a fresh link.";
  }
  if (lower.includes("nullifieralready") || lower.includes("nullifier already")) {
    return "One of these notes was already spent. Click Sync notes and try again.";
  }
  if (
    name === "BelowMinimumAmount" ||
    name === "DepositBelowMinimum" ||
    lower.includes("below minimum") ||
    lower.includes("belowminimum")
  ) {
    return "Amount is below the pool minimum (10 FDUSD or 0.02 BNB; 10 ppUSDT shares).";
  }
  if (name === "AssetNotEnabled" || name === "AssetNotSupported" || lower.includes("assetnotenabled")) {
    return "This asset is not enabled on the BNB Chain pool.";
  }
  if (name === "WalletChainMismatch" || lower.includes("chain mismatch")) {
    return "Switch your wallet to BNB Smart Chain (chainId 56) and try again.";
  }
  if (name === "NoteNotFoundError" || lower.includes("notenotfound")) {
    return "Local note state is out of date. Click Sync notes and try again.";
  }
  if (name === "InvalidBuilderConfig" || lower.includes("invalidbuilderconfig")) {
    return `The session configuration is invalid: ${message}`;
  }
  if (lower.includes("insufficient funds") || lower.includes("exceeds balance")) {
    return "Your wallet balance is too low for this transaction.";
  }
  if (name === "AlreadyRegistered" || lower.includes("already registered")) {
    return "This wallet is already registered.";
  }
  if (lower.includes("failed to fetch") || lower.includes("networkerror")) {
    return "A network request failed. Check your RPC, ASP and relayer connectivity.";
  }
  return message || "Something went wrong.";
}
