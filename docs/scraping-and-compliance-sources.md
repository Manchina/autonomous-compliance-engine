# Compliance Data Sources & Merchant Scraping Specification

**Document Version:** 1.0.0  
**Target Platform:** Autonomous Compliance Engine (Razorpay Focus)  
**Author:** Compliance & Engineering Architecture Team  
**Scope:** Government Registries, Merchant Website Scraping, AML/Sanctions Watchlists, and Regulatory Intelligence Feeds  

---

## 1. Executive Summary

In modern Payment Aggregator (PA) operations operating under the **Reserve Bank of India (RBI) Master Directions on Digital Payment Aggregators (September 2025/2026)** and **PMLA (Prevention of Money Laundering Act)**, merchant onboarding cannot rely on manual, multi-day document inspection queues. 

This document defines the end-to-end **Data Source Matrix** and **Autonomous Scraping Pipeline** used by the **KYX Onboarding Agent** and **Continuous Audit Agent**. It covers:
1. **Official Indian Government & Financial Registries** for identity, tax, legal structure, and bank account validation.
2. **Merchant Website Scraping & Compliance Engine** to autonomously evaluate digital storefronts for mandatory consumer protection policies and prohibited product categories.
3. **Anti-Money Laundering (AML) & Sanctions Watchlists** for fraud prevention and statutory compliance.
4. **Regulatory Intelligence Feeds** for ongoing policy and incident compliance (CERT-In 6-hour reporting).

---

## 2. Compliance Data Sources Matrix

```
┌──────────────────────────────────────────────────────────────────────────────────────────────────┐
│                                 COMPLIANCE DATA SOURCES ECOSYSTEM                                │
│                                                                                                  │
│   ┌────────────────────────┐  ┌────────────────────────┐  ┌──────────────────────────────────┐   │
│   │  Government Registries │  │  Merchant Storefronts  │  │  AML & Sanctions Watchlists      │   │
│   │  • NSDL / ITD (PAN)    │  │  • Terms of Service    │  │  • MHA UAPA Banned List          │   │
│   │  • GSTN (Tax Status)   │  │  • Privacy Policy      │  │  • RBI Wilful Defaulters         │   │
│   │  • MCA-21 (Corporate)  │  │  • Refund / Cancel     │  │  • UNSC Consolidated List        │   │
│   │  • FSSAI (Food License)│  │  • Grievance Officer   │  │  • FIU-IND High Risk Entities    │   │
│   │  • NPCI (Penny Drop)   │  │  • Prohibited Content  │  │  • PEP (Politically Exposed)     │   │
│   └───────────┬────────────┘  └───────────┬────────────┘  └────────────────┬─────────────────┘   │
│               │                           │                                │                     │
│               ▼                           ▼                                ▼                     │
│   ┌──────────────────────────────────────────────────────────────────────────────────────────┐   │
│   │                          KYX AUTONOMOUS AGENT DATA INGESTION ENGINE                      │   │
│   │    [Normalizer] ──► [Registry Cross-Matcher] ──► [Policy Scraper] ──► [GPT-4o Scorer]    │   │
│   └───────────────────────────────────────────┬──────────────────────────────────────────────┘   │
│                                               ▼                                                  │
│                               ┌───────────────────────────────┐                                  │
│                               │   Unified Compliance Store    │                                  │
│                               │ (PostgreSQL / Neon Serverless)│                                  │
│                               └───────────────────────────────┘                                  │
└──────────────────────────────────────────────────────────────────────────────────────────────────┘
```

### 2.1 Government & Statutory Registries

