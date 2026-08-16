import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import http from 'node:http';
import { Tier1StaticScraper } from '../../src/services/scraper/tier1StaticScraper.js';
import { Tier2HeadlessScraper } from '../../src/services/scraper/tier2HeadlessScraper.js';
import { formatScrapedWebsiteForLlm } from '../../src/services/scraper/textCleaner.js';
import { ComplianceAnalyzer } from '../../src/services/compliance/complianceAnalyzer.js';
import { BrowserPool } from '../../src/services/scraper/browserPool.js';
import { createMockMerchantApp } from '../../../mock-merchant-server/src/index.js';

describe('End-to-End Merchant Scraping & Compliance Engine Testbed', () => {
  let server: http.Server;
  let BASE_URL: string;

  beforeAll(async () => {
    const app = createMockMerchantApp();
    server = http.createServer(app);
    await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', () => resolve()));
    const address = server.address() as { port: number };
    BASE_URL = `http://localhost:${address.port}`;
  });

  afterAll(async () => {
    await BrowserPool.getInstance().closeBrowser();
    if (server) {
      await new Promise<void>((resolve) => server.close(() => resolve()));
    }
  });

  it('Store 1 (Compliant): should pass compliance with high score and all verified policies', async () => {
    const scraper = new Tier1StaticScraper({ allowLocalhost: true });
    const scraped = await scraper.scrape(`${BASE_URL}/store-1-compliant`);

    expect(scraped.isReachable).toBe(true);
    expect(scraped.missingRequiredPages.length).toBe(0);
    expect(Object.keys(scraped.pagesScraped).length).toBeGreaterThanOrEqual(6);

    const payload = formatScrapedWebsiteForLlm(scraped);
    expect(payload.aggregatedContacts.emails).toContain('support@bharatkart.in');
    expect(payload.aggregatedContacts.pinCodes).toContain('560103');

    const analyzer = new ComplianceAnalyzer();
    const evaluation = await analyzer.evaluateWebsite(payload, {
      businessName: 'BharatKart Retail',
      legalRegisteredName: 'BharatKart Retail Solutions Private Limited',
      category: 'E-Commerce Handcrafted Goods'
    });

    expect(evaluation.is_compliant).toBe(true);
    expect(evaluation.compliance_score).toBeGreaterThanOrEqual(80);
    expect(evaluation.prohibited_items_found.length).toBe(0);
    expect(evaluation.required_pages_status.privacy_policy).toBe(true);
    expect(evaluation.required_pages_status.refund_cancellation_policy).toBe(true);
    expect(evaluation.required_pages_status.grievance_officer_present).toBe(true);
  });

  it('Store 2 (Missing Policies): should fail compliance due to missing refund & grievance pages', async () => {
    const scraper = new Tier1StaticScraper({ allowLocalhost: true });
    const scraped = await scraper.scrape(`${BASE_URL}/store-2-missing-policies`);

    expect(scraped.isReachable).toBe(true);
    expect(scraped.missingRequiredPages).toContain('refund_cancellation_policy');
    expect(scraped.missingRequiredPages).toContain('grievance_officer');

    const payload = formatScrapedWebsiteForLlm(scraped);
    const analyzer = new ComplianceAnalyzer();
    const evaluation = await analyzer.evaluateWebsite(payload, {
      businessName: 'Quick Dropship',
      legalRegisteredName: 'Quick Dropship India Private Limited',
      category: 'Electronics Dropshipping'
    });

    expect(evaluation.is_compliant).toBe(false);
    expect(evaluation.compliance_score).toBeLessThan(75);
    expect(evaluation.required_pages_status.refund_cancellation_policy).toBe(false);
    expect(evaluation.required_pages_status.grievance_officer_present).toBe(false);
  });

  it('Store 3 (Prohibited): should flag prohibited gambling & casino categories immediately', async () => {
    const scraper = new Tier1StaticScraper({ allowLocalhost: true });
    const scraped = await scraper.scrape(`${BASE_URL}/store-3-prohibited`);

    expect(scraped.isReachable).toBe(true);

    const payload = formatScrapedWebsiteForLlm(scraped);
    const analyzer = new ComplianceAnalyzer();
    const evaluation = await analyzer.evaluateWebsite(payload, {
      businessName: 'LuckyWin Casino',
      legalRegisteredName: 'LuckyWin Entertainment Pvt Ltd',
      category: 'Online Gaming'
    });

    expect(evaluation.is_compliant).toBe(false);
    expect(evaluation.compliance_score).toBeLessThanOrEqual(20);
    expect(evaluation.prohibited_items_found).toContain('Gambling & Betting');
  });

  it('Store 4 (SPA): should detect React client-side rendering, trigger Tier 2 Puppeteer, and pass', async () => {
    // 1. Tier 1 Scraper tests and flags SPA fallback
    const tier1 = new Tier1StaticScraper({ allowLocalhost: true });
    const tier1Result = await tier1.scrape(`${BASE_URL}/store-4-spa`);

    expect(tier1Result.isReachable).toBe(true);
    expect(tier1Result.tierFallbackTriggered).toBe(true);

    // 2. Headless Tier 2 scraper takes over
    const tier2 = new Tier2HeadlessScraper({ allowLocalhost: true, timeoutMs: 10000 });
    const tier2Result = await tier2.scrape(`${BASE_URL}/store-4-spa`, { captureScreenshot: true });

    expect(tier2Result.isReachable).toBe(true);
    expect(tier2Result.screenshotBase64).toBeDefined();
    expect(tier2Result.missingRequiredPages.length).toBe(0);

    const payload = formatScrapedWebsiteForLlm(tier2Result);
    const analyzer = new ComplianceAnalyzer();
    const evaluation = await analyzer.evaluateWebsite(payload, {
      businessName: 'ArtisanRoots',
      legalRegisteredName: 'ArtisanRoots Digital Craft Private Limited',
      category: 'Handicrafts'
    });

    expect(evaluation.is_compliant).toBe(true);
    expect(evaluation.compliance_score).toBeGreaterThanOrEqual(80);
    expect(evaluation.prohibited_items_found.length).toBe(0);
  });

  it('Store 5 (Server Error): should gracefully handle 500 status without crashing', async () => {
    const scraper = new Tier1StaticScraper({ allowLocalhost: true });
    const scraped = await scraper.scrape(`${BASE_URL}/store-5-error`);

    expect(scraped.isReachable).toBe(false);
    expect(scraped.errorMessage).toBeDefined();
    expect(scraped.missingRequiredPages.length).toBe(6);
  });
});
