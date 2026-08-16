export type ScrapeTier = 'tier1_static' | 'tier2_headless';

export type PolicyPageType =
  | 'about_us'
  | 'contact_us'
  | 'privacy_policy'
  | 'terms_and_conditions'
  | 'refund_cancellation_policy'
  | 'grievance_officer';

export interface DiscoveredLink {
  url: string;
  pageType: PolicyPageType;
  anchorText: string;
  source: 'nav' | 'footer' | 'body' | 'path_match';
}

export interface ScrapedPage {
  url: string;
  pageType: PolicyPageType | 'home';
  title: string;
  html: string;
  cleanedText: string;
  characterCount: number;
  tierUsed: ScrapeTier;
  fetchDurationMs: number;
  isSpaFallback?: boolean;
  error?: string;
}

export interface ScrapedMerchantWebsite {
  targetUrl: string;
  merchantDomain: string;
  scanStartTime: string;
  scanEndTime: string;
  totalDurationMs: number;
  pagesScraped: Record<string, ScrapedPage>;
  discoveredLinks: DiscoveredLink[];
  missingRequiredPages: PolicyPageType[];
  tierFallbackTriggered: boolean;
  screenshotBase64?: string;
  isReachable: boolean;
  errorMessage?: string;
}

export interface HttpClientConfig {
  timeoutMs?: number;
  maxRetries?: number;
  concurrencyLimit?: number;
  userAgent?: string;
}

export interface SanitizedUrlResult {
  isValid: boolean;
  sanitizedUrl?: string;
  domain?: string;
  protocol?: string;
  failureReason?: string;
}

export interface ScrapeOptions {
  allowLocalhost?: boolean;
  timeoutMs?: number;
  captureScreenshot?: boolean;
  forceTier2?: boolean;
}
