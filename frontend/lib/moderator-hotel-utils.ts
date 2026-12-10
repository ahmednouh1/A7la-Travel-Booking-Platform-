/** Client-safe helper: "WiFi, Pool" -> ["WiFi","Pool"]. */
export const parseList = (value: string, separator: RegExp = /,/) =>
  value.split(separator).map((s) => s.trim()).filter(Boolean);
