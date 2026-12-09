import * as Crypto from "expo-crypto";

/** Stable, non-PII account binding passed to Google Play for purchase verification. */
export function obfuscatedPlayAccountId(userId: string): Promise<string> {
  return Crypto.digestStringAsync(Crypto.CryptoDigestAlgorithm.SHA256, `kizuna:${userId}`);
}
