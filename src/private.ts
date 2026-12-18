// The server hands the whole of resume.json to anyone who asks, so contact details that should
// stay private must never be in it. This validates that nothing private gets committed.
// scripts/validate-resume.mjs runs this file directly with
// Node's type stripping, so keep it free of imports and of TypeScript-only runtime syntax.

const PRIVATE_KEYS = new Set([
  'phone',
  'phonenumber',
  'telephone',
  'address',
  'street',
  'streetaddress',
  'postalcode',
  'zip',
  'zipcode',
]);

const PHONE_NUMBERS = [
  // +1 503 555 0100, +44 (0)20 7946 0958. The lookbehind skips "C++11 (2014-2018)".
  /(?<![+\p{L}\p{N}])\+[1-9](?:[\s().-]*\d){7,14}(?!\d)/u,
  // 503-555-0100, (503) 555-0100, 1.503.555.0100, 5035550100
  /(?<![\d.-])(?:1[\s.-]?)?(?:\([2-9]\d{2}\)\s*|[2-9]\d{2}[\s.-]?)[2-9]\d{2}[\s.-]?\d{4}(?![\d-])/,
  // 020 7946 0958, 07700 900123
  /(?<![\d.-])\(?0\d{1,4}\)?[\s.-]\d{3,4}[\s.-]?\d{3,4}(?![\d-])/,
  // 06 12 34 56 78
  /(?<![\d.-])0\d(?:[\s.-]\d{2}){4}(?![\d-])/,
];

function hasPhoneNumber(text: string): boolean {
  const withoutUrls = text.replace(/https?:\/\/\S+/g, '');
  return PHONE_NUMBERS.some((pattern) => pattern.test(withoutUrls));
}

/**
 * Returns the paths of phone, street address and postal code fields at any depth, and of any
 * text that looks like a phone number. It can't spot a street address inside a sentence.
 */
export function findPrivateFields(value: unknown, path = ''): string[] {
  if (typeof value === 'string' || typeof value === 'number') {
    return hasPhoneNumber(String(value)) ? [path] : [];
  }
  if (Array.isArray(value)) {
    return value.flatMap((item, index) => findPrivateFields(item, `${path}[${index}]`));
  }
  if (value === null || typeof value !== 'object') return [];
  return Object.entries(value).flatMap(([key, child]) => {
    const childPath = path ? `${path}.${key}` : key;
    const isPrivate = PRIVATE_KEYS.has(key.toLowerCase().replace(/[^a-z]/g, ''));
    return isPrivate && child ? [childPath] : findPrivateFields(child, childPath);
  });
}
