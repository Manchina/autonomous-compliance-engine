import { Router } from 'express';

export const store4Router = Router();

store4Router.get('/', (req, res) => {
  res.send(`
    <!DOCTYPE html>
    <html lang="en">
      <head>
        <meta charset="UTF-8" />
        <title>ArtisanRoots SPA - Modern Handicrafts</title>
      </head>
      <body>
        <noscript>You need to enable JavaScript to view this application.</noscript>
        <div id="root">
          <p>Loading application resources...</p>
        </div>
        <script>
          // Client-side hydration mock
          window.addEventListener('DOMContentLoaded', () => {
            setTimeout(() => {
              const root = document.getElementById('root');
              if (root) {
                root.innerHTML = \`
                  <header>
                    <h1>ArtisanRoots Digital Craft Private Limited</h1>
                    <p>Direct from Indian master craftsmen to your living room.</p>
                  </header>
                  <main>
                    <h2>Organic Terracotta Pottery</h2>
                    <p>Price: ₹1,499 (All taxes included)</p>
                  </main>
                  <footer>
                    <nav>
                      <a href="/store-4-spa/about">About Us</a> |
                      <a href="/store-4-spa/contact">Contact</a> |
                      <a href="/store-4-spa/privacy-policy">Privacy Policy</a> |
                      <a href="/store-4-spa/terms">Terms of Service</a> |
                      <a href="/store-4-spa/refund-policy">Refund Policy</a> |
                      <a href="/store-4-spa/grievance">Grievance Redressal</a>
                    </nav>
                  </footer>
                \`;
              }
            }, 100);
          });
        </script>
      </body>
    </html>
  `);
});

store4Router.get('/about', (req, res) => {
  res.send(`<html><body><h1>About ArtisanRoots</h1><p>ArtisanRoots Digital Craft Private Limited is an ethical commerce platform.</p></body></html>`);
});

store4Router.get('/contact', (req, res) => {
  res.send(`<html><body><h1>Contact Us</h1><p>Email: care@artisanroots.in | Phone: +91-80-45678901 | Address: Indiranagar, Bengaluru - 560038</p></body></html>`);
});

store4Router.get('/privacy-policy', (req, res) => {
  res.send(`<html><body><h1>Privacy Disclosures</h1><p>Compliant with DPDP Act 2023. No raw CVV or card credentials stored.</p></body></html>`);
});

store4Router.get('/terms', (req, res) => {
  res.send(`<html><body><h1>Terms of Service</h1><p>Governed by the laws of India. Jurisdiction: Bengaluru Courts.</p></body></html>`);
});

store4Router.get('/refund-policy', (req, res) => {
  res.send(`<html><body><h1>Refund Policy</h1><p>Refunds processed in 5-7 working days to original payment source.</p></body></html>`);
});

store4Router.get('/grievance', (req, res) => {
  res.send(`<html><body><h1>Grievance Redressal</h1><p>Officer: Priya Nair, Email: grievance@artisanroots.in, Phone: +91-80-45678902</p></body></html>`);
});