| Source / Registry | Regulatory Authority | Key Verification Attributes | Failure / Risk Flags |
| :--- | :--- | :--- | :--- |
| **NSDL / Income Tax Dept (PAN)** | Ministry of Finance (CBDT) | • 10-digit alphanumeric structure (`[A-Z]{5}[0-9]{4}[A-Z]{1}`)<br>• Entity classification (4th char: `C`=Company, `P`=Individual, `F`=Firm)<br>• PAN active status<br>• Aadhaar-PAN linking status | • Inactive / Deactivated PAN<br>• Name mismatch with bank account<br>• Identity mismatch (Proprietor vs Company) |
| **GSTN (Goods & Services Tax)** | GST Council / CBIC | • 15-digit GSTIN (`[0-9]{2}[PAN][1-9A-Z]{1}Z[0-9A-Z]{1}`)<br>• Legal Name & Trade Name<br>• GST registration status (`Active`, `Cancelled`, `Suspended`)<br>• Return filing track record (GSTR-1, GSTR-3B) | • Cancelled / Suspended GSTIN<br>• PAN mismatch between GSTIN and submitted PAN<br>• Principal place of business address divergence |
| **MCA-21 (Corporate Affairs)** | Ministry of Corporate Affairs | • Corporate Identification Number (CIN / LLPIN)<br>• Company status (`Active`, `Strike Off`, `Dormant`)<br>• Authorized & Paid-up Capital<br>• Director / Designated Partner DINs & Beneficial Ownership | • Struck-off company status<br>• Disqualified directors under Section 164(2)<br>• Shell company indicators |
| **FSSAI Food Safety Licensing** | Food Safety and Standards Authority of India | • 14-digit FSSAI license number<br>• License validity date<br>• Permitted food business categories | • Expired food safety license<br>• Operating food sales without mandatory FSSAI |
| **DGFT (Directorate General of Foreign Trade)** | Ministry of Commerce & Industry | • 10-digit Importer-Exporter Code (IEC)<br>• Valid for cross-border transactions & export payouts | • Suspended IEC during foreign remittance processing |
| **NPCI Bank Penny Drop** | NPCI / Commercial Banks | • ₹1 automated IMPS/UPI penny drop<br>• Account validity & IFSC verification<br>• Registered Beneficiary Account Name | • Penny drop credit failure (Invalid Account/IFSC)<br>• Fuzzy match score < 80% between bank name & legal entity |

---

### 2.2 Anti-Money Laundering (AML) & Sanctions Watchlists

Under PMLA guidelines, all Payment Aggregators must screen merchants, beneficial owners, and key executives against active statutory watchlists prior to activating live settlement routes:

1. **MHA UAPA Unlawful & Terrorist Organizations List**:
   - **Authority**: Ministry of Home Affairs, Government of India.
   - **Verification**: Exact and fuzzy phonetic matching (Double Metaphone / Soundex + LLM) against designated individuals and banned entities under the Unlawful Activities (Prevention) Act.
2. **RBI Wilful Defaulters & Non-Cooperative Borrowers Database**:
   - **Authority**: Reserve Bank of India / Credit Information Companies (CIBIL, Experian, CRIF).
   - **Verification**: Identification of declared wilful defaulters or companies with non-performing asset (NPA) flags above statutory thresholds (₹25 Lakhs+).
3. **UNSC Consolidated Sanctions List**:
   - **Authority**: United Nations Security Council.
   - **Verification**: Global sanctions screening for international transactions and beneficial ownership.
4. **PEP (Politically Exposed Persons) Screening**:
   - **Verification**: Identifies individuals entrusted with prominent public functions and their immediate family members/close associates for enhanced due diligence (EDD).

---

### 2.3 Regulatory Intelligence Feeds

| Regulatory Feed | Frequency | Ingestion Mechanism | Purpose in Autonomous Engine |
| :--- | :--- | :--- | :--- |
| **RBI Master Directions (Payment Aggregators)** | Dynamic (Ad-hoc releases) | RSS Feed & PDF Ingestion | Updates baseline onboarding rule parameters and escrow settlement SLAs. |
| **CERT-In Cybersecurity Directives** | Real-time | Circular Ingestion & Alerting | Drives the automated 6-hour incident report formatting engine. |
| **DPDP Act (Data Protection Board)** | Periodic | Compliance Rule Updates | Ensures merchant website privacy policies adhere to Indian data localization & consent standards. |

---

## 3. Merchant Website Compliance Scraping Specification

When a merchant applies for onboarding, the **KYX Website Compliance Scanner** performs an automated multi-page scan of their digital storefront to verify legal compliance, consumer disclosures, and business legitimacy.

