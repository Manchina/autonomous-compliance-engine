# Autonomous Compliance Engine: System Architecture

**Document Version:** 1.0.0
**Project:** Autonomous Compliance Engine
**Target Audience:** Engineering, Product, Compliance Operations
**Author:** Systems Architecture Team

---

## 1. Product Context

The Autonomous Compliance Engine replaces slow human compliance review queues with self-correcting AI agents, managed via a no-code visual UI dashboard. Built with Razorpay's scale and rigorous compliance requirements in mind, this system automates Merchant Onboarding (KYC/KYB) and Transaction Monitoring, drastically reducing TAT (Turn Around Time) while maintaining strict adherence to RBI and CERT-In regulatory standards.

## 2. System Architecture Diagram

```mermaid
flowchart TD
    %% Actors
    Officer["Compliance Officer / Risk Lead<br/>(Web Control Plane)"]
    MerchantUser["Merchant Applicant<br/>(SMS / Mobile)"]

    ALB["AWS Application Load Balancer / Reverse Proxy"]

    %% Frontend Layer
    subgraph Frontend["Frontend Service (React + Vite TypeScript SPA • Port 5173)"]
        direction TB
        RuleEngineUI["Visual No-Code Rule Engine<br/>(Live Toggles, Sliders, Hot-Reload)"]
        LiveOnboardingUI["KYX Onboarding Live Stream<br/>(5-Stage Pipeline, LLM Stream)"]
        MonitoringFeedUI["Continuous Monitoring Feed<br/>(Velocity, Spikes, Anomaly Alerts)"]
        ReportsPortalUI["Regulatory Reports Portal<br/>(RBI PA & CERT-In One-Click PDF)"]
    end

    %% API Gateway & Control Layer
    subgraph APIGateway["API Gateway & Management Server (Node.js + Express TypeScript • Port 3001)"]
        direction TB
        AuthRBAC["JWT Auth & RBAC Manager<br/>(Admin, Compliance Officer, Viewer)"]
        RESTControllers["REST Controllers<br/>(/merchants, /rules, /alerts, /reports)"]
        ConfigEventBus["Config Event Bus<br/>(Instant Hot-Reload Trigger)"]
        SocketIOGateway["Socket.io Real-time Gateway<br/>(Bi-directional Event Streaming)"]
        PDFRendererService["Puppeteer PDF Compiler<br/>(RBI / CERT-In Formatter)"]
    end

    %% Autonomous Agents
    subgraph KYXWorker["KYX Autonomous Onboarding Worker (Node.js + TypeScript)"]
        direction TB
        DocQualityEngine["Stage 1: Doc Ingestion & OCR<br/>(Blur & Format Quality Scan)"]
        RegistryCrossMatcher["Stage 2: Registry Cross-Matcher<br/>(PAN, GSTN, MCA, Penny Drop)"]
        WebsiteComplianceScraper["Stage 3: Website Policy Scraper<br/>(Cheerio/Puppeteer Policy Check)"]
        RiskUnderwriter["Stage 4: GPT-4o Risk Underwriter<br/>(Dynamic 0-100 Scoring & Rules)"]
        SelfCorrectionLoop["Stage 5: Self-Correction Engine<br/>(Interactive SMS Correction Loop)"]
    end

    subgraph AuditWorker["Continuous Audit & Monitoring Worker (Node.js + TypeScript)"]
        direction TB
        VelocityDetector["Hourly Velocity & Cap Monitor<br/>(Sliding Window Calculations)"]
        SpikePatternDetector["Dormancy & Chargeback Monitor<br/>(Trailing Window Anomaly Rules)"]
        AuditReportCompiler["Regulatory Report Compiler<br/>(Data Aggregator for RBI/CERT-In)"]
    end

    %% Mock Simulation Environment
    subgraph MockEnv["Mock Simulation Environment (Node.js + TypeScript • Port 3002)"]
        direction TB
        MockGovRegistries["Simulated Gov Registries<br/>• NSDL PAN API<br/>• GSTN Taxpayer API<br/>• FSSAI Licensing API<br/>• NPCI Penny-Drop API"]
        SyntheticWebsites["Synthetic Merchant Websites<br/>• E-Commerce / Retail / Food<br/>• Policy Pages (/terms, /privacy)<br/>• Prohibited Keyword Injection"]
    end

    %% Data & Storage Layer
    subgraph DataLayer["Persistence & Storage Layer"]
        DB[("Neon Serverless PostgreSQL<br/>• users & rbac_roles<br/>• merchants & merchant_documents<br/>• compliance_rules (Config State)<br/>• verification_checks & agent_actions<br/>• transactions & transaction_alerts<br/>• audit_reports & agent_logs")]
        PDFStorage[("Generated Reports Storage<br/>(PDF Artifacts & Export Logs)")]
    end

    %% External Services
    subgraph ExternalServices["External Cloud & AI Services"]
        OpenAIGPT4["OpenAI GPT-4o API<br/>• Risk Reasoning & Underwriting<br/>• Website Content Analysis<br/>• Anomaly Diagnostic Explanations<br/>• Name Fuzzy Matching"]
        TwilioService["Twilio SMS Gateway<br/>(Live Outbound & Inbound SMS)"]
    end

    %% User Connections
    Officer -->|"HTTPS / WSS"| ALB
    ALB --> Frontend
    ALB --> APIGateway

    %% Frontend to API
    RuleEngineUI -->|"Rule Updates (PUT /api/rules)"| RESTControllers
    LiveOnboardingUI <-->|"Live Stream & Actions"| SocketIOGateway
    MonitoringFeedUI <-->|"Real-time Alert Feed"| SocketIOGateway
    ReportsPortalUI -->|"Trigger Export (POST /api/reports)"| RESTControllers

    %% Control Plane Event Flow (Hot-Reload)
    RESTControllers --> ConfigEventBus
    ConfigEventBus -->|"Save Current Value"| DB
    ConfigEventBus -->|"Broadcast config:updated"| SocketIOGateway
    SocketIOGateway -.->|"Hot-Reload Rules (No Restart)"| KYXWorker
    SocketIOGateway -.->|"Hot-Reload Rules (No Restart)"| AuditWorker

    %% API Server to Data
    RESTControllers <-->|"Read / Write State"| DB
    PDFRendererService -->|"Store Rendered PDF"| PDFStorage

    %% KYX Agent Data Flows
    KYXWorker <-->|"Fetch Rules & Store Actions"| DB
    DocQualityEngine --> RegistryCrossMatcher
    RegistryCrossMatcher --> WebsiteComplianceScraper
    WebsiteComplianceScraper --> RiskUnderwriter
    RiskUnderwriter --> SelfCorrectionLoop

    RegistryCrossMatcher <-->|"Verify Legal Identifiers"| MockGovRegistries
    WebsiteComplianceScraper <-->|"Scrape DOM & Policies"| SyntheticWebsites
    RiskUnderwriter <-->|"Reasoning Prompts & Scores"| OpenAIGPT4
    SelfCorrectionLoop <-->|"Send Correction SMS"| TwilioService
    TwilioService <-->|"SMS Self-Correction"| MerchantUser

    %% Audit Agent Data Flows
    AuditWorker <-->|"Poll Txns & Evaluate Rules"| DB
    VelocityDetector --> AuditReportCompiler
    SpikePatternDetector --> AuditReportCompiler
    SpikePatternDetector <-->|"Generate Incident Narrative"| OpenAIGPT4
    AuditWorker -->|"Push Anomaly Alerts"| SocketIOGateway
    AuditReportCompiler -->|"HTML Data Payload"| PDFRendererService
```

