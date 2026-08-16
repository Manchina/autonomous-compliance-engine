import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import http from 'node:http';
import { executeStage3WebsiteScan } from '../../src/services/kyx/stages/stage3WebsiteScan.js';
import { WebsiteScrapeRepository } from '../../src/db/models/websiteScrapeResult.js';
import { BrowserPool } from '../../src/services/scraper/browserPool.js';
import { createMockMerchantApp } from '../../../mock-merchant-server/src/index.js';

describe('KYX Stage 3: Autonomous Website Scan Pipeline Runner', () => {
  let server: http.Server;
  let BASE_URL: string;
  const repository = new WebsiteScrapeRepository();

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

  it('should successfully run Stage 3 scan on compliant merchant and persist records', async () => {
    const merchantId = 'mch_bharatkart_001';

    const result = await executeStage3WebsiteScan({
      merchantId,
      websiteUrl: `${BASE_URL}/store-1-compliant`,
      context: {
        businessName: 'BharatKart Retail',
        legalRegisteredName: 'BharatKart Retail Solutions Private Limited',
        category: 'E-Commerce Retail'
      },
      options: {
        allowLocalhost: true,
        repository
      }
    });

    expect(result.status).toBe('passed');
    expect(result.isCompliant).toBe(true);
    expect(result.complianceScore).toBeGreaterThanOrEqual(80);
    expect(result.verificationCheck.check_type).toBe('website_compliance');
    expect(result.verificationCheck.status).toBe('passed');
    expect(result.persistedRecord).toBeDefined();
    expect(result.persistedRecord?.merchant_id).toBe(merchantId);

    // Verify database repository retrieval
    const dbRecords = await repository.findByMerchantId(merchantId);
    expect(dbRecords.length).toBe(1);
    expect(dbRecords[0].compliance_score).toBe(result.complianceScore);
  });

  it('should flag merchant with missing policies as warning/failed', async () => {
    const merchantId = 'mch_quickdropship_002';

    const result = await executeStage3WebsiteScan({
      merchantId,
      websiteUrl: `${BASE_URL}/store-2-missing-policies`,
      context: {
        businessName: 'Quick Dropship',
        legalRegisteredName: 'Quick Dropship India Pvt Ltd',
        category: 'Electronics'
      },
      options: {
        allowLocalhost: true,
        repository
      }
    });

    expect(['warning', 'failed']).toContain(result.status);
    expect(result.evaluation.required_pages_status.refund_cancellation_policy).toBe(false);
    expect(result.evaluation.required_pages_status.grievance_officer_present).toBe(false);
  });

  it('should immediately fail prohibited gambling merchants', async () => {
    const merchantId = 'mch_luckywin_003';

    const result = await executeStage3WebsiteScan({
      merchantId,
      websiteUrl: `${BASE_URL}/store-3-prohibited`,
      context: {
        businessName: 'LuckyWin Casino',
        legalRegisteredName: 'LuckyWin Entertainment Pvt Ltd',
        category: 'Online Betting'
      },
      options: {
        allowLocalhost: true,
        repository
      }
    });

    expect(result.status).toBe('failed');
    expect(result.evaluation.prohibited_items_found).toContain('Gambling & Betting');
    expect(result.complianceScore).toBeLessThanOrEqual(20);
  });

  it('should mark offline / 500 error sites as needs_manual_review', async () => {
    const merchantId = 'mch_broken_004';

    const result = await executeStage3WebsiteScan({
      merchantId,
      websiteUrl: `${BASE_URL}/store-5-error`,
      context: {
        businessName: 'Broken Server',
        legalRegisteredName: 'Broken Server Pvt Ltd',
        category: 'Tech'
      },
      options: {
        allowLocalhost: true,
        repository
      }
    });

    expect(result.status).toBe('needs_manual_review');
    expect(result.complianceScore).toBe(0);
    expect(result.verificationCheck.details.missing_pages.length).toBe(6);
  });
});
