export function decimalToPercent(value: number, maxDecimals = 1): number {
  const pct = value * 100;
  const factor = Math.pow(10, maxDecimals);
  return Math.round(pct * factor) / factor;
}

export function formatPercent(value: unknown, maxDecimals = 1): string {
  const num = typeof value === 'number' ? value : Number(value);
  if (!Number.isFinite(num)) return '—';
  const pct = decimalToPercent(num, maxDecimals);
  return `${pct}%`;
}

const LOG_PERCENT_PATTERNS: RegExp[] = [
  /(Mastery:\s*)(0(?:\.\d+)?|1(?:\.0+)?)(?![0-9.])/gi,
  /(Uncertainty:\s*)(0(?:\.\d+)?|1(?:\.0+)?)(?![0-9.])/gi,
  /(Confidence threshold:\s*)(0(?:\.\d+)?|1(?:\.0+)?)(?![0-9.])/gi,
  /(Confidence:\s*)(0(?:\.\d+)?|1(?:\.0+)?)(?![0-9.])/gi,
  /(threshold=)(0(?:\.\d+)?|1(?:\.0+)?)(?![0-9.])/gi,
  /(Threshold:\s*)(0(?:\.\d+)?|1(?:\.0+)?)(?![0-9.])/gi,
  /(FILTERED\s*<\s*)(0(?:\.\d+)?|1(?:\.0+)?)(?![0-9.])/gi,
  /(QUALIFIED\s*>=\s*)(0(?:\.\d+)?|1(?:\.0+)?)(?![0-9.])/gi,
  /(Filtered below\s+)(0(?:\.\d+)?|1(?:\.0+)?)(?![0-9.])/gi,
];

/**
 * Formats known 0–1 decimal metrics inside backend log strings as percentages
 * strictly for frontend display without altering stored backend records.
 */
export function formatLogMessagePercentages(text: string): string {
  if (!text) return text;
  let result = text;
  for (const re of LOG_PERCENT_PATTERNS) {
    result = result.replace(re, (_match, label: string, rawNum: string) => {
      const parsed = Number(rawNum);
      if (!Number.isFinite(parsed) || parsed < 0 || parsed > 1) return _match;
      return `${label}${formatPercent(parsed, 1)}`;
    });
  }
  return result;
}
