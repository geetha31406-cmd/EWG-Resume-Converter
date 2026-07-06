/**
 * contact-scrub.js
 * Finds and strips personally-identifying contact details from raw resume text:
 * emails, phone numbers, street addresses, and social/portfolio links.
 * Returns the cleaned text plus a list of the (redacted) items removed, so the
 * UI can show what was taken out without ever displaying the actual PII.
 */
(function (global) {
  const EMAIL_RE = /[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}/g;

  // Matches real phone-number shapes only (3-3-4 grouping, optional country code / parens),
  // deliberately narrow so it never eats plain year ranges like "2015-2019" or "2019-Present".
  const PHONE_RE = /(\+\d{1,3}[\s.-]?)?\(?\d{3}\)?[\s.-]\d{3}[\s.-]\d{4}\b/g;

  const URL_RE = /\b(?:https?:\/\/)?(?:www\.)?(linkedin\.com|github\.com|behance\.net|twitter\.com|x\.com|medium\.com|portfolio\.[a-z]+|[a-z0-9-]+\.(?:dev|me|io|com)\/[^\s,]+)[^\s,]*/gi;

  const ADDRESS_LINE_RE = /^\s*\d{1,5}\s+[A-Za-z0-9.'\s]+(?:street|st|avenue|ave|road|rd|lane|ln|drive|dr|court|ct|blvd|boulevard|way|circle|cir|nagar|colony|sector)\b.*$/gim;

  const CITY_STATE_ZIP_RE = /^\s*[A-Za-z .]+,\s*[A-Za-z]{2,}\s*\d{4,6}\s*$/gm;

  function scrub(rawText) {
    let text = rawText;
    const removed = [];

    // Emails
    text = text.replace(EMAIL_RE, (m) => {
      removed.push({ type: 'email', value: m });
      return '';
    });

    // Social / portfolio links
    text = text.replace(URL_RE, (m) => {
      removed.push({ type: 'link', value: m });
      return '';
    });

    // Address lines (street address)
    text = text.replace(ADDRESS_LINE_RE, (m) => {
      removed.push({ type: 'address', value: m.trim() });
      return '';
    });

    // City, ST ZIP lines
    text = text.replace(CITY_STATE_ZIP_RE, (m) => {
      removed.push({ type: 'address', value: m.trim() });
      return '';
    });

    // Phone numbers (checked after other patterns so we don't eat zip codes inside longer lines)
    text = text.replace(PHONE_RE, (m) => {
      removed.push({ type: 'phone', value: m.trim() });
      return '';
    });

    // Collapse leftover blank fragments / stray separators left behind by removals
    text = text
      .split('\n')
      .map((line) => line.replace(/\s{2,}/g, ' ').replace(/[|,]\s*$/,'').replace(/^\s*[|,]\s*/,'').trim())
      .filter((line, idx, arr) => !(line === '' && arr[idx - 1] === ''))
      .join('\n');

    return { text, removed };
  }

  global.ContactScrub = { scrub };
})(window);
