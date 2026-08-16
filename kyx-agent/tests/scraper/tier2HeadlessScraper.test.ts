import { describe, it, expect, afterAll } from 'vitest';
import http from 'node:http';
import { BrowserPool } from '../../src/services/scraper/browserPool.js';
import { Tier2HeadlessScraper } from '../../src/services/scraper/tier2HeadlessScraper.js';

describe('BrowserPool & Lifecycle Management', () => {
  afterAll(async () => {
    await BrowserPool.getInstance().closeBrowser();
  });

  it('should create and reuse a singleton browser instance', async () => {
    const pool = BrowserPool.getInstance({ headless: true });
    const { page, close } = await pool.createPage();

    expect(page).toBeDefined();
    expect(pool.getStats().isConnected).toBe(true);
    expect(pool.getStats().requestCount).toBeGreaterThanOrEqual(1);

    await close();
  });
});

describe('Tier 2 Headless Scraper Tests', () => {
  let server: http.Server;
  const PORT = 3899;

  afterAll(async () => {
    await BrowserPool.getInstance().closeBrowser();
    if (server) {
      await new Promise<void>((resolve) => server.close(() => resolve()));
    }
  });

  it('should render client-side JavaScript content and capture screenshot', async () => {
    // Spin up an ephemeral local HTTP test server serving JS-rendered markup
    server = http.createServer((req, res) => {
      const url = req.url || '/';
      if (url === '/' || url === '') {
        res.writeHead(200, { 'Content-Type': 'text/html' });
        res.end(`
          <!DOCTYPE html>
          <html>
            <head><title>Hydrated SPA Store</title></head>
            <body>
              <div id="root">Loading application...</div>
              <script>
                // Simulate React client-side DOM rendering
                setTimeout(() => {
                  document.getElementById('root').innerHTML = \`
                    <header><h1>Bharat SPA Handicrafts</h1></header>
                    <main><p>Welcome to our modern client-side e-commerce storefront.</p></main>
                    <footer>
                      <a href="/privacy-policy">Privacy Policy</a>
                      <a href="/terms">Terms & Conditions</a>
                      <a href="/refund-policy">Refund Policy</a>
                      <a href="/contact">Contact</a>
                      <a href="/about">About Us</a>
                      <a href="/grievance">Grievance Redressal</a>
                    </footer>
                  \`;
                }, 100);
              </script>
            </body>
          </html>
        `);
      } else if (url === '/privacy-policy') {
        res.writeHead(200, { 'Content-Type': 'text/html' });
        res.end(`<html><body><h1>Privacy Policy</h1><p>DPDP Act 2023 Compliant.</p></body></html>`);
      } else if (url === '/terms') {
        res.writeHead(200, { 'Content-Type': 'text/html' });
        res.end(`<html><body><h1>Terms & Conditions</h1><p>Jurisdiction: Bengaluru, India.</p></body></html>`);
      } else if (url === '/refund-policy') {
        res.writeHead(200, { 'Content-Type': 'text/html' });
        res.end(`<html><body><h1>Refund Policy</h1><p>Refunds processed in 5-7 working days.</p></body></html>`);
      } else if (url === '/contact') {
        res.writeHead(200, { 'Content-Type': 'text/html' });
        res.end(`<html><body><h1>Contact Us</h1><p>Email: support@bharatspa.in</p></body></html>`);
      } else if (url === '/about') {
        res.writeHead(200, { 'Content-Type': 'text/html' });
        res.end(`<html><body><h1>About Us</h1><p>Authentic artisans platform.</p></body></html>`);
      } else if (url === '/grievance') {
        res.writeHead(200, { 'Content-Type': 'text/html' });
        res.end(`<html><body><h1>Grievance Redressal</h1><p>Officer: Amit Sharma</p></body></html>`);
      } else {
        res.writeHead(404, { 'Content-Type': 'text/plain' });
        res.end('Not found');
      }
    });

    await new Promise<void>((resolve) => server.listen(PORT, '127.0.0.1', () => resolve()));

    const scraper = new Tier2HeadlessScraper({
      allowLocalhost: true,
      timeoutMs: 10000
    });

    const result = await scraper.scrape(`http://localhost:${PORT}`, {
      captureScreenshot: true
    });

    expect(result.isReachable).toBe(true);
    expect(result.pagesScraped['home']).toBeDefined();
    expect(result.pagesScraped['home'].cleanedText).toContain('Bharat SPA Handicrafts');
    expect(result.pagesScraped['home'].cleanedText).toContain('Welcome to our modern client-side');
    expect(result.screenshotBase64).toBeDefined();
    expect(result.screenshotBase64?.length).toBeGreaterThan(100);
    expect(result.missingRequiredPages.length).toBe(0);
  });
});
