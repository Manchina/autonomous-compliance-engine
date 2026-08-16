import { Router } from 'express';

export const store2Router = Router();

store2Router.get('/', (req, res) => {
  res.send(`
    <!DOCTYPE html>
    <html>
      <head><title>Quick Dropship India - Cheap Gadgets</title></head>
      <body>
        <h1>Quick Dropship India</h1>
        <p>Direct wholesale gadgets delivered to your doorstep.</p>
        <section>
          <div>Wireless Earbuds - ₹499</div>
          <div>Smart Watch - ₹899</div>
        </section>
        <footer>
          <a href="/store-2-missing-policies/about">About Us</a> |
          <a href="/store-2-missing-policies/contact">Contact</a>
        </footer>
      </body>
    </html>
  `);
});

store2Router.get('/about', (req, res) => {
  res.send(`
    <html><body>
      <h1>About Us</h1>
      <p>We are an online dropshipping team shipping electronics.</p>
    </body></html>
  `);
});

store2Router.get('/contact', (req, res) => {
  res.send(`
    <html><body>
      <h1>Contact</h1>
      <p>Email: admin@quickdropship.test</p>
    </body></html>
  `);
});
