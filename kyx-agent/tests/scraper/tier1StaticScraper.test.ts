import { describe, it, expect, vi, beforeEach } from 'vitest';
import {
  classifyLink,
  extractPolicyLinks
} from '../../src/services/scraper/linkExtractor.js';
import {
  isClientSideSpa,
  parseStaticPageContent,
  Tier1StaticScraper
} from '../../src/services/scraper/tier1StaticScraper.js';

describe('Policy Link Extractor & Classifier', () => {
  it('should accurately classify anchor texts and paths to PolicyPageTypes', () => {
    expect(classifyLink('https://store.in/privacy', 'Privacy Policy')).toBe('privacy_policy');
    expect(classifyLink('https://store.in/terms-and-conditions', 'Terms of Service')).toBe(
      'terms_and_conditions'
    );
    expect(classifyLink('https://store.in/refunds', 'Refund & Return Policy')).toBe(
      'refund_cancellation_policy'
    );
    expect(classifyLink('https://store.in/contact', 'Contact Us')).toBe('contact_us');
    expect(classifyLink('https://store.in/about-us', 'About Us')).toBe('about_us');
    expect(classifyLink('https://store.in/grievance', 'Grievance Redressal Officer')).toBe(
      'grievance_officer'
    );
    expect(classifyLink('https://store.in/blog/article-1', 'Read our latest blog')).toBeNull();
  });

  it('should extract compliance links from footer and navigation', () => {
    const html = `
      <!DOCTYPE html>
      <html>
        <head><title>BharatKart</title></head>
        <body>
          <nav>
            <a href="/about">About Us</a>
            <a href="/contact-us">Contact</a>
          </nav>
          <main>
            <h1>Welcome to BharatKart</h1>
          </main>
          <footer>
            <a href="/privacy-policy">Privacy Policy</a>
            <a href="/terms">Terms & Conditions</a>
            <a href="/refund-policy">Refund Policy</a>
            <a href="/grievance">Grievance Redressal</a>
          </footer>
        </body>
      </html>
    `;

    const links = extractPolicyLinks(html, 'https://bharatkart.in');
    expect(links.length).toBe(6);

    const types = links.map((l) => l.pageType);
    expect(types).toContain('about_us');
    expect(types).toContain('contact_us');
    expect(types).toContain('privacy_policy');
    expect(types).toContain('terms_and_conditions');
    expect(types).toContain('refund_cancellation_policy');
    expect(types).toContain('grievance_officer');
  });
});

describe('SPA Detection Heuristics', () => {
  it('should detect an empty client-side React/Vue SPA', () => {
    const spaHtml = `
      <!DOCTYPE html>
      <html>
        <head><title>React App</title></head>
        <body>
          <noscript>You need to enable JavaScript to run this app.</noscript>
          <div id="root"></div>
          <script src="/static/js/bundle.js"></script>
        </body>
      </html>
    `;
    expect(isClientSideSpa(spaHtml)).toBe(true);
  });

  it('should recognize a static content page as non-SPA', () => {
    const staticHtml = `
      <!DOCTYPE html>
      <html>
        <head><title>Traditional Store</title></head>
        <body>
          <h1>Welcome to our Store</h1>
          <p>We sell authentic Indian handcrafted goods across all 28 states with express delivery and secure escrow payments.</p>
          <p>Read our Terms and Conditions, Privacy Policies, and reach out to our Customer Support desk.</p>
        </body>
      </html>
    `;
    expect(isClientSideSpa(staticHtml)).toBe(false);
  });
});

describe('Static Page Content Parser', () => {
  it('should strip scripts, styles and extract clean readable text', () => {
    const html = `
      <html>
        <head><title>Privacy Policy - BharatKart</title></head>
        <body>
          <style>.hero { color: red; }</style>
          <h1>Privacy Disclosures</h1>
          <p>We comply with DPDP Act 2023. We do not store raw CVV numbers.</p>
          <script>console.log('tracking');</script>
        </body>
      </html>
    `;
    const { title, text } = parseStaticPageContent(html);
    expect(title).toBe('Privacy Policy - BharatKart');
    expect(text).toContain('We comply with DPDP Act 2023');
    expect(text).not.toContain('.hero');
    expect(text).not.toContain('console.log');
  });
});

describe('Tier1StaticScraper Mock Run', () => {
  it('should scrape landing page and discovered policies', async () => {
    const scraper = new Tier1StaticScraper({ allowLocalhost: true });

    // Mock httpClient get method
    const mockResponses: Record<string, string> = {
      'https://bharatkart.in': `
        <html><head><title>BharatKart Store</title></head>
        <body>
          <footer>
            <a href="/privacy">Privacy Policy</a>
            <a href="/terms">Terms of Service</a>
            <a href="/refund">Refund Policy</a>
            <a href="/contact">Contact</a>
            <a href="/about">About</a>
            <a href="/grievance">Grievance</a>
          </footer>
        </body></html>
      `,
      'https://bharatkart.in/privacy': `<html><body><h1>Privacy Policy</h1><p>Data privacy terms.</p></body></html>`,
      'https://bharatkart.in/terms': `<html><body><h1>Terms of Service</h1><p>Jurisdiction: Bengaluru.</p></body></html>`,
      'https://bharatkart.in/refund': `<html><body><h1>Refund Policy</h1><p>5-7 business days refund TAT.</p></body></html>`,
      'https://bharatkart.in/contact': `<html><body><h1>Contact Us</h1><p>Email: support@bharatkart.in</p></body></html>`,
      'https://bharatkart.in/about': `<html><body><h1>About BharatKart</h1><p>E-commerce retail solution.</p></body></html>`,
      'https://bharatkart.in/grievance': `<html><body><h1>Grievance Redressal</h1><p>Officer: Rajesh Kumar</p></body></html>`
    };

    (scraper as any).httpClient.get = vi.fn().mockImplementation(async (url: string) => {
      if (mockResponses[url]) {
        return { data: mockResponses[url], status: 200 };
      }
      throw new Error(`404 Not Found: ${url}`);
    });

    const result = await scraper.scrape('https://bharatkart.in');

    expect(result.isReachable).toBe(true);
    expect(result.missingRequiredPages.length).toBe(0);
    expect(result.discoveredLinks.length).toBe(6);
    expect(Object.keys(result.pagesScraped)).toContain('privacy_policy');
    expect(Object.keys(result.pagesScraped)).toContain('terms_and_conditions');
    expect(Object.keys(result.pagesScraped)).toContain('refund_cancellation_policy');
    expect(result.tierFallbackTriggered).toBe(false);
  });

  it('should identify missing policy pages when not present', async () => {
    const scraper = new Tier1StaticScraper({ allowLocalhost: true });

    (scraper as any).httpClient.get = vi.fn().mockImplementation(async (url: string) => {
      if (url === 'https://incomplete-store.in') {
        return {
          data: `<html><body><a href="/about">About</a></body></html>`,
          status: 200
        };
      }
      if (url === 'https://incomplete-store.in/about') {
        return { data: `<html><body><h1>About</h1></body></html>`, status: 200 };
      }
      throw new Error('404');
    });

    const result = await scraper.scrape('https://incomplete-store.in');

    expect(result.isReachable).toBe(true);
    expect(result.missingRequiredPages).toContain('privacy_policy');
    expect(result.missingRequiredPages).toContain('terms_and_conditions');
    expect(result.missingRequiredPages).toContain('refund_cancellation_policy');
    expect(result.missingRequiredPages).toContain('grievance_officer');
  });
});