## 3. Service Descriptions

### 3.1 API Server (Port 3001)
The core backend service providing RESTful endpoints for the dashboard and managing real-time WebSocket connections. 
- **Tech:** TypeScript, Node.js, Express.js, Socket.io
- **Roles:** Serves as the central data gateway. Implements JWT authentication, role-based access control (RBAC), request validation, and CORS.
- **WebSockets:** Pushes real-time updates (merchant status changes, agent actions, new alerts) to connected dashboard clients.

### 3.2 KYX Agent Worker
An autonomous daemon that manages the Merchant Onboarding pipeline.
- **Tech:** TypeScript, Node.js, Puppeteer, Cheerio, OpenAI API.
- **Roles:** Executes a 5-stage pipeline for document collection, registry verification, website scanning, risk scoring, and self-correction. Listens to configuration changes (e.g., risk thresholds) and hot-reloads them without downtime.

### 3.3 Audit Agent Worker
A continuous monitoring daemon for post-onboarding transaction analysis.
- **Tech:** TypeScript, Node.js, OpenAI API, Puppeteer (for PDF generation).
- **Roles:** Polls transactions for anomalies based on configurable rules (velocity, cross-border, dormancy spikes). Generates human-readable alerts via GPT-4o. Responsible for compiling and generating RBI PA and CERT-In incident reports.

