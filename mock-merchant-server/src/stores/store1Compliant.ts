import { Router } from 'express';

export const store1Router = Router();

// 1. Home
store1Router.get('/', (req, res) => {
  res.send(`
    <!DOCTYPE html>
    <html lang="en">
      <head>
        <meta charset="UTF-8" />
        <title>BharatKart Retail - Authentic Indian Goods</title>
      </head>
      <body>
        <header>
          <h1>BharatKart Retail Solutions Private Limited</h1>
          <p>India's premier marketplace for authentic handcrafted goods.</p>
        </header>
        <main>
          <section>
            <h2>Featured Handcrafted Products</h2>
            <div>
              <h3>Handwoven Pashmina Shawl</h3>
              <p>Price: ₹4,999 (Inclusive of 18% GST)</p>
            </div>
            <div>
              <h3>Brass Pooja Thali Set</h3>
              <p>Price: ₹1,299 (Inclusive of all taxes)</p>
            </div>
          </section>
        </main>
        <footer>
          <nav>
            <a href="/store-1-compliant/about">About Us</a> |
            <a href="/store-1-compliant/contact">Contact Us</a> |
            <a href="/store-1-compliant/privacy-policy">Privacy Policy</a> |
            <a href="/store-1-compliant/terms">Terms of Service</a> |
            <a href="/store-1-compliant/refund-policy">Refund & Cancellation Policy</a> |
            <a href="/store-1-compliant/grievance">Grievance Redressal Officer</a>
          </nav>
          <p>© 2026 BharatKart Retail Solutions Private Limited. All Rights Reserved.</p>
        </footer>
      </body>
    </html>
  `);
});

// 2. About Us
store1Router.get('/about', (req, res) => {
  res.send(`
    <!DOCTYPE html>
    <html>
      <head><title>About Us - BharatKart Retail</title></head>
      <body>
        <h1>About BharatKart Retail Solutions</h1>
        <p>BharatKart Retail Solutions Private Limited is a registered Indian private limited company incorporated under the Companies Act, 2013. We empower regional rural artisans across India.</p>
        <p>CIN: U52100KA2024PTC189234 | GSTIN: 29AABCB1234F1Z5</p>
      </body>
    </html>
  `);
});

// 3. Contact Us
store1Router.get('/contact', (req, res) => {
  res.send(`
    <!DOCTYPE html>
    <html>
      <head><title>Contact Us - BharatKart</title></head>
      <body>
        <h1>Customer Support & Registered Office</h1>
        <p>Customer Support Helpline: +91-80-23456789 (Mon-Sat 9AM-7PM IST)</p>
        <p>Email: support@bharatkart.in</p>
        <p>Registered Address: 4th Floor, Tech Hub Tower, Outer Ring Road, Bellandur, Bengaluru, Karnataka - 560103, India.</p>
      </body>
    </html>
  `);
});

// 4. Privacy Policy
store1Router.get('/privacy-policy', (req, res) => {
  res.send(`
    <!DOCTYPE html>
    <html>
      <head><title>Privacy Policy - BharatKart</title></head>
      <body>
        <h1>Privacy Policy & DPDP Act Disclosures</h1>
        <p>BharatKart Retail Solutions Private Limited is committed to protecting your personal data in full compliance with the Digital Personal Data Protection (DPDP) Act, 2023.</p>
        <h2>Payment Security & Card Data</h2>
        <p>We do not store your raw card credentials or CVV numbers on our servers. All transactions are tokenized and processed securely through RBI-authorized payment aggregators.</p>
      </body>
    </html>
  `);
});

// 5. Terms of Service
store1Router.get('/terms', (req, res) => {
  res.send(`
    <!DOCTYPE html>
    <html>
      <head><title>Terms of Service - BharatKart</title></head>
      <body>
        <h1>Terms and Conditions</h1>
        <p>These terms govern your use of the BharatKart marketplace platform.</p>
        <h2>Governing Law & Jurisdiction</h2>
        <p>This agreement is governed by the laws of India. Any legal dispute or claim arising hereunder shall be subject to the exclusive jurisdiction of the competent courts of Bengaluru, Karnataka, India.</p>
      </body>
    </html>
  `);
});

// 6. Refund & Cancellation Policy
store1Router.get('/refund-policy', (req, res) => {
  res.send(`
    <!DOCTYPE html>
    <html>
      <head><title>Refund & Cancellation Policy - BharatKart</title></head>
      <body>
        <h1>Refund & Cancellation Policy</h1>
        <p>Customers can cancel orders within 24 hours of placement or initiate a return within 7 days of delivery.</p>
        <h2>Refund Turnaround Time (TAT)</h2>
        <p>Once approved, refunds are credited back to the original payment method within 5-7 working days as per standard banking timelines.</p>
      </body>
    </html>
  `);
});

// 7. Grievance Redressal
store1Router.get('/grievance', (req, res) => {
  res.send(`
    <!DOCTYPE html>
    <html>
      <head><title>Grievance Redressal Mechanism - BharatKart</title></head>
      <body>
        <h1>Grievance Redressal Mechanism</h1>
        <p>In accordance with the Consumer Protection (E-Commerce) Rules, 2020, our designated Grievance Officer details are published below:</p>
        <p><strong>Grievance Officer:</strong> Mr. Rajesh Kumar</p>
        <p><strong>Designation:</strong> Head of Compliance & Customer Redressal</p>
        <p><strong>Email:</strong> grievance.officer@bharatkart.in</p>
        <p><strong>Phone:</strong> +91-80-23456790</p>
        <p><strong>Address:</strong> Tech Hub Tower, Bellandur, Bengaluru - 560103, Karnataka</p>
        <p>Acknowledgement SLA: Within 48 hours | Resolution SLA: Within 30 days.</p>
      </body>
    </html>
  `);
});
