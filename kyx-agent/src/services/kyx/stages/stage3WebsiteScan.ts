import { Tier1StaticScraper } from '../../scraper/tier1StaticScraper.js';
import { Tier2HeadlessScraper } from '../../scraper/tier2HeadlessScraper.js';
import { formatScrapedWebsiteForLlm } from '../../scraper/textCleaner.js';
import { ComplianceAnalyzer } from '../../compliance/complianceAnalyzer.js';
import {
  MerchantComplianceContext,
  WebsiteComplianceEvaluation
} from '../../compliance/types.js';
import {
  ScrapedMerchantWebsite,
  ScrapeOptions,
  ScrapeTier
} from '../../scraper/types.js';
import {
  PageFoundSummary,
  VerificationCheckOutput,
  WebsiteScrapeRecord,
  WebsiteScrapeRepository
} from '../../../db/models/websiteScrapeResult.js';

export interface Stage3ScanInput {
  merchantId: string;
  websiteUrl: string;
  context: MerchantComplianceContext;
  options?: ScrapeOptions & {
    captureScreenshot?: boolean;
    repository?: WebsiteScrapeRepository;
  };
}

export interface Stage3ScanResult {
  merchantId: string;
  websiteUrl: string;
  status: 'passed' | 'failed' | 'warning' | 'needs_manual_review';
  complianceScore: number;
  isCompliant: boolean;
  tierUsed: ScrapeTier;
  scrapedWebsite: ScrapedMerchantWebsite;
  evaluation: WebsiteComplianceEvaluation;
  verificationCheck: VerificationCheckOutput;
  persistedRecord?: WebsiteScrapeRecord;
  durationMs: number;
}

/**
 * Executes Stage 3 of the KYX Autonomous Onboarding Pipeline:
 * Automated Merchant Website Scraping & Compliance Evaluation
 */