### 3.4 Frontend (Port 5173)
The no-code visual UI dashboard for compliance officers.
- **Tech:** TypeScript, React, Vite, Socket.io-client.
- **Views:** Overview, Merchants, Rules Engine, Onboarding Pipeline, Alerts, Reports, Simulation Control.
- **Features:** Real-time updates, rule editing (pushing to backend), metric visualizations.

### 3.5 Mock Merchant Server (Port 3002)
A simulation environment to test the autonomous agents safely.
- **Tech:** TypeScript, Node.js, Express.js.
- **Roles:** Serves generated fake merchant websites. Exposes mock government registry APIs (PAN, GST, FSSAI) to simulate both successful verifications and failure scenarios (e.g., name mismatches, expired licenses).

## 4. Complete Database Schema

```sql
CREATE EXTENSION IF NOT EXISTS "uuid-ossp";

CREATE TYPE user_role AS ENUM ('admin', 'compliance_officer', 'viewer');
CREATE TABLE users (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    email VARCHAR(255) UNIQUE NOT NULL,
    password_hash VARCHAR(255) NOT NULL,
    name VARCHAR(255) NOT NULL,
    role user_role NOT NULL DEFAULT 'viewer',
    created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
);

CREATE TYPE business_type_enum AS ENUM ('sole_proprietorship', 'partnership', 'pvt_ltd', 'llp', 'public_ltd');
CREATE TYPE business_category_enum AS ENUM ('ecommerce', 'food', 'services', 'retail', 'travel', 'education');
CREATE TYPE merchant_status AS ENUM ('pending', 'docs_collected', 'verifying', 'under_review', 'approved', 'rejected', 'suspended');
CREATE TABLE merchants (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    business_name VARCHAR(255) NOT NULL,
    legal_name VARCHAR(255) NOT NULL,
    business_type business_type_enum NOT NULL,
    category business_category_enum NOT NULL,
    pan_number VARCHAR(10) NOT NULL,
    gst_number VARCHAR(15) NOT NULL,
    fssai_number VARCHAR(14),
    website_url VARCHAR(255) NOT NULL,
    contact_email VARCHAR(255) NOT NULL,
    contact_phone VARCHAR(20) NOT NULL,
    bank_account_number VARCHAR(50) NOT NULL,
    bank_ifsc VARCHAR(11) NOT NULL,
    bank_name VARCHAR(255) NOT NULL,
    status merchant_status NOT NULL DEFAULT 'pending',
    risk_score INTEGER CHECK (risk_score >= 0 AND risk_score <= 100),
    onboarding_started_at TIMESTAMP WITH TIME ZONE,
    onboarding_completed_at TIMESTAMP WITH TIME ZONE,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
);

CREATE TYPE doc_type_enum AS ENUM ('pan_card', 'gst_certificate', 'fssai_license', 'bank_statement', 'incorporation_cert', 'address_proof');
CREATE TYPE verification_status_enum AS ENUM ('pending', 'verified', 'rejected', 'needs_resubmission');
CREATE TABLE merchant_documents (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    merchant_id UUID REFERENCES merchants(id) ON DELETE CASCADE,
    doc_type doc_type_enum NOT NULL,
    file_path VARCHAR(512) NOT NULL,
    verification_status verification_status_enum NOT NULL DEFAULT 'pending',
    rejection_reason TEXT,
    resubmission_count INTEGER DEFAULT 0,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
);

CREATE TYPE check_type_enum AS ENUM ('pan_verification', 'gst_verification', 'fssai_verification', 'bank_verification', 'website_compliance', 'name_cross_match');
CREATE TYPE check_status_enum AS ENUM ('pending', 'passed', 'failed', 'warning');
CREATE TABLE verification_checks (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    merchant_id UUID REFERENCES merchants(id) ON DELETE CASCADE,
    check_type check_type_enum NOT NULL,
    status check_status_enum NOT NULL DEFAULT 'pending',
    details JSONB,
    checked_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
);

CREATE TYPE rule_category_enum AS ENUM ('onboarding', 'risk', 'monitoring', 'notifications');
CREATE TYPE value_type_enum AS ENUM ('boolean', 'number', 'string', 'json');
CREATE TABLE compliance_rules (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    rule_name VARCHAR(255) NOT NULL,
    category rule_category_enum NOT NULL,
    rule_key VARCHAR(255) UNIQUE NOT NULL,
    value_type value_type_enum NOT NULL,
    current_value JSONB NOT NULL,
    default_value JSONB NOT NULL,
    description TEXT,
    is_active BOOLEAN DEFAULT TRUE,
    updated_by UUID REFERENCES users(id),
    created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
);

CREATE TYPE risk_tier_enum AS ENUM ('low', 'medium', 'high', 'critical');
CREATE TYPE auto_action_enum AS ENUM ('approve', 'review', 'reject', 'suspend');
CREATE TABLE risk_profiles (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    tier_name risk_tier_enum NOT NULL,
    min_score INTEGER NOT NULL,
    max_score INTEGER NOT NULL,
    auto_action auto_action_enum NOT NULL,
    requires_review BOOLEAN DEFAULT FALSE,
    review_sla_hours INTEGER NOT NULL,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
);

CREATE TYPE stage_enum AS ENUM ('document_collection', 'registry_verification', 'website_scan', 'risk_scoring', 'self_correction', 'completed', 'failed');
CREATE TABLE onboarding_sessions (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    merchant_id UUID REFERENCES merchants(id) ON DELETE CASCADE,
    current_stage stage_enum NOT NULL DEFAULT 'document_collection',
    stages_completed JSONB DEFAULT '[]'::jsonb,
    agent_id VARCHAR(255),
    started_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
    completed_at TIMESTAMP WITH TIME ZONE,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
);

CREATE TYPE action_type_enum AS ENUM ('document_request', 'registry_check', 'website_scrape', 'risk_score', 'sms_sent', 'correction_request', 'approval', 'rejection', 'escalation', 'alert_generated');
CREATE TABLE agent_actions (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    merchant_id UUID REFERENCES merchants(id) ON DELETE CASCADE,
    onboarding_session_id UUID REFERENCES onboarding_sessions(id) ON DELETE CASCADE,
    action_type action_type_enum NOT NULL,
    input_data JSONB,
    output_data JSONB,
    llm_model VARCHAR(100),
    llm_tokens_used INTEGER,
    rule_id UUID REFERENCES compliance_rules(id),
    decision VARCHAR(255),
    confidence DECIMAL(5,4),
    duration_ms INTEGER,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
);

CREATE TYPE sms_direction_enum AS ENUM ('outbound', 'inbound');
CREATE TYPE sms_status_enum AS ENUM ('queued', 'sent', 'delivered', 'failed', 'received');
CREATE TABLE sms_messages (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    merchant_id UUID REFERENCES merchants(id) ON DELETE CASCADE,
    direction sms_direction_enum NOT NULL,
    to_number VARCHAR(20) NOT NULL,
    from_number VARCHAR(20) NOT NULL,
    body TEXT NOT NULL,
    status sms_status_enum NOT NULL,
    twilio_sid VARCHAR(255),
    simulated BOOLEAN DEFAULT TRUE,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
);

CREATE TYPE txn_method_enum AS ENUM ('upi', 'card', 'netbanking', 'wallet');
CREATE TYPE txn_status_enum AS ENUM ('success', 'failed', 'refunded', 'disputed');
CREATE TABLE transactions (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    merchant_id UUID REFERENCES merchants(id) ON DELETE CASCADE,
    transaction_id VARCHAR(255) UNIQUE NOT NULL,
    amount INTEGER NOT NULL, -- in paise
    currency VARCHAR(3) DEFAULT 'INR',
    method txn_method_enum NOT NULL,
    status txn_status_enum NOT NULL,
    customer_email VARCHAR(255),
    customer_phone VARCHAR(20),
    metadata JSONB,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
);

CREATE TYPE alert_type_enum AS ENUM ('velocity_breach', 'amount_threshold', 'chargeback_rate', 'dormancy_spike', 'cross_border', 'pattern_anomaly');
CREATE TYPE severity_enum AS ENUM ('low', 'medium', 'high', 'critical');
CREATE TYPE alert_status_enum AS ENUM ('active', 'acknowledged', 'dismissed', 'escalated');
CREATE TABLE transaction_alerts (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    merchant_id UUID REFERENCES merchants(id) ON DELETE CASCADE,
    transaction_id UUID REFERENCES transactions(id) ON DELETE CASCADE,
    alert_type alert_type_enum NOT NULL,
    severity severity_enum NOT NULL,
    rule_id UUID REFERENCES compliance_rules(id),
    details JSONB NOT NULL,
    llm_explanation TEXT NOT NULL,
    status alert_status_enum NOT NULL DEFAULT 'active',
    acknowledged_by UUID REFERENCES users(id),
    created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
    resolved_at TIMESTAMP WITH TIME ZONE
);

CREATE TYPE report_type_enum AS ENUM ('rbi_pa_compliance', 'cert_in_incident', 'monthly_summary', 'risk_assessment');
CREATE TYPE report_format_enum AS ENUM ('pdf', 'html');
CREATE TYPE report_status_enum AS ENUM ('generating', 'completed', 'failed');
CREATE TABLE audit_reports (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    report_type report_type_enum NOT NULL,
    title VARCHAR(255) NOT NULL,
    date_range_start TIMESTAMP WITH TIME ZONE NOT NULL,
    date_range_end TIMESTAMP WITH TIME ZONE NOT NULL,
    generated_by UUID REFERENCES users(id),
    file_path VARCHAR(512),
    format report_format_enum NOT NULL,
    status report_status_enum NOT NULL DEFAULT 'generating',
    metadata JSONB,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
);

CREATE TYPE log_agent_type AS ENUM ('kyx', 'audit');
CREATE TYPE log_severity AS ENUM ('debug', 'info', 'warn', 'error');
CREATE TABLE agent_logs (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    agent_type log_agent_type NOT NULL,
    merchant_id UUID REFERENCES merchants(id) ON DELETE SET NULL,
    event_type VARCHAR(255) NOT NULL,
    severity log_severity NOT NULL,
    message TEXT NOT NULL,
    details JSONB,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE website_scrape_results (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    merchant_id UUID REFERENCES merchants(id) ON DELETE CASCADE,
    url VARCHAR(512) NOT NULL,
    pages_found JSONB NOT NULL, -- array of {path, title, found: boolean}
    required_pages_present BOOLEAN NOT NULL,
    content_analysis JSONB NOT NULL, -- LLM output
    compliance_score INTEGER CHECK (compliance_score >= 0 AND compliance_score <= 100),
    prohibited_items_found JSONB, -- JSON array
    scraped_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
);
```

