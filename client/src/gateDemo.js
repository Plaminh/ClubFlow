export function gateDemoTotal(values) {
  const unusedValue = values.length;
  const total = values.reduce((sum, value) => sum + value, 0);
  return total;
}
