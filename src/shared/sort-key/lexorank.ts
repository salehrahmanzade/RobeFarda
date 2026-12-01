/**
 * Base-62 Fractional Indexing (LexoRank-compatible) for offline-first ordering.
 * Guarantees strict lexicographical ordering (`a < generateKeyBetween(a, b) < b`)
 * across arbitrary head, tail, and midpoint insertions without integer collisions.
 */

export const BASE_62_DIGITS =
  "0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz";

export const DEFAULT_SORT_KEY = "a0";

const ZERO_DIGIT = "0";
const MAX_DIGIT = "z";
const SMALLEST_INTEGER = `A${ZERO_DIGIT.repeat(26)}`;

function getIntegerLength(head: string): number {
  if (head >= "a" && head <= "z") {
    return head.charCodeAt(0) - "a".charCodeAt(0) + 2;
  }
  if (head >= "A" && head <= "Z") {
    return "Z".charCodeAt(0) - head.charCodeAt(0) + 2;
  }
  throw new RangeError(`Invalid sort key head character: "${head}"`);
}

function getIntegerPart(key: string): string {
  const head = key[0];
  if (head === undefined) {
    throw new RangeError("Sort key cannot be empty");
  }
  const integerLength = getIntegerLength(head);
  if (key.length < integerLength) {
    throw new RangeError(`Truncated sort key: "${key}"`);
  }
  return key.slice(0, integerLength);
}

export function isValidSortKey(key: string): boolean {
  if (typeof key !== "string" || key.length === 0 || key === SMALLEST_INTEGER) {
    return false;
  }
  const head = key[0];
  if (head === undefined) return false;
  let integerLength: number;
  try {
    integerLength = getIntegerLength(head);
  } catch {
    return false;
  }
  if (key.length < integerLength) {
    return false;
  }
  for (let i = 1; i < key.length; i += 1) {
    if (!BASE_62_DIGITS.includes(key[i]!)) {
      return false;
    }
  }
  const frac = key.slice(integerLength);
  if (frac.endsWith(ZERO_DIGIT)) {
    return false;
  }
  return true;
}

function validateSortKey(key: string): void {
  if (!isValidSortKey(key)) {
    throw new RangeError(`Invalid sort key: "${key}"`);
  }
}

function incrementInteger(intPart: string): string | null {
  validateSortKey(intPart);
  const head = intPart[0]!;
  const digits = intPart.slice(1).split("");
  let carry = true;

  for (let i = digits.length - 1; carry && i >= 0; i -= 1) {
    const idx = BASE_62_DIGITS.indexOf(digits[i]!) + 1;
    if (idx === BASE_62_DIGITS.length) {
      digits[i] = ZERO_DIGIT;
    } else {
      digits[i] = BASE_62_DIGITS[idx]!;
      carry = false;
    }
  }

  if (!carry) {
    return `${head}${digits.join("")}`;
  }

  if (head === "Z") {
    return DEFAULT_SORT_KEY;
  }
  if (head === "z") {
    return null;
  }

  const nextHead = String.fromCharCode(head.charCodeAt(0) + 1);
  if (nextHead > "Z" && nextHead < "a") {
    return null;
  }

  if (nextHead > "Z") {
    digits.push(ZERO_DIGIT);
  } else {
    digits.pop();
  }
  return `${nextHead}${digits.join("")}`;
}

function decrementInteger(intPart: string): string | null {
  validateSortKey(intPart);
  const head = intPart[0]!;
  const digits = intPart.slice(1).split("");
  let borrow = true;

  for (let i = digits.length - 1; borrow && i >= 0; i -= 1) {
    const idx = BASE_62_DIGITS.indexOf(digits[i]!) - 1;
    if (idx === -1) {
      digits[i] = MAX_DIGIT;
    } else {
      digits[i] = BASE_62_DIGITS[idx]!;
      borrow = false;
    }
  }

  if (!borrow) {
    return `${head}${digits.join("")}`;
  }

  if (head === "a") {
    return "Zz";
  }
  if (head === "A") {
    return null;
  }

  const prevHead = String.fromCharCode(head.charCodeAt(0) - 1);
  if (prevHead < "a" && prevHead > "Z") {
    return null;
  }

  if (prevHead < "a") {
    digits.push(MAX_DIGIT);
  } else {
    digits.pop();
  }
  return `${prevHead}${digits.join("")}`;
}

