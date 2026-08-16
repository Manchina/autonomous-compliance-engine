import { BrowserPool } from './browserPool.js';
import {
  DiscoveredLink,
  PolicyPageType,
  ScrapedMerchantWebsite,
  ScrapedPage,
  ScrapeOptions
} from './types.js';
import { extractPolicyLinks } from './linkExtractor.js';
import { parseStaticPageContent, MANDATORY_POLICY_PAGES } from './tier1StaticScraper.js';
import { sanitizeUrlSyntax } from './urlSanitizer.js';

export interface HeadlessScrapeOptions extends ScrapeOptions {
  captureScreenshot?: boolean;
  viewportWidth?: number;
  viewportHeight?: number;
  waitForSelectorTimeoutMs?: number;
}

const BLOCKED_DOMAINS = [
  'google-analytics.com',
  'googletagmanager.com',
  'facebook.net',
  'hotjar.com',
  'clarity.ms',
  'mixpanel.com',
  'segment.io',
  'doubleclick.net'
];

export class Tier2HeadlessScraper {
  private browserPool: BrowserPool;
  private allowLocalhost: boolean;
  private timeoutMs: number;

  constructor(options: HeadlessScrapeOptions = {}) {
    this.allowLocalhost = options.allowLocalhost || false;
    this.timeoutMs = options.timeoutMs || 12000;
    this.browserPool = BrowserPool.getInstance();
  }

  /**
   * Performs an optimized headless browser crawl with request interception,
   * JS hydration, policy page extraction, and audit screenshot capture.
   */
  async scrape(
    targetUrl: string,
    options: HeadlessScrapeOptions = {}
  ): Promise<ScrapedMerchantWebsite> {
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
        tierFallbackTriggered: true,
        isReachable: false,
        errorMessage: sanitized.failureReason || 'Invalid URL'
      };
    }

    const cleanUrl = sanitized.sanitizedUrl;
    const merchantDomain = sanitized.domain!;
    const pagesScraped: Record<string, ScrapedPage> = {};
    let discoveredLinks: DiscoveredLink[] = [];
    let screenshotBase64: string | undefined;

    const { page, close } = await this.browserPool.createPage();

    try {
      // 1. Configure Request Interception (Block heavy media, fonts, and trackers)
      await page.setRequestInterception(true);
      const shouldCaptureScreenshot = options.captureScreenshot !== false;

      page.on('request', (req) => {
        const resourceType = req.resourceType();
        const reqUrl = req.url().toLowerCase();

        // Block analytics & tracking scripts
        if (BLOCKED_DOMAINS.some((d) => reqUrl.includes(d))) {
          req.abort();
          return;
        }

        // Intercept based on screenshot requirement
        if (!shouldCaptureScreenshot) {
          if (['image', 'media', 'font', 'stylesheet', 'other'].includes(resourceType)) {
            req.abort();
            return;
          }
        } else {
          // Block only heavy media & fonts during screenshot capture
          if (['media', 'font'].includes(resourceType)) {
            req.abort();
            return;
          }
        }

        req.continue();
      });

      // 2. Navigate and render Landing Page
      const homeFetchStart = Date.now();
      await page.goto(cleanUrl, {
        waitUntil: 'domcontentloaded',
        timeout: this.timeoutMs
      });

      // Wait a short grace period for React/Vue client hydration
      await new Promise((r) => setTimeout(r, 600));

      // Extract rendered DOM HTML
      const homeHtml = await page.content();
      const parsedHome = parseStaticPageContent(homeHtml);

      // Capture visual audit screenshot
      if (shouldCaptureScreenshot) {
        const screenshotBuffer = await page.screenshot({
          type: 'jpeg',
          quality: 70,
          fullPage: false
        });
        screenshotBase64 = Buffer.from(screenshotBuffer).toString('base64');
      }

      pagesScraped['home'] = {
        url: cleanUrl,
        pageType: 'home',
        title: parsedHome.title,
        html: homeHtml,
        cleanedText: parsedHome.text,
        characterCount: parsedHome.text.length,
        tierUsed: 'tier2_headless',
        fetchDurationMs: Date.now() - homeFetchStart
      };

      // Extract compliance links from fully rendered DOM
      discoveredLinks = extractPolicyLinks(homeHtml, cleanUrl);

      // 3. Render and extract discovered policy pages
      const foundPageTypes = new Set<PolicyPageType>();

      for (const link of discoveredLinks) {
        if (pagesScraped[link.pageType]) continue;

        const pageFetchStart = Date.now();
        try {
          await page.goto(link.url, {
            waitUntil: 'domcontentloaded',
            timeout: this.timeoutMs
          });

          await new Promise((r) => setTimeout(r, 300));
          const pageHtml = await page.content();
          const parsed = parseStaticPageContent(pageHtml);

          pagesScraped[link.pageType] = {
            url: link.url,
            pageType: link.pageType,
            title: parsed.title,
            html: pageHtml,
            cleanedText: parsed.text,
            characterCount: parsed.text.length,
            tierUsed: 'tier2_headless',
            fetchDurationMs: Date.now() - pageFetchStart
          };

          foundPageTypes.add(link.pageType);
        } catch {
          // Individual page failure
        }
      }

      // Calculate missing pages
      const missingRequiredPages = MANDATORY_POLICY_PAGES.filter(
        (t) => !pagesScraped[t]
      );

      return {
        targetUrl: cleanUrl,
        merchantDomain,
        scanStartTime,
        scanEndTime: new Date().toISOString(),
        totalDurationMs: Date.now() - startTimeMs,
        pagesScraped,
        discoveredLinks,
        missingRequiredPages,
        tierFallbackTriggered: true,
        screenshotBase64,
        isReachable: true
      };
    } catch (err: any) {
      return {
        targetUrl: cleanUrl,
        merchantDomain,
        scanStartTime,
        scanEndTime: new Date().toISOString(),
        totalDurationMs: Date.now() - startTimeMs,
        pagesScraped,
        discoveredLinks,
        missingRequiredPages: [...MANDATORY_POLICY_PAGES],
        tierFallbackTriggered: true,
        isReachable: false,
        errorMessage: err.message || 'Headless browser crawl failed'
      };
    } finally {
      await close();
    }
  }
}