## 5. API Contract

| Endpoint | Method | Role | Description | Request | Response |
| :--- | :---: | :--- | :--- | :--- | :--- |
| `/api/auth/register` | POST | None | Register new user | `{ email, password, name }` | `{ token, user }` |
| `/api/auth/login` | POST | None | Authenticate user | `{ email, password }` | `{ token, user }` |
| `/api/auth/me` | GET | Any | Get current user profile | - | `{ user }` |
| `/api/merchants` | GET | Any | List merchants | `?page=1&status=pending` | `{ data: [...], total, pages }` |
| `/api/merchants/:id` | GET | Any | Get merchant details | - | `{ merchant, documents, checks }` |
| `/api/merchants` | POST | Admin | Create mock merchant | `{ business_name, ... }` | `{ merchant }` |
| `/api/merchants/:id/status` | PATCH | Officer | Manual status override | `{ status, reason }` | `{ merchant }` |
| `/api/rules` | GET | Any | List all active rules | - | `[ { rule } ]` |
| `/api/rules/:category` | GET | Any | Get rules by category | - | `[ { rule } ]` |
| `/api/rules/:id` | PUT | Admin | Update compliance rule | `{ current_value }` | `{ rule }` |
| `/api/rules/history` | GET | Admin | View rule changes | - | `[ { audit_log } ]` |
| `/api/onboarding/sessions` | GET | Any | List active sessions | - | `[ { session } ]` |
| `/api/onboarding/sessions/:id` | GET | Any | Session details | - | `{ session, actions, logs }` |
| `/api/onboarding/simulate` | POST | Admin | Start onboarding run | `{ merchant_id }` | `{ session }` |
| `/api/alerts` | GET | Any | Get transaction alerts | `?status=active` | `{ data: [...], total }` |
| `/api/alerts/:id/status` | PATCH | Officer | Manage alert state | `{ status }` | `{ alert }` |
| `/api/reports/generate` | POST | Admin | Create audit report | `{ type, start, end }` | `{ report }` |
| `/api/reports` | GET | Any | List generated reports | - | `[ { report } ]` |
| `/api/reports/:id/download` | GET | Any | Download PDF/HTML | - | File Stream |
| `/api/analytics/overview` | GET | Any | Top level metrics | - | `{ total_merchants, ... }` |
| `/api/simulation/start` | POST | Admin | Start mock generators | `{ txns_per_min }` | `{ status: "running" }` |

