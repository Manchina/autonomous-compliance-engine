import * as cheerio from 'cheerio';
import { PolicyPageType, ScrapedMerchantWebsite, ScrapedPage } from './types.js';
import { extractContactInfo, ExtractedContactInfo } from './contactExtractor.js';

export interface CleanedPageSummary {
  url: string;
  pageType: PolicyPageType | 'home';
  title: string;
  cleanedText: string;
  charCount: number;
  contactInfo: ExtractedContactInfo;
}

export interface FormattedWebsitePayload {
  merchantDomain: string;
  targetUrl: string;
  scrapedAt: string;
  missingMandatoryPages: PolicyPageType[];
  pages: Record<string, CleanedPageSummary>;
  aggregatedContacts: ExtractedContactInfo;
  combinedTextForLlm: string;
  totalTokenEstimate: number;
}

const DEFAULT_MAX_CHARS_PER_PAGE = 3000;

/**
 * Strips non-semantic elements and extracts clean, readable text from raw HTML
 */
export function cleanHtmlToText(
  html: string,
  maxChars: number = DEFAULT_MAX_CHARS_PER_PAGE
): { text: string; title: string } {
  if (!html || typeof html !== 'string') {
    return { text: '', title: '' };
  }

  const $ = cheerio.load(html);

  // Extract title before removals
  const title = $('title').text().trim() || $('h1').first().text().trim() || '';

  // Remove non-content, navigational, and boilerplate DOM trees
  $(
    'script, style, noscript, svg, iframe, canvas, link, meta, ' +
    'nav, [id*="cookie" i], [class*="cookie" i], [id*="banner" i], [class*="banner" i], ' +
    '[id*="modal" i], [class*="modal" i], [id*="popup" i], [class*="popup" i], ' +
    '[aria-hidden="true"]'
  ).remove();

  // Convert headings and list items to structured plain text
  $('h1, h2, h3, h4, h5, h6').each((_, el) => {
    $(el).prepend('\n\n### ').append('\n');
  });

  $('li').each((_, el) => {
    $(el).prepend('\n- ').append('\n');
  });

  $('p').each((_, el) => {
    $(el).prepend('\n').append('\n');
  });

  // Extract raw text
  let rawText = $('body').text();
  if (!rawText.trim()) {
    rawText = $.text();
  }

  // Compress repetitive spaces and newlines
  let cleaned = rawText
    .replace(/\r\n|\r/g, '\n')
    .replace(/[ \t]+/g, ' ')
    .replace(/\n{3,}/g, '\n\n')
    .trim();

  // Truncate to maxChars for token conservation
  if (cleaned.length > maxChars) {
    cleaned = cleaned.slice(0, maxChars) + '\n...[Content truncated for token efficiency]';
  }

  return { text: cleaned, title };
}

/**
 * Formats a full ScrapedMerchantWebsite into a token-optimized payload for GPT-4o analysis
 */
export function formatScrapedWebsiteForLlm(
  scraped: ScrapedMerchantWebsite,
  maxCharsPerPage: number = DEFAULT_MAX_CHARS_PER_PAGE
): FormattedWebsitePayload {
  const pages: Record<string, CleanedPageSummary> = {};
  const allEmails = new Set<string>();
  const allPhones = new Set<string>();
  const allPins = new Set<string>();
  const allAddresses: string[] = [];

  let combinedPromptText = `--- MERCHANT STOREFRONT COMPLIANCE PAYLOAD ---\n`;
  combinedPromptText += `Target URL: ${scraped.targetUrl}\n`;
  combinedPromptText += `Domain: ${scraped.merchantDomain}\n`;
  combinedPromptText += `Missing Mandatory Policy Pages (from link discovery): [${scraped.missingRequiredPages.join(', ')}]\n\n`;

  for (const [key, page] of Object.entries(scraped.pagesScraped)) {
    const { text, title } = cleanHtmlToText(page.html, maxCharsPerPage);
    const contacts = extractContactInfo(page.html + ' ' + text);

    contacts.emails.forEach((e) => allEmails.add(e));
    contacts.phoneNumbers.forEach((p) => allPhones.add(p));
    contacts.pinCodes.forEach((pin) => allPins.add(pin));
    contacts.rawAddressSnippets.forEach((a) => allAddresses.push(a));

    pages[key] = {
      url: page.url,
      pageType: page.pageType,
      title: title || page.title,
      cleanedText: text,
      charCount: text.length,
      contactInfo: contacts
    };

    combinedPromptText += `=== PAGE: ${key.toUpperCase()} (${page.url}) ===\n`;
    combinedPromptText += `Title: ${title || page.title}\n`;
    combinedPromptText += `Content:\n${text}\n\n`;
  }

  // Rough estimation: 1 token ~= 4 chars of English text
  const totalTokenEstimate = Math.ceil(combinedPromptText.length / 4);

  return {
    merchantDomain: scraped.merchantDomain,
    targetUrl: scraped.targetUrl,
    scrapedAt: scraped.scanEndTime,
    missingMandatoryPages: scraped.missingRequiredPages,
    pages,
    aggregatedContacts: {
      emails: Array.from(allEmails),
      phoneNumbers: Array.from(allPhones),
      pinCodes: Array.from(allPins),
      rawAddressSnippets: allAddresses.slice(0, 3)
    },
    combinedTextForLlm: combinedPromptText,
    totalTokenEstimate
  };
}