function midpoint(a: string, b: string | undefined): string {
  if (b !== undefined) {
    let n = 0;
    while (n < b.length && (a[n] ?? ZERO_DIGIT) === b[n]) {
      n += 1;
    }
    if (n > 0) {
      return `${b.slice(0, n)}${midpoint(a.slice(n), b.slice(n))}`;
    }
  }

  const digitA = a.length > 0 ? BASE_62_DIGITS.indexOf(a[0]!) : 0;
  const digitB =
    b !== undefined && b.length > 0
      ? BASE_62_DIGITS.indexOf(b[0]!)
      : BASE_62_DIGITS.length;

  if (digitB - digitA > 1) {
    const mid = Math.round(0.5 * (digitA + digitB));
    return BASE_62_DIGITS[mid]!;
  }

  if (b !== undefined && b.length > 1) {
    return b.slice(0, 1);
  }

  return `${BASE_62_DIGITS[digitA]!}${midpoint(a.slice(1), undefined)}`;
}

export function generateKeyBetween(
  a: string | null | undefined,
  b: string | null | undefined,
): string {
  const lower = a ?? undefined;
  const upper = b ?? undefined;

  if (lower !== undefined) validateSortKey(lower);
  if (upper !== undefined) validateSortKey(upper);

  if (lower !== undefined && upper !== undefined && lower >= upper) {
    throw new RangeError(
      `Invalid sort key bounds: lower ("${lower}") must be strictly less than upper ("${upper}")`,
    );
  }

  if (lower === undefined && upper === undefined) {
    return DEFAULT_SORT_KEY;
  }

  if (lower === undefined && upper !== undefined) {
    const ib = getIntegerPart(upper);
    const fb = upper.slice(ib.length);
    if (ib === SMALLEST_INTEGER) {
      return `${ib}${midpoint("", fb)}`;
    }
    if (fb.length > 0) {
      return ib;
    }
    const dec = decrementInteger(ib);
    if (dec === null || dec === SMALLEST_INTEGER) {
      return `${SMALLEST_INTEGER}${midpoint("", undefined)}`;
    }
    return dec;
  }

  if (lower !== undefined && upper === undefined) {
    const ia = getIntegerPart(lower);
    const fa = lower.slice(ia.length);
    const inc = incrementInteger(ia);
    return inc ?? `${ia}${midpoint(fa, undefined)}`;
  }

  // Both lower and upper are defined and lower < upper.
  const ia = getIntegerPart(lower!);
  const fa = lower!.slice(ia.length);
  const ib = getIntegerPart(upper!);
  const fb = upper!.slice(ib.length);

  if (ia === ib) {
    return `${ia}${midpoint(fa, fb)}`;
  }

  const inc = incrementInteger(ia);
  if (inc !== null && inc < upper!) {
    return inc;
  }

  return `${ia}${midpoint(fa, undefined)}`;
}

export function generateNKeysBetween(
  a: string | null | undefined,
  b: string | null | undefined,
  count: number,
): string[] {
  if (!Number.isInteger(count) || count < 0) {
    throw new RangeError(`Invalid key count: ${String(count)}`);
  }
  if (count === 0) {
    return [];
  }
  if (count === 1) {
    return [generateKeyBetween(a, b)];
  }

  if (b === null || b === undefined) {
    const keys: string[] = [];
    let current = generateKeyBetween(a, undefined);
    keys.push(current);
    for (let i = 1; i < count; i += 1) {
      current = generateKeyBetween(current, undefined);
      keys.push(current);
    }
    return keys;
  }

  if (a === null || a === undefined) {
    const keys: string[] = [];
    let current = generateKeyBetween(undefined, b);
    keys.push(current);
    for (let i = 1; i < count; i += 1) {
      current = generateKeyBetween(undefined, current);
      keys.push(current);
    }
    keys.reverse();
    return keys;
  }

  const midIndex = Math.floor(count / 2);
  const midKey = generateKeyBetween(a, b);
  return [
    ...generateNKeysBetween(a, midKey, midIndex),
    midKey,
    ...generateNKeysBetween(midKey, b, count - midIndex - 1),
  ];
}
