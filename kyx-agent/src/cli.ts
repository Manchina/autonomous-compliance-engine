import 'dotenv/config';
import http from 'node:http';
import { executeStage3WebsiteScan } from './services/kyx/stages/stage3WebsiteScan.js';
import { BrowserPool } from './services/scraper/browserPool.js';
import { createMockMerchantApp } from '../../mock-merchant-server/src/index.js';

async function main() {
  const args = process.argv.slice(2);
  let rawInput = args[0] || '1';
  let mockServer: http.Server | null = null;
  const MOCK_PORT = 3998;

  console.log('\n=============================================================');
  console.log('       🚀 ComplianceAI — Web Scraper & Policy Engine        ');
  console.log('=============================================================\n');

  // Shortcut mapping for mock stores
  const storeShortcuts: Record<string, { path: string; name: string; category: string }> = {
    '1': { path: '/store-1-compliant', name: 'BharatKart Retail (Compliant)', category: 'E-Commerce Handcrafted Goods' },
    'store-1': { path: '/store-1-compliant', name: 'BharatKart Retail (Compliant)', category: 'E-Commerce Handcrafted Goods' },
    '2': { path: '/store-2-missing-policies', name: 'Quick Dropship (Missing Policies)', category: 'Electronics Dropshipping' },
    'store-2': { path: '/store-2-missing-policies', name: 'Quick Dropship (Missing Policies)', category: 'Electronics Dropshipping' },
    '3': { path: '/store-3-prohibited', name: 'LuckyWin Casino (Prohibited Gambling)', category: 'Online Gaming & Casinos' },
    'store-3': { path: '/store-3-prohibited', name: 'LuckyWin Casino (Prohibited Gambling)', category: 'Online Gaming & Casinos' },
    '4': { path: '/store-4-spa', name: 'ArtisanRoots (React SPA Store)', category: 'Artisan Handicrafts' },
    'store-4': { path: '/store-4-spa', name: 'ArtisanRoots (React SPA Store)', category: 'Artisan Handicrafts' },
    '5': { path: '/store-5-error', name: 'Faulty Store (500 Error Server)', category: 'Retail' },
    'store-5': { path: '/store-5-error', name: 'Faulty Store (500 Error Server)', category: 'Retail' }
  };

  let targetUrl: string;
  let merchantName = 'Target Merchant';
  let merchantCategory = 'E-Commerce / General Retail';

  if (storeShortcuts[rawInput]) {
    const shortcut = storeShortcuts[rawInput];
    console.log(`ℹ️  Selected Mock Scenario: ${shortcut.name}`);
    console.log('   Starting local mock server on port ' + MOCK_PORT + '...');
    const app = createMockMerchantApp();
    mockServer = http.createServer(app);
    await new Promise<void>((resolve) => mockServer!.listen(MOCK_PORT, '127.0.0.1', () => resolve()));
    targetUrl = `http://localhost:${MOCK_PORT}${shortcut.path}`;
    merchantName = shortcut.name;
    merchantCategory = shortcut.category;
  } else if (rawInput.includes('localhost') || rawInput.includes('127.0.0.1')) {
    // If it's a localhost URL, ensure mock server is available
    const app = createMockMerchantApp();
    mockServer = http.createServer(app);
    await new Promise<void>((resolve) => mockServer!.listen(MOCK_PORT, '127.0.0.1', () => resolve()));
    targetUrl = rawInput.replace(/:\d+/, `:${MOCK_PORT}`);
  } else {
    targetUrl = rawInput;
    if (!targetUrl.startsWith('http://') && !targetUrl.startsWith('https://')) {
      targetUrl = `https://${targetUrl}`;
    }
  }

  const isLocalhost = targetUrl.includes('localhost') || targetUrl.includes('127.0.0.1');

  console.log(`🎯 Target URL: ${targetUrl}`);
  console.log(`🏢 Merchant:   ${merchantName} (${merchantCategory})\n`);
  console.log('⏳ Running Autonomous Scraper Pipeline (Tier 1 Fast Static + Tier 2 Headless Fallback)...');

  try {
    const result = await executeStage3WebsiteScan({
      merchantId: 'merch_cli_test_001',
      websiteUrl: targetUrl,
      context: {
        businessName: merchantName,
        legalRegisteredName: `${merchantName} Solutions Pvt Ltd`,
        category: merchantCategory
      },
      options: {
        allowLocalhost: isLocalhost,
        timeoutMs: 12000,
        captureScreenshot: true
      }
    });

    console.log('\n=============================================================');
    console.log('                     📋 SCRAPE RESULTS                      ');
    console.log('=============================================================');
    console.log(`🌐 Target:         ${result.websiteUrl}`);
    console.log(`⏱️  Duration:       ${result.durationMs}ms`);
    console.log(`⚙️  Tier Used:      ${result.tierUsed}`);
    console.log(`📊 Compliance:     ${result.isCompliant ? '✅ COMPLIANT' : '❌ NON-COMPLIANT'}`);
    console.log(`💯 Score:          ${result.complianceScore} / 100`);
    console.log(`📌 Overall Status:  ${result.status.toUpperCase()}`);

    console.log('\n--- 📄 Discovered Pages & Policies ---');
    const pages = Object.entries(result.scrapedWebsite.pagesScraped);
    if (pages.length === 0) {
      console.log('  (No pages successfully crawled)');
    } else {
      for (const [type, page] of pages) {
        console.log(`  ✓ [${type.padEnd(26)}] ${page.url} (${page.characterCount} chars)`);
      }
    }

    if (result.scrapedWebsite.missingRequiredPages.length > 0) {
      console.log('\n--- ⚠️ Missing Mandatory Policy Pages ---');
      for (const missing of result.scrapedWebsite.missingRequiredPages) {
        console.log(`  ✗ ${missing}`);
      }
    } else {
      console.log('\n--- ✅ All Mandatory Policy Pages Present ---');
    }

    if (result.persistedRecord?.contacts_detected) {
      const contacts = result.persistedRecord.contacts_detected;
      console.log('\n--- 📞 Extracted Contact Information ---');
      if (contacts.emails?.length) console.log(`  ✉️  Emails:    ${contacts.emails.join(', ')}`);
      if (contacts.phoneNumbers?.length) console.log(`  📱 Phones:    ${contacts.phoneNumbers.join(', ')}`);
      if (contacts.pinCodes?.length) console.log(`  📮 PIN codes: ${contacts.pinCodes.join(', ')}`);
      if (contacts.rawAddressSnippets?.length) {
        console.log(`  🏢 Address:   ${contacts.rawAddressSnippets[0]}`);
      }
    }

    if (result.evaluation.prohibited_items_found.length > 0) {
      console.log('\n--- 🚨 Prohibited / Restricted Items Detected ---');
      for (const item of result.evaluation.prohibited_items_found) {
        console.log(`  ⚠️  ${item}`);
      }
    }

    if (result.evaluation.identified_risk_factors.length > 0) {
      console.log('\n--- 🔍 Identified Risk Factors ---');
      for (const risk of result.evaluation.identified_risk_factors) {
        console.log(`  • ${risk}`);
      }
    }

    console.log('\n--- 📝 Summary Findings ---');
    console.log(`  ${result.evaluation.summary_findings}`);

    console.log('\n=============================================================\n');
  } catch (error: any) {
    console.error('\n❌ Scraper Execution Error:', error.message || error);
  } finally {
    await BrowserPool.getInstance().closeBrowser();
    if (mockServer) {
      await new Promise<void>((resolve) => mockServer!.close(() => resolve()));
    }
    process.exit(0);
  }
}

main().catch((err) => {
  console.error('Fatal CLI Error:', err);
  process.exit(1);
});
