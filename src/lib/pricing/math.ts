/**
 * Integer money maths (D37). Prices never touch floating point: a rate times an area could
 * land on 6.335999999 and round the wrong way. BigInt keeps every product exact; the
 * result is rounded half up and handed back as a normal number.
 */
export class PricingError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'PricingError';
  }
}

// BigInt() calls, not 1n literals: the project's TypeScript target predates BigInt literals
const ONE = BigInt(1);
const TWO = BigInt(2);

const toSafe = (value: bigint): number => {
  if (value > BigInt(Number.MAX_SAFE_INTEGER)) throw new PricingError('A price is too large to calculate.');
  return Number(value);
};

/** value × factor ÷ divisor, rounded half up. Inputs are non-negative integers. */
export function mulDiv(value: number, factor: number, divisor: number): number {
  return mulDivMany(value, [factor], divisor);
}

/** value × f1 × f2 × … ÷ divisor^n, rounded half up once at the end. */
export function mulDivMany(value: number, factors: number[], divisor: number): number {
  assertCount(value);
  let numerator = BigInt(value);
  let denominator = ONE;
  for (const f of factors) {
    assertCount(f);
    numerator *= BigInt(f);
    denominator *= BigInt(divisor);
  }
  return toSafe((TWO * numerator + denominator) / (TWO * denominator));
}

function assertCount(n: number) {
  if (!Number.isSafeInteger(n) || n < 0) throw new PricingError('Prices use whole, non-negative amounts.');
}
