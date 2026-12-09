export const maxLowStockLevel = 10_000;

export function describeLowStockAlert(threshold: string) {
  const level = Number(threshold);
  if (
    !/^\d+$/.test(threshold.trim()) ||
    level < 1 ||
    level > maxLowStockLevel
  ) {
    return `Enter a whole number from 1 to ${maxLowStockLevel.toLocaleString("en-US")}.`;
  }
  if (level === 1)
    return "You get an email when a sale leaves an item sold out.";
  if (level === 2)
    return "You get an email when a sale leaves an item with 1 or none left.";
  return `You get an email when a sale leaves an item with ${level - 1} or fewer left.`;
}
