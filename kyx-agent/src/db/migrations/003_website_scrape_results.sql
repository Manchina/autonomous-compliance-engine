-- 003_website_scrape_results.sql
-- Table Schema for Website Compliance Scrapes & Stage 3 Verification Checks

CREATE EXTENSION IF NOT EXISTS "uuid-ossp";

CREATE TABLE IF NOT EXISTS website_scrape_results (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    merchant_id UUID NOT NULL,
    url VARCHAR(512) NOT NULL,
    pages_found JSONB NOT NULL, -- Array of { path: string, page_type: string, title: string, char_count: number }
    required_pages_present BOOLEAN NOT NULL DEFAULT false,
    missing_pages JSONB NOT NULL DEFAULT '[]'::jsonb,
    content_analysis JSONB NOT NULL, -- Full structured LLM output (scores, risk factors, name confidence)
    compliance_score INTEGER NOT NULL CHECK (compliance_score >= 0 AND compliance_score <= 100),
    prohibited_items_found JSONB NOT NULL DEFAULT '[]'::jsonb,
    identified_risk_factors JSONB NOT NULL DEFAULT '[]'::jsonb,
    contacts_detected JSONB NOT NULL DEFAULT '{}'::jsonb,
    tier_used VARCHAR(32) NOT NULL DEFAULT 'tier1_static',
    screenshot_base64 TEXT,
    scraped_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX IF NOT EXISTS idx_website_scrape_merchant_id ON website_scrape_results(merchant_id);
CREATE INDEX IF NOT EXISTS idx_website_scrape_compliance_score ON website_scrape_results(compliance_score);
