import express from 'express';
import { store1Router } from './stores/store1Compliant.js';
import { store2Router } from './stores/store2MissingPolicies.js';
import { store3Router } from './stores/store3Prohibited.js';
import { store4Router } from './stores/store4Spa.js';
import { store5Router } from './stores/store5Error.js';

export function createMockMerchantApp() {
  const app = express();

  app.use(express.json());

  // Mount Store Scenarios
  app.use('/store-1-compliant', store1Router);
  app.use('/store-2-missing-policies', store2Router);
  app.use('/store-3-prohibited', store3Router);
  app.use('/store-4-spa', store4Router);
  app.use('/store-5-error', store5Router);

  // Health check and root directory index
  app.get('/', (req, res) => {
    res.send(`
      <!DOCTYPE html>
      <html>
        <head><title>ComplianceAI Mock Merchant Testbed</title></head>
        <body>
          <h1>ComplianceAI Mock Merchant Testbed (Port 3002)</h1>
          <ul>
            <li><a href="/store-1-compliant">Store 1: Fully Compliant Store</a></li>
            <li><a href="/store-2-missing-policies">Store 2: Missing Policies Store</a></li>
            <li><a href="/store-3-prohibited">Store 3: Prohibited Gambling Store</a></li>
            <li><a href="/store-4-spa">Store 4: Client-Side React SPA Store</a></li>
            <li><a href="/store-5-error">Store 5: 500 Error Server</a></li>
          </ul>
        </body>
      </html>
    `);
  });

  return app;
}

// Start standalone if executed directly
if (import.meta.url === `file://${process.argv[1]}` || process.env.NODE_ENV !== 'test') {
  const app = createMockMerchantApp();
  const PORT = process.env.PORT || 3002;
  app.listen(PORT, () => {
    console.log(`[MockMerchantServer] Running on http://localhost:${PORT}`);
  });
}