export async function executeStage3WebsiteScan(
  input: Stage3ScanInput
): Promise<Stage3ScanResult> {
  const startTime = Date.now();
  const repository = input.options?.repository || new WebsiteScrapeRepository();
  const allowLocalhost = input.options?.allowLocalhost ?? false;
  const captureScreenshot = input.options?.captureScreenshot ?? false;

  // 1. Tier 1 Fast Static Scrape
  const tier1Scraper = new Tier1StaticScraper({
    allowLocalhost,
    timeoutMs: input.options?.timeoutMs || 8000
  });

  let scrapedResult: ScrapedMerchantWebsite = await tier1Scraper.scrape(input.websiteUrl);
  let activeTier: ScrapeTier = 'tier1_static';

  // 2. Fallback to Tier 2 Headless Browser if SPA detected or screenshot required
  if (scrapedResult.isReachable && (scrapedResult.tierFallbackTriggered || captureScreenshot)) {
    const tier2Scraper = new Tier2HeadlessScraper({
      allowLocalhost,
      timeoutMs: (input.options?.timeoutMs || 10000) + 4000
    });

    const headlessResult = await tier2Scraper.scrape(input.websiteUrl, {
      captureScreenshot
    });

    // If headless succeeded, use its richer rendered DOM
    if (headlessResult.isReachable) {
      scrapedResult = headlessResult;
      activeTier = 'tier2_headless';
    }
  }

  // 3. Handle Website Reachability Failures
  if (!scrapedResult.isReachable) {
    const fallbackEvaluation: WebsiteComplianceEvaluation = {
      compliance_score: 0,
      is_compliant: false,
      required_pages_status: {
        about_us: false,
        contact_us: false,
        privacy_policy: false,
        terms_and_conditions: false,
        refund_cancellation_policy: false,
        grievance_officer_present: false
      },
      prohibited_items_found: [],
      identified_risk_factors: [
        `Merchant website was unreachable: ${scrapedResult.errorMessage || 'Connection timeout or server error'}`
      ],
      legal_name_match_confidence: 0,
      summary_findings: `Stage 3 Website Scan failed: Target storefront (${input.websiteUrl}) is offline or unreachable.`
    };

    const verificationCheck: VerificationCheckOutput = {
      check_type: 'website_compliance',
      status: 'needs_manual_review',
      checked_at: new Date().toISOString(),
      details: {
        url: input.websiteUrl,
        pages_verified: [],
        missing_pages: ['about_us', 'contact_us', 'privacy_policy', 'terms_and_conditions', 'refund_cancellation_policy', 'grievance_officer'],
        required_pages_status: fallbackEvaluation.required_pages_status,
        grievance_officer_found: false,
        prohibited_items: [],
        risk_factors: fallbackEvaluation.identified_risk_factors,
        compliance_score: 0,
        legal_name_match_confidence: 0,
        scan_duration_ms: Date.now() - startTime,
        tier_used: activeTier
      }
    };

    return {
      merchantId: input.merchantId,
      websiteUrl: input.websiteUrl,
      status: 'needs_manual_review',
      complianceScore: 0,
      isCompliant: false,
      tierUsed: activeTier,
      scrapedWebsite: scrapedResult,
      evaluation: fallbackEvaluation,
      verificationCheck,
      durationMs: Date.now() - startTime
    };
  }

  // 4. Tokenize & Clean Text Payload
  const formattedPayload = formatScrapedWebsiteForLlm(scrapedResult);

  // 5. Compliance Underwriting Evaluation (GPT-4o or Heuristic Engine)
  const analyzer = new ComplianceAnalyzer();
  const evaluation = await analyzer.evaluateWebsite(formattedPayload, input.context);

  // 6. Map Pages Found for Database
  const pagesFoundSummary: PageFoundSummary[] = Object.values(scrapedResult.pagesScraped).map((p) => ({
    url: p.url,
    page_type: p.pageType,
    title: p.title,
    char_count: p.characterCount
  }));

  // 7. Determine Final Verification Check Status
  let overallStatus: 'passed' | 'failed' | 'warning' | 'needs_manual_review' = 'passed';

  if (evaluation.prohibited_items_found.length > 0) {
    overallStatus = 'failed';
  } else if (evaluation.compliance_score < 60) {
    overallStatus = 'failed';
  } else if (evaluation.compliance_score < 75 || scrapedResult.missingRequiredPages.length > 0) {
    overallStatus = 'warning';
  }

  const verificationCheck: VerificationCheckOutput = {
    check_type: 'website_compliance',
    status: overallStatus,
    checked_at: new Date().toISOString(),
    details: {
      url: input.websiteUrl,
      pages_verified: Object.keys(scrapedResult.pagesScraped),
      missing_pages: scrapedResult.missingRequiredPages,
      required_pages_status: evaluation.required_pages_status,
      grievance_officer_found: evaluation.required_pages_status.grievance_officer_present,
      prohibited_items: evaluation.prohibited_items_found,
      risk_factors: evaluation.identified_risk_factors,
      compliance_score: evaluation.compliance_score,
      legal_name_match_confidence: evaluation.legal_name_match_confidence,
      scan_duration_ms: Date.now() - startTime,
      tier_used: activeTier
    }
  };

  // 8. Persist to Repository
  const recordToSave: WebsiteScrapeRecord = {
    merchant_id: input.merchantId,
    url: input.websiteUrl,
    pages_found: pagesFoundSummary,
    required_pages_present: scrapedResult.missingRequiredPages.length === 0,
    missing_pages: scrapedResult.missingRequiredPages,
    content_analysis: evaluation,
    compliance_score: evaluation.compliance_score,
    prohibited_items_found: evaluation.prohibited_items_found,
    identified_risk_factors: evaluation.identified_risk_factors,
    contacts_detected: formattedPayload.aggregatedContacts,
    tier_used: activeTier,
    screenshot_base64: scrapedResult.screenshotBase64
  };

  const persistedRecord = await repository.save(recordToSave);

  return {
    merchantId: input.merchantId,
    websiteUrl: input.websiteUrl,
    status: overallStatus,
    complianceScore: evaluation.compliance_score,
    isCompliant: evaluation.is_compliant,
    tierUsed: activeTier,
    scrapedWebsite: scrapedResult,
    evaluation,
    verificationCheck,
    persistedRecord,
    durationMs: Date.now() - startTime
  };
}