### 3.1 Mandatory Policy Pages Matrix

Under RBI PA guidelines and Consumer Protection (E-Commerce) Rules, 2020, every merchant website accepting online payments must host clear, accessible policy pages:

```
Merchant Website URL (e.g., https://merchant-domain.in)
│
├── [1] /about              ──► Legal entity identity, trade name, operational model
├── [2] /contact            ──► Physical registered address, support email, phone number
├── [3] /privacy-policy     ──► Data collection disclosures, DPDP compliance, no raw CVV storage
├── [4] /terms              ──► Governing law (Indian jurisdiction), dispute resolution
├── [5] /refund-policy      ──► Cancellation window, refund TAT (e.g., 5-7 working days)
└── [6] Grievance Redressal ──► Designated Grievance Officer name, email, physical contact
```

#### Detailed Page Validation Criteria:

| Page / Check | Target Selectors & Routes | Mandatory Content Criteria |
| :--- | :--- | :--- |
| **About Us & Legal Identity** | `/about`, `/about-us`, `/#about`, footer links | • Legal company name matches GST/PAN registered name<br>• Description of products/services matches selected category |
| **Contact & Registered Address** | `/contact`, `/contact-us`, `/support`, footer | • Active customer support email (custom domain preferred)<br>• Working phone number with +91 country code<br>• Physical registered business address in India |
| **Privacy Policy** | `/privacy`, `/privacy-policy`, `/privacy-statement` | • Commitment to user data privacy<br>• Compliance with Indian data localization guidelines<br>• Explicit statement that card credentials/CVVs are not stored in plain text |
| **Terms of Service (T&C)** | `/terms`, `/terms-and-conditions`, `/tos` | • Contractual relationship between customer and legal entity<br>• Indian legal jurisdiction for disputes (e.g., Courts of Bengaluru / Mumbai)<br>• Clear product delivery timelines |
| **Refund & Cancellation Policy** | `/refund-policy`, `/returns`, `/cancellation` | • Explicit refund eligibility conditions<br>• Defined refund processing timeframe (standard: 5–7 bank working days)<br>• Cancellation procedure prior to fulfillment |
| **Grievance Redressal Mechanism** | Dedicated section on Contact/Terms/Privacy | • Name and contact details of designated Grievance Officer under E-Commerce Rules, 2020<br>• Ticket acknowledgment SLA (< 48 hours) and resolution SLA (< 30 days) |
| **Pricing & Checkout Transparency** | Catalog & Cart pages | • Currency explicitly displayed in INR (₹)<br>• All taxes (GST) and shipping charges clearly broken down before final payment |

---

### 3.2 Prohibited Goods & Merchant Category Risk Detection

The autonomous scraper scans all discovered pages, headings, product catalogs, and meta descriptions for indicators of high-risk or prohibited commerce categories:

```
Prohibited Category Screening
├── Category 1: Gambling, Betting, Lottery & Unregulated Gaming Portals
├── Category 2: Unregulated Virtual Digital Assets (VDA) & High-Risk Crypto Schemes
├── Category 3: Prescription Drugs without Pharmacy License & Illicit Substances
├── Category 4: Adult Services, Pornography & Explicit Media
├── Category 5: Multi-Level Marketing (MLM), Ponzi & Get-Rich-Quick Schemes
├── Category 6: Counterfeit Goods, Pirated Software & Copyright Infringing Materials
└── Category 7: Weapons, Explosives & Hazardous Materials
```

---

## 4. Scraping Architecture & Technical Implementation

To achieve high throughput, resilience against anti-bot challenges, and minimal compute costs, the engine implements a **Tiered Scraping Pipeline**:

