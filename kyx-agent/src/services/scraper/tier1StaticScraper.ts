import * as cheerio from 'cheerio';
import {
  DiscoveredLink,
  PolicyPageType,
  ScrapedMerchantWebsite,
  ScrapedPage,
  ScrapeOptions
} from './types.js';
import { ScraperHttpClient } from './httpClient.js';
import { extractPolicyLinks } from './linkExtractor.js';
import { sanitizeUrlSyntax } from './urlSanitizer.js';

export const MANDATORY_POLICY_PAGES: PolicyPageType[] = [
  'about_us',
  'contact_us',
  'privacy_policy',
  'terms_and_conditions',
  'refund_cancellation_policy',
  'grievance_officer'
];

const CANONICAL_FALLBACK_PATHS: Record<PolicyPageType, string[]> = {
  about_us: ['/about', '/about-us'],
  contact_us: ['/contact', '/contact-us'],
  privacy_policy: ['/privacy', '/privacy-policy', '/privacy-statement'],
  terms_and_conditions: ['/terms', '/terms-and-conditions', '/tos'],
  refund_cancellation_policy: ['/refund-policy', '/refunds', '/cancellation-and-refund'],
  grievance_officer: ['/grievance', '/grievance-redressal', '/nodal-officer']
};

/**
 * Checks whether an HTML payload appears to be a client-side Single Page Application
 * that rendered empty markup and requires headless browser JavaScript execution.
 */
export function isClientSideSpa(html: string): boolean {
  const $ = cheerio.load(html);
  
  // Strip scripts, styles, and noscript tags to check visible content
  $('script, style, noscript, svg').remove();
  const bodyText = $('body').text().replace(/\s+/g, ' ').trim();

  // 1. Presence of common SPA root mount containers
  const hasSpaRoot =
    $('#root, #app, #__next, #app-root, [data-reactroot]').length > 0;

  // 2. Contains standard JS disabled warnings
  const hasJsWarning = /enable javascript|requires javascript|javascript must be enabled/i.test(
    html
  );

  // If root exists and visible text is minimal, it is an unhydrated SPA
  if (hasSpaRoot && bodyText.length < 200) {
    return true;
  }

  if (hasJsWarning && bodyText.length < 150) {
    return true;
  }

  return false;
}

/**
 * Extracts basic title and stripped text for static page inspection
 */
export function parseStaticPageContent(html: string): { title: string; text: string } {
  const $ = cheerio.load(html);
  const title = $('title').text().trim() || $('h1').first().text().trim() || '';

  // Remove non-content elements
  $('script, style, noscript, svg, iframe').remove();
  const text = $('body').text().replace(/\s+/g, ' ').trim();

  return { title, text };
}

export class Tier1StaticScraper {
  private httpClient: ScraperHttpClient;
  private allowLocalhost: boolean;

  constructor(options: ScrapeOptions = {}) {
    this.allowLocalhost = options.allowLocalhost || false;
    this.httpClient = new ScraperHttpClient({
      timeoutMs: options.timeoutMs || 8000,
      allowLocalhost: this.allowLocalhost
    });
  }

