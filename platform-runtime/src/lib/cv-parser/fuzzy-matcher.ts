// ──────────────────────────────────────────────────────────────────────────────
//  Fuzzy / String Similarity Helpers
//  Used for section detection when exact regex fails (common for Arabic PDFs).
// ──────────────────────────────────────────────────────────────────────────────

export function levenshtein(a: string, b: string): number {
  const m = a.length, n = b.length;
  if (m === 0) return n;
  if (n === 0) return m;
  const dp: number[] = new Array(n + 1);
  for (let j = 0; j <= n; j++) dp[j] = j;
  for (let i = 1; i <= m; i++) {
    let prev = dp[0];
    dp[0] = i;
    for (let j = 1; j <= n; j++) {
      const temp = dp[j];
      if (a[i - 1] === b[j - 1]) {
        dp[j] = prev;
      } else {
        dp[j] = 1 + Math.min(prev, dp[j], dp[j - 1]);
      }
      prev = temp;
    }
  }
  return dp[n];
}

/** Normalized similarity ∈ [0,1]. 1 = identical */
export function normalizedSimilarity(a: string, b: string): number {
  if (!a && !b) return 1;
  if (!a || !b) return 0;
  const dist = levenshtein(a, b);
  const maxLen = Math.max(a.length, b.length);
  return maxLen === 0 ? 1 : 1 - dist / maxLen;
}

/** Arabic-robust cleaner for fuzzy matching */
export function cleanForFuzzy(s: string): string {
  return s
    .normalize('NFKC')
    .toLowerCase()
    .replace(/[\*\-\•\➢\>\s]+/g, ' ')
    .replace(/[^\u0600-\u06FFa-z0-9\s]/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}