```
                              [ Target Merchant URL ]
                                         │
                                         ▼
                 ┌──────────────────────────────────────────────┐
                 │          URL Validation & Sanitizer          │
                 │   • Enforce HTTPS    • Timeout Cap (10s)     │
                 └───────────────────────┬──────────────────────┘
                                         │
                                         ▼
                 ┌──────────────────────────────────────────────┐
                 │           TIER 1: Fast Static Scraper        │
                 │        (Axios + Cheerio DOM Parser)          │
                 └───────────────────────┬──────────────────────┘
                                         │
                         ┌───────────────┴───────────────┐
                         │                               │
                [Pages Found & Extracted]       [JS SPA / Blank DOM / Blocked]
                         │                               │
                         │                               ▼
                         │               ┌──────────────────────────────┐
                         │               │   TIER 2: Headless Browser   │
                         │               │  (Puppeteer Core Lightweight)│
                         │               └───────────────┬──────────────┘
                         │                               │
                         └───────────────┬───────────────┘
                                         │
                                         ▼
                 ┌──────────────────────────────────────────────┐
                 │           DOM Text Extractor & Cleaner       │
                 │   • Strip scripts/styles • Extract Nav Links │
                 │   • Target Policy Blocks • Meta Extraction   │
                 └───────────────────────┬──────────────────────┘
                                         │
                                         ▼
                 ┌──────────────────────────────────────────────┐
                 │      GPT-4o Structured Compliance Analyzer   │
                 │   • Evaluate Policies    • Detect Prohibited │
                 │   • Compute 0-100 Score  • JSON Contract     │
                 └──────────────────────────────────────────────┘
```

### 4.1 Tier 1: Fast Static Scraper (Axios + Cheerio)
- **Primary Method**: Fast HTTP GET requests with custom user agents and 8-second request timeouts.
- **Performance**: Sub-300ms execution per page; near-zero RAM footprint.
- **Link Discovery**: Extracts `<a>` hrefs matching regex patterns: `/(about|contact|privacy|terms|refund|return|cancellation|grievance)/i`.

### 4.2 Tier 2: Headless Browser Fallback (Puppeteer)
- **Trigger**: Used only when Tier 1 detects client-side rendered Single Page Applications (React/Vue/Next.js client-side roots with empty `body` text), Cloudflare challenges, or when taking visual screenshot audit proof.
- **Optimization**: Blocks images, fonts, and stylesheets (`page.setRequestInterception`) to reduce network payload and execution time by 80%.

### 4.3 Anti-Bot & Rate-Limiting Strategy
- **Request Throttling**: Maximum 3 concurrent requests per merchant domain.
- **Realistic Headers**:
  ```javascript
  const DEFAULT_HEADERS = {
    'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/122.0.0.0 Safari/537.36',
    'Accept': 'text/html,application/xhtml+xml,application/xml;q=0.9,image/avif,image/webp,*/*;q=0.8',
    'Accept-Language': 'en-US,en;q=0.9,hi;q=0.8',
    'Cache-Control': 'no-cache'
  };
  ```
- **Error Boundaries**: Graceful fallback to `needs_manual_review` if a merchant website is behind an impenetrable CAPTCHA or offline.

---

## 5. AI / LLM Compliance Evaluation Engine

Extracted text from merchant storefronts is normalized and evaluated against compliance rules using **OpenAI GPT-4o / GPT-4o-mini** with structured JSON output schemas.

### 5.1 Website Compliance Analysis Prompt Template

```text
System Prompt:
You are an autonomous fintech compliance underwriter inspecting an Indian merchant website for Razorpay onboarding under RBI Payment Aggregator Guidelines (2025/2026) and the Consumer Protection (E-Commerce) Rules, 2020.

Input Data:
- Merchant Business Name: {business_name}
- Registered Legal Name: {legal_name}
- Business Category: {category}
- Scraped Pages Content: {scraped_content_summary}

Evaluation Tasks:
1. Check for mandatory consumer policies: Privacy Policy, Terms & Conditions, Cancellation & Refund Policy, Contact Information, and Grievance Officer details.
2. Check if the Privacy Policy includes basic DPDP Act data protection disclosures and prohibits unencrypted card storage.
3. Check for prohibited products or high-risk business models (e.g., gambling, betting, unauthorized crypto schemes, adult content, illicit drugs).
4. Verify if the business identity on the website matches the registered legal name.

Output JSON Schema:
{
  "compliance_score": number (0-100),
  "is_compliant": boolean,
  "required_pages_status": {
    "about_us": boolean,
    "contact_us": boolean,
    "privacy_policy": boolean,
    "terms_and_conditions": boolean,
    "refund_cancellation_policy": boolean,
    "grievance_officer_present": boolean
  },
  "prohibited_items_found": string[],
  "identified_risk_factors": string[],
  "legal_name_match_confidence": number (0.0 - 1.0),
  "summary_findings": string
}
```

