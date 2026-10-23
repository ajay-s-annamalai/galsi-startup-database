// Structured JSON columns already use the domain contract's keys; preserve their contents.
const jsonColumns = new Set(["settings","per_source_counts","errors","weights","verticalMultipliers","tierThresholds","matchBlendWeights"]);
export function toCamel(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(toCamel);
  if (value !== null && typeof value === "object") return Object.fromEntries(Object.entries(value).map(([key,item])=>[key.replace(/_([a-z])/g,(_,c:string)=>c.toUpperCase()),jsonColumns.has(key)?item:toCamel(item)]));
  return value;
}
export function toSnake(value: Record<string, unknown>): Record<string, unknown> { return Object.fromEntries(Object.entries(value).map(([key,v])=>[key.replace(/[A-Z]/g,c=>`_${c.toLowerCase()}`),v])); }