## 6. WebSocket Events (Socket.io)

**Server → Client (Emissions):**
- `config:updated`: Broadcast when rules change to sync UI instantly.
- `merchant:status_changed`: Updates merchant list/kanban.
- `onboarding:stage_changed`: Moves progress bars in real-time.
- `agent:action`: Streams LLM decisions/reasoning to UI.
- `alert:new`: Toast notification for new high-severity transaction breaches.
- `agent:log`: For live terminal views in the UI.
- `sms:sent` / `sms:received`: For live chat interfaces simulating merchant comms.

**Client → Server (Subscriptions):**
- `subscribe:merchant { merchant_id }`: Opt-in to detailed events for a specific merchant view.
- `subscribe:onboarding { session_id }`: Stream LLM outputs for a specific run.
- `unsubscribe`: Cleanup on unmount.

## 7. Agent Logic & Workflows

### 7.1 KYX Agent Worker (5-Stage Pipeline)
```mermaid
stateDiagram-v2
    [*] --> DocumentCollection
    
    DocumentCollection --> RegistryVerification : All Documents Present
    DocumentCollection --> DocumentCollection : Missing Documents (Send SMS)
    
    RegistryVerification --> WebsiteScan : Checks Passed
    RegistryVerification --> SelfCorrection : Name Mismatch or Invalid
    
    WebsiteScan --> RiskScoring
    
    RiskScoring --> Approved : Low Risk Score
    RiskScoring --> ManualReview : Medium Risk Score
    RiskScoring --> Rejected : Critical Risk Score
    RiskScoring --> SelfCorrection : Marginal Score with Issues
    
    SelfCorrection --> DocumentCollection : Merchant Responds
```

