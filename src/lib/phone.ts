/**
 * Phone helpers — must stay in sync with the database function public.normalize_phone().
 * Normalisation strips formatting, the Kenyan country code (254 / +254) and leading zeros
 * so that "+254 712 345 678", "0712345678" and "712-345-678" are all the same number.
 */

export function normalizePhone(input?: string | null): string | null {
  if (!input) return null;
  let digits = input.replace(/\D/g, '');
  if (!digits) return null;

  if (digits.startsWith('254')) {
    digits = digits.slice(3);
  }
  digits = digits.replace(/^0+/, '');

  // Keep the national significant number (last 9 digits for KE mobiles)
  if (digits.length > 9) digits = digits.slice(-9);

  return digits || null;
}

/** Formats a phone number for storage/display as +254 7XX XXX XXX when possible. */
export function formatPhone(input?: string | null): string | null {
  const normalized = normalizePhone(input);
  if (!normalized) return null;
  if (normalized.length === 9) {
    return `+254 ${normalized.slice(0, 3)} ${normalized.slice(3, 6)} ${normalized.slice(6)}`;
  }
  return `+${normalized}`;
}

/** Returns an error message when the phone number is present but invalid. */
export function validatePhone(input?: string | null, label = 'Phone number'): string | null {
  if (!input || !input.trim()) return null;
  if (/[^\d+()\-.\s]/.test(input)) {
    return `${label} may only contain digits, spaces and + ( ) - characters.`;
  }
  const normalized = normalizePhone(input);
  if (!normalized || normalized.length < 9) {
    return `${label} is too short. Use a format like +254 712 345 678 or 0712 345 678.`;
  }
  if (normalized.length > 12) {
    return `${label} is too long. Use a format like +254 712 345 678.`;
  }
  return null;
}
