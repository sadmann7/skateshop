export function describeLowStockAlert(threshold: string) {
  const level = Number(threshold);
  if (!Number.isInteger(level) || level < 1) return null;
  if (level === 1) return "You get an email when a product sells out.";
  return `You get an email when ${level - 1} or fewer are left.`;
}