- **Stage 1 (Document Collection):** Determines required docs from `business_type`. Triggers simulated SMS via Twilio to request missing docs. Simulates merchant upload after delay.
- **Stage 2 (Registry Verification):** Hits MockServer endpoints. Uses GPT-4o for fuzzy string matching across PAN, GST, and Bank Account names to handle minor typos.
- **Stage 3 (Website Compliance):** Cheerio pulls HTML. Evaluates presence of /privacy, /terms. Feeds DOM excerpts to GPT-4o to check for prohibited products (crypto, gambling).
- **Stage 4 (Risk Scoring):** Synthesizes all data. LLM outputs `risk_score` and `reasoning`. Compares against `compliance_rules` thresholds for routing.
- **Stage 5 (Self-Correction):** If verification fails (e.g., blurry doc, mismatched name), Agent formulates a natural language SMS instruction, sends it, and waits for simulated correction.

### 7.2 Audit Agent Worker (Transaction Monitoring)
- **Polling:** Checks `transactions` table every 10s.
- **Rules Engine:** Applies thresholds from `compliance_rules` (e.g., `velocity_threshold`, `single_txn_cap`, `dormancy_spike`).
- **LLM Synthesis:** When a rule breaches, Agent queries GPT-4o with merchant history and the flagged transaction to generate a human-readable `llm_explanation` for the dashboard alert.
- **Reporting:** Compiles historical data into structured JSON, prompts LLM to generate narrative sections (Root Cause Analysis, Impact), injects into HTML template, and uses Puppeteer to render `page.pdf()`.