  /**
   * Scrapes the target website using static Cheerio parsing.
   * Discovers policy links, crawls discovered pages, and checks compliance.
   */
  async scrape(targetUrl: string): Promise<ScrapedMerchantWebsite> {
    const scanStartTime = new Date().toISOString();
    const startTimeMs = Date.now();

    const sanitized = sanitizeUrlSyntax(targetUrl, this.allowLocalhost);
    if (!sanitized.isValid || !sanitized.sanitizedUrl) {
      return {
        targetUrl,
        merchantDomain: sanitized.domain || 'invalid',
        scanStartTime,
        scanEndTime: new Date().toISOString(),
        totalDurationMs: Date.now() - startTimeMs,
        pagesScraped: {},
        discoveredLinks: [],
        missingRequiredPages: [...MANDATORY_POLICY_PAGES],
        tierFallbackTriggered: false,
        isReachable: false,
        errorMessage: sanitized.failureReason || 'Invalid URL'
      };
    }

    const cleanUrl = sanitized.sanitizedUrl;
    const merchantDomain = sanitized.domain!;
    const pagesScraped: Record<string, ScrapedPage> = {};
    let discoveredLinks: DiscoveredLink[] = [];
    let isSpa = false;

    // 1. Fetch Landing Page
    const homeFetchStart = Date.now();
    try {
      const response = await this.httpClient.get(cleanUrl);
      const homeHtml = response.data;
      const parsedHome = parseStaticPageContent(homeHtml);

      isSpa = isClientSideSpa(homeHtml);

      pagesScraped['home'] = {
        url: cleanUrl,
        pageType: 'home',
        title: parsedHome.title,
        html: homeHtml,
        cleanedText: parsedHome.text,
        characterCount: parsedHome.text.length,
        tierUsed: 'tier1_static',
        fetchDurationMs: Date.now() - homeFetchStart,
        isSpaFallback: isSpa
      };

      // Extract compliance links from homepage
      discoveredLinks = extractPolicyLinks(homeHtml, cleanUrl);
    } catch (err: any) {
      return {
        targetUrl: cleanUrl,
        merchantDomain,
        scanStartTime,
        scanEndTime: new Date().toISOString(),
        totalDurationMs: Date.now() - startTimeMs,
        pagesScraped,
        discoveredLinks: [],
        missingRequiredPages: [...MANDATORY_POLICY_PAGES],
        tierFallbackTriggered: false,
        isReachable: false,
        errorMessage: err.message || 'Failed to reach merchant homepage'
      };
    }

    // 2. Fetch Discovered Policy Pages
    const foundPageTypes = new Set<PolicyPageType>();

    for (const link of discoveredLinks) {
      if (pagesScraped[link.pageType]) continue; // Already crawled this type

      const pageFetchStart = Date.now();
      try {
        const pageRes = await this.httpClient.get(link.url);
        const pageHtml = pageRes.data;
        const parsed = parseStaticPageContent(pageHtml);

        pagesScraped[link.pageType] = {
          url: link.url,
          pageType: link.pageType,
          title: parsed.title,
          html: pageHtml,
          cleanedText: parsed.text,
          characterCount: parsed.text.length,
          tierUsed: 'tier1_static',
          fetchDurationMs: Date.now() - pageFetchStart
        };

        foundPageTypes.add(link.pageType);
      } catch {
        // Individual policy fetch failure will be marked as missing
      }
    }

    // 3. Fallback: For any mandatory page not discovered in homepage links, try canonical route
    const missingTypes = MANDATORY_POLICY_PAGES.filter((t) => !foundPageTypes.has(t));

    for (const missingType of missingTypes) {
      const candidatePaths = CANONICAL_FALLBACK_PATHS[missingType] || [];
      for (const path of candidatePaths) {
        if (pagesScraped[missingType]) break;

        const fallbackUrl = `${new URL(cleanUrl).origin}${path}`;
        const fetchStart = Date.now();
        try {
          const res = await this.httpClient.get(fallbackUrl);
          const parsed = parseStaticPageContent(res.data);

          // If valid content found
          if (parsed.text.length > 50) {
            pagesScraped[missingType] = {
              url: fallbackUrl,
              pageType: missingType,
              title: parsed.title,
              html: res.data,
              cleanedText: parsed.text,
              characterCount: parsed.text.length,
              tierUsed: 'tier1_static',
              fetchDurationMs: Date.now() - fetchStart
            };
            foundPageTypes.add(missingType);
            discoveredLinks.push({
              url: fallbackUrl,
              pageType: missingType,
              anchorText: missingType,
              source: 'path_match'
            });
            break;
          }
        } catch {
          // Fallback route 404/failure is normal
        }
      }
    }

    // 4. Calculate Final Missing Required Pages
    const finalMissing = MANDATORY_POLICY_PAGES.filter((t) => !pagesScraped[t]);

    return {
      targetUrl: cleanUrl,
      merchantDomain,
      scanStartTime,
      scanEndTime: new Date().toISOString(),
      totalDurationMs: Date.now() - startTimeMs,
      pagesScraped,
      discoveredLinks,
      missingRequiredPages: finalMissing,
      tierFallbackTriggered: isSpa,
      isReachable: true
    };
  }
}
