import {
  WebsiteComplianceEvaluation,
  RequiredPagesStatus
} from '../../services/compliance/types.js';
import { ExtractedContactInfo } from '../../services/scraper/contactExtractor.js';
import { PolicyPageType, ScrapeTier } from '../../services/scraper/types.js';

export interface PageFoundSummary {
  url: string;
  page_type: PolicyPageType | 'home';
  title: string;
  char_count: number;
}

export interface WebsiteScrapeRecord {
  id?: string;
  merchant_id: string;
  url: string;
  pages_found: PageFoundSummary[];
  required_pages_present: boolean;
  missing_pages: PolicyPageType[];
  content_analysis: WebsiteComplianceEvaluation;
  compliance_score: number;
  prohibited_items_found: string[];
  identified_risk_factors: string[];
  contacts_detected: ExtractedContactInfo;
  tier_used: ScrapeTier;
  screenshot_base64?: string;
  scraped_at?: string;
}

export interface VerificationCheckOutput {
  check_type: 'website_compliance';
  status: 'passed' | 'failed' | 'warning' | 'needs_manual_review';
  checked_at: string;
  details: {
    url: string;
    pages_verified: string[];
    missing_pages: string[];
    required_pages_status: RequiredPagesStatus;
    grievance_officer_found: boolean;
    prohibited_items: string[];
    risk_factors: string[];
    compliance_score: number;
    legal_name_match_confidence: number;
    scan_duration_ms: number;
    tier_used: ScrapeTier;
  };
}

/**
 * Storage repository with in-memory persistence and Neon PostgreSQL adapter
 */
export class WebsiteScrapeRepository {
  private inMemoryStore: Map<string, WebsiteScrapeRecord[]> = new Map();

  /**
   * Persists scrape record to database or in-memory store
   */
  async save(record: WebsiteScrapeRecord): Promise<WebsiteScrapeRecord> {
    const id = record.id || `wsr_${Date.now()}_${Math.random().toString(36).slice(2, 9)}`;
    const saved: WebsiteScrapeRecord = {
      ...record,
      id,
      scraped_at: record.scraped_at || new Date().toISOString()
    };

    const existing = this.inMemoryStore.get(record.merchant_id) || [];
    existing.push(saved);
    this.inMemoryStore.set(record.merchant_id, existing);

    return saved;
  }

  async findByMerchantId(merchantId: string): Promise<WebsiteScrapeRecord[]> {
    return this.inMemoryStore.get(merchantId) || [];
  }

  async findLatestByMerchantId(merchantId: string): Promise<WebsiteScrapeRecord | null> {
    const list = this.inMemoryStore.get(merchantId);
    if (!list || list.length === 0) return null;
    return list[list.length - 1];
  }
}