## 8. Key LLM Prompt Templates

**1. Risk Scoring Synthesis**
```text
System: You are an expert risk underwriter for an Indian Payment Aggregator.
User: Analyze this merchant profile and verification data.
[Merchant JSON]
[Verification Checks JSON]
[Website Analysis JSON]
Output a JSON object with:
- risk_score: (0-100)
- risk_factors: (Array of strings)
- recommended_decision: ('approve', 'review', 'reject')
- reasoning: (String explaining the score based on RBI PA guidelines)
```

**2. Website Compliance Analysis**
```text
System: Analyze the provided text content scraped from a merchant's website.
User: Determine if the business violates acceptable use policies (e.g., gambling, adult content, unregulated crypto). Check for transparency (contact info).
[Scraped Content]
Output JSON: { "compliance_score": number, "prohibited_items_found": [], "missing_pages": [], "summary": string }
```

**3. Name Fuzzy Matching**
```text
System: Determine if these entity names represent the same legal individual/business despite formatting differences.
User: Name 1: {pan_name}, Name 2: {gst_name}, Name 3: {bank_name}
Output JSON: { "match": boolean, "confidence": number, "explanation": string }
```

## 9. Mock Data Generators
Built into the Mock Server (`src/generators/`):
- **Indian Businesses:** Realistic names (`Shri Balaji Enterprises`, `TechNova Solutions Pvt Ltd`).
- **Identifiers:** Valid format Regex generators for PAN (`[A-Z]{5}[0-9]{4}[A-Z]{1}`), GSTIN, and FSSAI.
- **Websites:** Express routes rendering static HTML templates mimicking standard e-commerce, travel, and retail sites.

## 10. Project Structure
```
autonomous-compliance-engine/
├── docs/                        # Compliance specs & regulatory documentation
├── frontend/                    # React + Vite (TypeScript) UI
├── api-server/                  # Express REST/WS Gateway (TypeScript)
├── kyx-agent/                   # Onboarding Worker (TypeScript)
├── audit-agent/                 # Monitoring Worker (TypeScript)
├── mock-merchant-server/        # Simulation Environment (TypeScript)
├── docker-compose.yml           # Local dev orchestrator
├── architecture.md              # This document
└── plan.md                      # Implementation phases
```

## 11. Deployment & Cost-Optimized Architecture
Designed for production-level quality at near-zero idle infrastructure cost:
- **Database (Neon Serverless PostgreSQL):** Managed serverless PostgreSQL with auto-scaling and scale-to-zero when idle. Zero fixed hourly RDS cost.
- **Compute (Minimal EC2 / AWS Lambda / App Runner):** Single compact containerized host (e.g., `t4g.small` / `t4g.micro` or AWS Lambda container functions) running API Server, Workers, and Mock Services.
- **Frontend Hosting:** Vercel / Cloudflare Pages / AWS S3 + CloudFront (free tier / zero maintenance edge delivery).
- **LLM Token Optimization:** OpenAI GPT-4o / GPT-4o-mini using structured JSON schemas and prompt caching to eliminate token waste.
- **Secrets & Config:** AWS Systems Manager Parameter Store or `.env` environment injection.

## 12. Security Considerations
- **Auth:** JWT access tokens (15m expiry) + HttpOnly refresh tokens.
- **Data Protection:** bcrypt (salt rounds = 12) for passwords.
- **Headers & Protection:** Helmet.js, rate limiting, and CORS strict whitelisting.
- **Database:** Strict parameterized queries via `pg` or an ORM to prevent SQLi.

## 13. Design System (Razorpay-inspired)

```css
/* Color Palette */
:root {
  --primary: #012652;        /* Prussian Blue */
  --primary-light: #1A3A6B;  
  --accent: #0D94FB;         /* Dodger Blue */
  --accent-light: #E8F4FD;   
  --surface: #F7F9FC;        
  --card: #FFFFFF;           
  --text-primary: #1B2733;   
  --text-secondary: #6B7B8D; 
  --success: #1CB464;        
  --warning: #F5A623;        
  --danger: #E5483F;         
}

/* Typography */
font-family: 'Inter', sans-serif;
```
---
*End of Architecture Document.*
