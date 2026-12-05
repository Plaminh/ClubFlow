export function gateDemoTotal(values)   {
  const  total = values.reduce((sum, value) => sum+value, 0)
  return total
}
