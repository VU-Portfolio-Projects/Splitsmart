/**
 * Money is always an integer number of paise. Splitting ₹100 three ways must
 * still add up to exactly ₹100, so every split hands out the leftover paise
 * one at a time, deterministically, instead of rounding each share.
 */

export class SplitError extends Error {}

/** Distributes `total` in proportion to `weights` using the largest-remainder method. */
export function splitByWeights(total: number, weights: number[]): number[] {
  if (!Number.isInteger(total) || total < 0) throw new SplitError("Total must be a whole number of paise.");
  if (weights.length === 0) throw new SplitError("Split between at least one person.");
  if (weights.some((w) => !(w >= 0) || !Number.isFinite(w))) throw new SplitError("Shares can't be negative.");
  const sum = weights.reduce((a, b) => a + b, 0);
  if (sum <= 0) throw new SplitError("At least one person needs a share.");

  const exact = weights.map((w) => (total * w) / sum);
  const shares = exact.map(Math.floor);
  let leftover = total - shares.reduce((a, b) => a + b, 0);
  // Largest fractional part first; ties go to the earlier person, so results are stable.
  const order = exact
    .map((e, i) => ({ i, frac: e - Math.floor(e) }))
    .sort((a, b) => b.frac - a.frac || a.i - b.i);
  for (const { i } of order) {
    if (leftover === 0) break;
    shares[i]! += 1;
    leftover -= 1;
  }
  return shares;
}

export const splitEqually = (total: number, people: number) => splitByWeights(total, Array(people).fill(1));

export function splitExact(total: number, amounts: number[]): number[] {
  if (amounts.some((a) => !Number.isInteger(a) || a < 0)) throw new SplitError("Each amount must be zero or more.");
  const sum = amounts.reduce((a, b) => a + b, 0);
  if (sum !== total) {
    const diff = total - sum;
    throw new SplitError(`The amounts add up to ${formatRupees(sum)}, ${formatRupees(Math.abs(diff))} ${diff > 0 ? "short of" : "more than"} the total.`);
  }
  return amounts;
}

const fmt = new Intl.NumberFormat("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
export const formatRupees = (paise: number) => `${paise < 0 ? "−" : ""}₹${fmt.format(Math.abs(paise) / 100)}`;