---

### 5.2 Legal Entity Name Fuzzy Matcher Prompt

A major bottleneck in traditional onboarding is minor spelling discrepancies between government databases (e.g., `"BharatKart Retail Solutions Private Limited"` on MCA vs `"BharatKart Retail Solutions Pvt Ltd"` on GSTN vs `"BHARATKART RETAIL SOL PVT LTD"` on Bank Penny Drop).

```text
System Prompt:
You are a legal entity name verification specialist for Indian banking KYC. Determine if the following three entity names refer to the exact same business entity despite abbreviations, DBA names, or legal suffixes.

Input:
- PAN Registered Name: "{pan_name}"
- GSTIN Registered Name: "{gst_name}"
- Bank Account Beneficiary Name: "{bank_name}"

Output JSON Schema:
{
  "is_exact_or_fuzzy_match": boolean,
  "match_confidence": number (0.0 - 1.0),
  "entity_type": "company" | "proprietorship" | "partnership" | "individual",
  "discrepancy_explanation": string,
  "requires_human_override": boolean
}
```

---

## 6. Data Schema & Persistence

All scraped results, registry checks, and compliance scores are persisted in PostgreSQL with JSONB columns for auditability.

### 6.1 `website_scrape_results` Table Schema
```sql
CREATE TABLE IF NOT EXISTS website_scrape_results (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    merchant_id UUID REFERENCES merchants(id) ON DELETE CASCADE,
    url VARCHAR(512) NOT NULL,
    pages_found JSONB NOT NULL, -- Array of { path: string, title: string, found: boolean }
    required_pages_present BOOLEAN NOT NULL,
    content_analysis JSONB NOT NULL, -- Full structured LLM output
    compliance_score INTEGER CHECK (compliance_score >= 0 AND compliance_score <= 100),
    prohibited_items_found JSONB DEFAULT '[]'::jsonb,
    scraped_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
);
```

### 6.2 `verification_checks` Standardized Output Format
```json
{
  "check_type": "website_compliance",
  "status": "passed",
  "checked_at": "2026-08-15T21:20:00.000Z",
  "details": {
    "url": "https://bharatkart.in",
    "pages_verified": ["/about", "/contact", "/privacy-policy", "/terms", "/refund-policy"],
    "missing_pages": [],
    "grievance_officer_found": true,
    "prohibited_items": [],
    "compliance_score": 96,
    "scan_duration_ms": 840
  }
}
```

---

## 7. Edge Cases, Reliability & Cost Optimization

| Scenario | Autonomous Engine Strategy |
| :--- | :--- |
| **Merchant Website Offline / DNS Failure** | Agent marks check as `warning`, triggers automated SMS to merchant requesting URL correction, and schedules retry in 30 minutes. |
| **Single Page Application (Client-Side Rendering)** | Tier 1 detects empty DOM root; triggers lightweight Tier 2 Puppeteer with resource blocking to render DOM without downloading heavy media assets. |
| **Cloudflare / Bot-Blocker Interception** | Agent extracts basic header metadata, flags for `manual_review` with pre-filled explanation rather than crashing the pipeline. |
| **Cost Optimization (Token Conservation)** | Scraper strips all HTML tags, header boilerplate, and SVG icons before passing text to GPT-4o. Restricts text chunk size to maximum 3,000 characters per page. |
| **Near-Zero Idle Cost Infrastructure** | All background workers scale down compute when no merchants are in the active onboarding queue. Database runs on Neon Serverless Postgres with automatic compute suspension when idle. |

---

*End of Compliance Data Sources & Merchant Scraping Specification.*
