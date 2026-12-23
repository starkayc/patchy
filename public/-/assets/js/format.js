export function formatBytes(bytes) {
  if (!Number.isFinite(bytes) || bytes < 0) return "";
  const units = ["B", "KiB", "MiB", "GiB", "TiB"];
  let value = bytes;
  let unit = 0;
  while (value >= 1024 && unit < units.length - 1) {
    value /= 1024;
    unit += 1;
  }
  const digits = unit === 0 || value >= 100 ? 0 : 1;
  return `${value.toFixed(digits)} ${units[unit]}`;
}

export function formatSpeed(bytesPerSecond, unit) {
  if (!Number.isFinite(bytesPerSecond) || bytesPerSecond <= 0) return "";
  const [base, big, small, scale] = {
    MB: [1000, "MB/s", "KB/s", 1],
    MiB: [1024, "MiB/s", "KiB/s", 1],
  }[unit] || [1000, "Mbit/s", "Kbit/s", 8];
  const value = (bytesPerSecond * scale) / base;
  return value >= base
    ? `${(value / base).toFixed(2)} ${big}`
    : `${value.toFixed(1)} ${small}`;
}
