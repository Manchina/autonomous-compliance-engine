import { describe, it, expect } from 'vitest';
import { extractContactInfo } from '../../src/services/scraper/contactExtractor.js';
import {
  cleanHtmlToText,
  formatScrapedWebsiteForLlm
} from '../../src/services/scraper/textCleaner.js';
import { ScrapedMerchantWebsite } from '../../src/services/scraper/types.js';

describe('Contact Information Extractor', () => {
  it('should extract Indian emails, phone numbers, and PIN codes from unstructured text', () => {
    const rawContent = `
      Need help? Reach out to BharatKart Customer Operations:
      Email us at support@bharatkart.in or grievance.officer@bharatkart.com
      Call our helpline at +91-9876543210 or 080-23456789 (Mon-Sat 9AM-6PM).
      Registered Office Address:
      Building 42, Outer Ring Road, Bellandur, Bengaluru, Karnataka - 560103, India.
    `;

    const contacts = extractContactInfo(rawContent);

    expect(contacts.emails).toContain('support@bharatkart.in');
    expect(contacts.emails).toContain('grievance.officer@bharatkart.com');
    expect(contacts.phoneNumbers).toContain('+919876543210');
    expect(contacts.pinCodes).toContain('560103');
    expect(contacts.rawAddressSnippets.length).toBeGreaterThan(0);
    expect(contacts.rawAddressSnippets[0]).toContain('560103');
  });

  it('should filter out junk phone numbers like 0000000000', () => {
    const junkText = 'Call us at 0000000000 or 1234567890';
    const contacts = extractContactInfo(junkText);
    expect(contacts.phoneNumbers.length).toBe(0);
  });
});

describe('HTML Text Cleaner & Token Normalizer', () => {
  it('should strip scripts, styles, cookie banners and format headings', () => {
    const dirtyHtml = `
      <!DOCTYPE html>
      <html>
        <head><title>Refund Policy - BharatKart</title></head>
        <body>
          <div id="cookie-banner">Accept cookies for best experience <button>OK</button></div>
          <nav><a href="/">Home</a><a href="/cart">Cart</a></nav>
          <main>
            <h1>Refund and Cancellation Policy</h1>
            <p>Customers can request a refund within 7 days of receiving the item.</p>
            <h2>Refund Timelines</h2>
            <ul>
              <li>UPI / NetBanking: 2-3 working days</li>
              <li>Credit / Debit Card: 5-7 working days</li>
            </ul>
          </main>
          <script>window.dataLayer = [];</script>
          <style>.btn { color: #fff; }</style>
        </body>
      </html>
    `;

    const { text, title } = cleanHtmlToText(dirtyHtml, 3000);

    expect(title).toBe('Refund Policy - BharatKart');
    expect(text).toContain('Refund and Cancellation Policy');
    expect(text).toContain('UPI / NetBanking: 2-3 working days');
    expect(text).not.toContain('Accept cookies');
    expect(text).not.toContain('window.dataLayer');
    expect(text).not.toContain('.btn {');
  });

  it('should truncate excessively long text to protect LLM token budget', () => {
    const hugeParagraph = 'A'.repeat(5000);
    const html = `<html><body><p>${hugeParagraph}</p></body></html>`;

    const { text } = cleanHtmlToText(html, 1000);

    expect(text.length).toBeLessThanOrEqual(1100);
    expect(text).toContain('Content truncated for token efficiency');
  });

  it('should assemble a token-optimized multi-page payload for GPT-4o', () => {
    const mockScraped: ScrapedMerchantWebsite = {
      targetUrl: 'https://bharatkart.in',
      merchantDomain: 'bharatkart.in',
      scanStartTime: '2026-08-16T12:00:00.000Z',
      scanEndTime: '2026-08-16T12:00:02.000Z',
      totalDurationMs: 2000,
      missingRequiredPages: ['grievance_officer'],
      discoveredLinks: [],
      tierFallbackTriggered: false,
      isReachable: true,
      pagesScraped: {
        home: {
          url: 'https://bharatkart.in',
          pageType: 'home',
          title: 'BharatKart Online',
          html: '<html><body><h1>Welcome</h1><p>Contact: support@bharatkart.in</p></body></html>',
          cleanedText: 'Welcome',
          characterCount: 7,
          tierUsed: 'tier1_static',
          fetchDurationMs: 120
        },
        privacy_policy: {
          url: 'https://bharatkart.in/privacy',
          pageType: 'privacy_policy',
          title: 'Privacy Policy',
          html: '<html><body><h1>Privacy</h1><p>We do not store CVVs.</p></body></html>',
          cleanedText: 'Privacy',
          characterCount: 7,
          tierUsed: 'tier1_static',
          fetchDurationMs: 100
        }
      }
    };

    const payload = formatScrapedWebsiteForLlm(mockScraped, 3000);

    expect(payload.merchantDomain).toBe('bharatkart.in');
    expect(payload.missingMandatoryPages).toContain('grievance_officer');
    expect(payload.aggregatedContacts.emails).toContain('support@bharatkart.in');
    expect(payload.combinedTextForLlm).toContain('PAGE: PRIVACY_POLICY');
    expect(payload.totalTokenEstimate).toBeGreaterThan(0);
  });
});
