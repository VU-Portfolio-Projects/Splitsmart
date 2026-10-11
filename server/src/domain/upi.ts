/**
 * Builds a UPI deep link (NPCI "upi://pay" URI). Opening it on a phone shows
 * the person's UPI apps with the payee, amount and note filled in.
 * SplitSmart never moves money itself; the person confirms in their own app
 * and then marks the payment as settled.
 */

const VPA = /^[a-zA-Z0-9.\-_]{2,256}@[a-zA-Z][a-zA-Z0-9]{1,64}$/;

export function isValidVpa(vpa: string): boolean {
  return VPA.test(vpa);
}

export function upiPayLink(p: { vpa: string; name: string; amountPaise: number; note: string }): string {
  if (!isValidVpa(p.vpa)) throw new Error("That doesn't look like a UPI ID (for example, name@okbank).");
  if (!Number.isInteger(p.amountPaise) || p.amountPaise <= 0) throw new Error("Amount must be positive.");
  const params = new URLSearchParams({
    pa: p.vpa,
    pn: p.name.slice(0, 50),
    am: (p.amountPaise / 100).toFixed(2),
    cu: "INR",
    tn: p.note.slice(0, 80),
  });
  // URLSearchParams encodes spaces as "+", which some UPI apps show literally.
  return `upi://pay?${params.toString().replace(/\+/g, "%20")}`;
}
