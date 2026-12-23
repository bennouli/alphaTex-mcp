/**
 * Exact lengths. A bar is full when its beats add up exactly to the time signature, and
 * alphaTab's own tick totals round tuplets, so every length here is a fraction of BigInts.
 */

function gcd(a: bigint, b: bigint): bigint {
  while (b !== 0n) [a, b] = [b, a % b];
  return a;
}

function abs(x: bigint): bigint {
  return x < 0n ? -x : x;
}

/** A fraction in lowest terms with a denominator above zero. It never changes. */
export class Fraction {
  readonly numerator: bigint;
  readonly denominator: bigint;

  constructor(numerator: bigint | number, denominator: bigint | number = 1n) {
    const n = BigInt(numerator);
    const d = BigInt(denominator);
    if (d === 0n) throw new RangeError('A fraction cannot have the denominator zero.');
    const divisor = gcd(abs(n), abs(d)) * (d < 0n ? -1n : 1n);
    this.numerator = n / divisor;
    this.denominator = d / divisor;
  }

  add(other: Fraction): Fraction {
    return new Fraction(
      this.numerator * other.denominator + other.numerator * this.denominator,
      this.denominator * other.denominator,
    );
  }

  subtract(other: Fraction): Fraction {
    return this.add(new Fraction(-other.numerator, other.denominator));
  }

  multiply(other: Fraction): Fraction {
    return new Fraction(this.numerator * other.numerator, this.denominator * other.denominator);
  }

  /** Below zero when this is the smaller one, zero when both are equal, above zero when this is the larger one. */
  compare(other: Fraction): -1 | 0 | 1 {
    const difference = this.numerator * other.denominator - other.numerator * this.denominator;
    if (difference < 0n) return -1;
    return difference > 0n ? 1 : 0;
  }

  toString(): string {
    return `${this.numerator}/${this.denominator}`;
  }

  /** Written over the given denominator when that is exact (3/4 over 8 is "6/8"), in lowest terms otherwise. */
  over(denominator: bigint | number): string {
    const wanted = BigInt(denominator);
    const scaled = this.numerator * wanted;
    return scaled % this.denominator === 0n ? `${scaled / this.denominator}/${wanted}` : this.toString();
  }
}

/**
 * The exact value of a number as it was written, such as 3 or 3.5. JavaScript prints the shortest
 * decimal that reads back as the same number, and that decimal is what stood in the text.
 * Null when the number is not finite.
 */
function writtenValue(x: number): Fraction | null {
  const parts = /^(-?)(\d+)(?:\.(\d+))?(?:e([+-]\d+))?$/.exec(String(x));
  if (!parts) return null;
  const [, sign = '', whole = '', decimals = '', exponent = '0'] = parts;
  const digits = BigInt(sign + whole + decimals);
  const power = BigInt(exponent) - BigInt(decimals.length);
  return power >= 0n ? new Fraction(digits * 10n ** power) : new Fraction(digits, 10n ** -power);
}

const dotFactors: Readonly<Record<number, Fraction>> = { 1: new Fraction(3, 2), 2: new Fraction(7, 4) };
const one = new Fraction(1);

/** The fields of alphaTab's Beat that decide its length. */
export interface BeatTiming {
  /** 4 is a quarter. -2 and -4 are two and four whole notes. */
  readonly duration: number;
  readonly dots: number;
  /** Both tuplet fields are -1 when the beat has no tuplet. */
  readonly tupletNumerator: number;
  readonly tupletDenominator: number;
}

/** How a tuplet scales its beats: 3:2 gives two thirds. Null when a value is not a finite number above zero. */
function tupletFactor({ tupletNumerator, tupletDenominator }: BeatTiming): Fraction | null {
  if (tupletNumerator === -1 && tupletDenominator === -1) return one;
  if (!(tupletNumerator > 0 && tupletDenominator > 0)) return null;
  const numerator = writtenValue(tupletNumerator);
  const denominator = writtenValue(tupletDenominator);
  if (!numerator || !denominator) return null;
  return denominator.multiply(new Fraction(numerator.denominator, numerator.numerator));
}

/** Length of one beat in whole notes, or null when its tuplet values make that meaningless. */
export function beatLength(beat: BeatTiming): Fraction | null {
  const plain = beat.duration < 0 ? new Fraction(-beat.duration) : new Fraction(1, beat.duration);
  const tuplet = tupletFactor(beat);
  return tuplet && plain.multiply(dotFactors[beat.dots] || one).multiply(tuplet);
}
