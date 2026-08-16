export interface ExtractedContactInfo {
  emails: string[];
  phoneNumbers: string[];
  pinCodes: string[];
  rawAddressSnippets: string[];
}

// Indian standard 6-digit postal PIN code regex (does not start with 0)
const PIN_CODE_REGEX = /\b([1-9][0-9]{2}\s?[0-9]{3})\b/g;

// Standard email regex
const EMAIL_REGEX = /\b[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}\b/g;

// Indian phone number regex (+91, 0, 10-digit mobile, STD landlines)
const PHONE_REGEX = /(?:\+91[\-\s]?)?[6-9]\d{9}|(?:\+91[\-\s]?|0)?[1-9]\d{1,4}[\-\s]?\d{6,8}/g;

const JUNK_PHONE_FILTER = /^(0000000000|1234567890|9999999999)$/;

/**
 * Extracts structured Indian contact information (emails, phones, pincodes) from raw text/HTML
 */
export function extractContactInfo(text: string): ExtractedContactInfo {
  if (!text) {
    return { emails: [], phoneNumbers: [], pinCodes: [], rawAddressSnippets: [] };
  }

  // 1. Extract Emails
  const rawEmails = text.match(EMAIL_REGEX) || [];
  const validEmails = Array.from(
    new Set(
      rawEmails
        .map((e) => e.toLowerCase().trim())
        .filter((e) => !e.endsWith('.png') && !e.endsWith('.jpg') && !e.endsWith('.svg'))
    )
  );

  // 2. Extract PIN codes
  const rawPins = text.match(PIN_CODE_REGEX) || [];
  const validPins = Array.from(
    new Set(rawPins.map((p) => p.replace(/\s+/g, '').trim()))
  );

  // 3. Extract Phone Numbers
  const rawPhones = text.match(PHONE_REGEX) || [];
  const validPhones = Array.from(
    new Set(
      rawPhones
        .map((p) => p.replace(/[^\d+]/g, '').trim())
        .filter((p) => {
          const digitsOnly = p.replace(/\D/g, '');
          return digitsOnly.length >= 10 && digitsOnly.length <= 13 && !JUNK_PHONE_FILTER.test(digitsOnly);
        })
    )
  );

  // 4. Extract address snippets around detected pincodes
  const rawAddressSnippets: string[] = [];
  for (const pin of validPins) {
    const idx = text.indexOf(pin);
    if (idx !== -1) {
      const start = Math.max(0, idx - 120);
      const end = Math.min(text.length, idx + 40);
      const snippet = text.slice(start, end).replace(/\s+/g, ' ').trim();
      rawAddressSnippets.push(snippet);
    }
  }

  return {
    emails: validEmails,
    phoneNumbers: validPhones,
    pinCodes: validPins,
    rawAddressSnippets: rawAddressSnippets.slice(0, 3) // Keep top 3 address matches
  };
}
