import * as cheerio from 'cheerio';
import { DiscoveredLink, PolicyPageType } from './types.js';
import { resolveTargetUrl } from './urlSanitizer.js';

interface PolicyPattern {
  type: PolicyPageType;
  regex: RegExp;
  keywords: string[];
}

const POLICY_PATTERNS: PolicyPattern[] = [
  {
    type: 'about_us',
    regex: /\b(about|about-us|our-story|who-we-are|company-profile)\b/i,
    keywords: ['about', 'about us', 'our story', 'who we are', 'company']
  },
  {
    type: 'contact_us',
    regex: /\b(contact|contact-us|support|reach-us|get-in-touch|help-desk)\b/i,
    keywords: ['contact', 'contact us', 'support', 'reach us', 'customer care', 'help']
  },
  {
    type: 'privacy_policy',
    regex: /\b(privacy|privacy-policy|privacy-statement|data-protection|privacy-notice)\b/i,
    keywords: ['privacy', 'privacy policy', 'data privacy', 'data protection']
  },
  {
    type: 'terms_and_conditions',
    regex: /\b(terms|terms-and-conditions|terms-of-service|tos|legal|user-agreement)\b/i,
    keywords: ['terms', 'terms & conditions', 'terms of service', 'terms and conditions', 'tos', 'legal terms']
  },
  {
    type: 'refund_cancellation_policy',
    regex: /\b(refund|refunds|return|returns|cancellation|refund-policy|returns-refunds)\b/i,
    keywords: ['refund', 'refund policy', 'cancellation policy', 'returns & refunds', 'return policy', 'cancellation']
  },
  {
    type: 'grievance_officer',
    regex: /\b(grievance|grievance-officer|nodal-officer|complaints|redressal)\b/i,
    keywords: ['grievance', 'grievance officer', 'nodal officer', 'complaints redressal', 'grievance redressal']
  }
];

/**
 * Classifies a URL path and anchor text into a PolicyPageType
 */
export function classifyLink(urlStr: string, anchorText: string): PolicyPageType | null {
  const normalizedText = anchorText.toLowerCase().replace(/\s+/g, ' ').trim();
  let pathname = '';
  try {
    pathname = new URL(urlStr).pathname.toLowerCase();
  } catch {
    pathname = urlStr.toLowerCase();
  }

  for (const pattern of POLICY_PATTERNS) {
    // 1. Match anchor text keywords
    for (const keyword of pattern.keywords) {
      if (normalizedText === keyword || normalizedText.includes(keyword)) {
        return pattern.type;
      }
    }
    // 2. Match URL pathname regex
    if (pattern.regex.test(pathname)) {
      return pattern.type;
    }
  }

  return null;
}

/**
 * Extracts and deduplicates compliance policy links from raw HTML
 */
export function extractPolicyLinks(html: string, baseUrl: string): DiscoveredLink[] {
  const $ = cheerio.load(html);
  const discovered: DiscoveredLink[] = [];
  const seenUrls = new Set<string>();

  // Helper to process anchor tags
  const processAnchor = (element: any, source: 'nav' | 'footer' | 'body') => {
    const href = $(element).attr('href');
    if (!href) return;

    const resolved = resolveTargetUrl(href, baseUrl);
    if (!resolved || seenUrls.has(resolved)) return;

    const anchorText = $(element).text().trim() || $(element).attr('title') || $(element).attr('aria-label') || '';
    const pageType = classifyLink(resolved, anchorText);

    if (pageType) {
      seenUrls.add(resolved);
      discovered.push({
        url: resolved,
        pageType,
        anchorText,
        source
      });
    }
  };

  // 1. High priority: Footer links (where compliance policies usually reside)
  $('footer a, [id*="footer" i] a, [class*="footer" i] a').each((_, el) => {
    processAnchor(el, 'footer');
  });

  // 2. Navigation bar links
  $('nav a, [id*="nav" i] a, [class*="nav" i] a, header a').each((_, el) => {
    processAnchor(el, 'nav');
  });

  // 3. General body links
  $('body a').each((_, el) => {
    processAnchor(el, 'body');
  });

  return discovered;
}
