/**
 * What in a post looks like it is nobody else's business, so the compose
 * screen can offer to send it privately before it goes on the board.
 *
 * A hint, never a gate: it may miss things and it may be wrong, and the
 * author decides either way. So it errs on the quiet side: a version number,
 * a date or a price is not a reason to interrupt anybody, and only something
 * whole (a finished email address, a number long enough to be somebody's)
 * counts.
 */

/** What was found, the first of these in this order. */
export type Personal = 'email' | 'wallet' | 'phone' | 'number';

/** An email address, once it has a domain with an ending. */
const EMAIL = /[^\s@<>()]+@[^\s@<>()]+\.[a-z]{2,}/i;

/**
 * A Nimiq address: NQ, two check digits and eight groups of four, with or
 * without the spaces. Also an IBAN, which has the same shape and is no more
 * anybody else's business. Capitals only, as both are written, so a line
 * like "XR12 when this lags" is not one.
 */
const WALLET = /\b[A-Z]{2}\d{2}(?:\s?[0-9A-Z]{4}){3,8}\b/;

/** Something that starts like a phone number: + or a 0 at the start of a word, then digits, spaces and dashes. */
const PHONE = /(?:\+|\b0)\d[\d\s-]{6,18}\d/g;

/** A date written with numbers, which a phone number never looks like. */
const DATE = /\d{1,2}[-./]\d{1,2}[-./]\d{2,4}/;

/**
 * An order, invoice or account number: one of those words, then something
 * with at least four digits. Or any number of seven digits or more on its
 * own, which is longer than a date, a year or a price.
 */
const NUMBER =
  /\b(?:order|invoice|receipt|ticket|account|transaction|tx|booking|reference|ref|customer)\b\s*(?:no\.?|nr\.?|number|id)?\s*[:#-]?\s*[A-Z-]*\d[\dA-Z-]{3,}|(?:^|[^\w.,])\d{7,}(?![\w.,]*\d)/i;

/** Whether `text` holds a phone number: 9 to 15 digits that are not a date. */
function hasPhone(text: string): boolean {
  for (const m of text.matchAll(PHONE)) {
    const digits = m[0].replace(/\D/g, '').length;
    if (digits >= 9 && digits <= 15 && !DATE.test(m[0])) return true;
  }
  return false;
}

/** The first kind of personal thing in `text`, or null for none. */
export function personalIn(text: string): Personal | null {
  if (EMAIL.test(text)) return 'email';
  if (WALLET.test(text)) return 'wallet';
  if (hasPhone(text)) return 'phone';
  if (NUMBER.test(text)) return 'number';
  return null;
}
