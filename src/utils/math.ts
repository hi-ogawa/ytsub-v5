export function sum(values: number[]) {
  return values.reduce((total, value) => total + value, 0);
}

/** The 32-bit FNV-1a hash of the string's UTF-16 code units */
export function hashString(value: string) {
  let hash = 0x811c9dc5;
  for (let i = 0; i < value.length; i++) {
    hash ^= value.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193);
  }
  return hash >>> 0;
}
