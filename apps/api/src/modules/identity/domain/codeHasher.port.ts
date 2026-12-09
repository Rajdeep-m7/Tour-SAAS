/** Hashes login codes so a leaked database cannot reveal or brute-force them. */
export interface CodeHasherPort {
  hash(phone: string, code: string): string;
  /** Constant-time comparison. */
  matches(phone: string, code: string, storedHash: string): boolean;
}
