# Project Plan: ComplianceAI Engine

**Tagline**: Autonomous compliance that configures itself from a dashboard.

## 1. Product Overview

ComplianceAI Engine is a production-grade fintech compliance automation platform designed to replace slow, human-in-the-loop review queues with self-correcting AI agents. Managed via a no-code visual UI dashboard, the system empowers compliance officers to hot-reload regulatory rules in real time, drastically reducing operational overhead and accelerating merchant onboarding.

### 1.1 Context
- **Target Audience**: Razorpay hiring managers evaluating full-stack and AI agent engineering capabilities.
- **Domain**: Indian fintech compliance (RBI Master Directions, CERT-In, PMLA KYC/KYB).
- **Core Value Proposition**: Demonstrates the ability to build resilient, distributed systems that leverage LLMs for complex, non-deterministic reasoning while maintaining strict regulatory boundaries.

## 2. Tech Stack

| Layer | Technologies | Justification |
| :--- | :--- | :--- |
| **Frontend** | React, Vite (TypeScript) | Fast HMR, type-safe component-driven UI, modern ecosystem. |
| **Backend & Workers** | Node.js, Express.js (TypeScript) | End-to-end type safety, high concurrency, strict compliance data models. |
| **Database** | Neon Serverless PostgreSQL | ACID compliance, auto-scaling, scale-to-zero idle compute cost for demos. |
| **AI / LLM** | OpenAI GPT-4o / GPT-4o-mini | Superior reasoning for risk scoring with prompt caching & compact JSON schemas. |
| **Messaging / Real-time** | Socket.io (WebSocket) | Low-latency bi-directional communication for hot-reloads and live feeds. |
| **External Integrations**| Twilio, Cheerio, Puppeteer | Real SMS, web scraping for compliance checks, and PDF generation. |
| **Auth & Security** | JWT, bcrypt | Stateless, secure authentication with RBAC. |
| **Deployment** | Neon DB + Minimal EC2 / Lambda + Vercel / S3 | Production-ready quality with near-zero idle infrastructure cost. |

## 3. System Architecture

The architecture relies on a modular, multi-service design centered around a unified transactional database, enabling robust auditability and decoupled scaling.

```ascii
+-------------------+       WebSocket / REST      +-----------------------+
|                   | <=========================> |                       |
|  React Dashboard  |                             |  API Server (Gateway) |
|   (Port 5173)     | --+                         |      (Port 3001)      |
|                   |   |                         +-----------------------+
+-------------------+   |                                |    |    |
                        | REST (Config & Overrides)      |    |    |
+-------------------+   |                                v    |    v
|                   | <-+                       +-------------+  +-------------+
| Mock Merchant Srv |                           | PostgreSQL  |  | External    |
|   (Port 3002)     |                           | (Database)  |  | APIs (Twilio|
+-------------------+                           +-------------+  | OpenAI)     |
                                                  ^         ^    +-------------+
                                                  |         |
                                         +--------+         +--------+
                                         |                           |
                               +-------------------+       +-------------------+
                               | KYX Agent Worker  |       | Audit Agent Worker|
                               | (Onboarding/Risk) |       | (Txn Monitoring)  |
                               +-------------------+       +-------------------+
```

### 3.1 Service Breakdown
1. **API Server** (Port 3001): REST API for CRUD, WebSocket gateway for real-time config pushes, Auth provider.
2. **KYX Agent Worker**: Executes the 5-stage onboarding pipeline. Handles document checking, merchant SMS, and risk scoring.
3. **Audit Agent Worker**: Background processor for continuous transaction monitoring, anomaly detection, and regulatory report generation.
4. **Frontend** (Port 5173): React-based visual control plane.
5. **Mock Merchant Server** (Port 3002): Serves synthetic merchant websites for scraping and compliance analysis demos.

**Config Flow**: `UI -> API -> PostgreSQL -> WebSocket Broadcast -> Agents Hot-Reload`. Zero downtime.

## 4. Key Features

### 4.1 Visual UI Control Plane (Hero Feature)
The command center for compliance officers.
- **No-Code Rules**: Grouped rule cards (Onboarding, Risk Thresholds, Monitoring, Notifications) with toggles, sliders, and inputs.
- **Impact Preview**: Real-time evaluation of rule changes (e.g., "This change will flag 12 merchants currently in pipeline").
- **Hot-Reloading**: Save actions trigger instant WebSocket pushes to agents, updating behavior without restarts.
- **Audit Log**: Immutable change history (who, what, when, previous state).

### 4.2 KYX Onboarding Agent
A resilient, 5-stage pipeline for automated merchant verification.
- **Stage 1: Document Collection**: Simulated ingestion with Twilio SMS integration for error correction loops.
- **Stage 2: Registry Verification**: Mocks of PAN, GST, MCA, FSSAI, and Bank penny drop APIs.
- **Stage 3: Website Compliance Scan**: Puppeteer/Cheerio scrapes of merchant sites to verify policies (T&C, Refund, Privacy).
- **Stage 4: Risk Scoring**: GPT-4o analyzes aggregated data to produce a dynamic risk score (0-100).
- **Stage 5: Self-Correction Loop**: Auto-messaging merchants via SMS for missing/invalid data, simulating responses, and re-running failed stages.

### 4.3 Continuous Audit Agent
- **Transaction Monitoring**: Evaluates velocity, amount caps, chargeback rates, and dormancy spikes against configured rules.
- **Report Generation**: Puppeteer-driven PDF generation for RBI PA Compliance and CERT-In Incident Reports.
- **Real-time Alerting**: WebSocket feed pushes anomalies directly to the dashboard.

### 4.4 Auth & RBAC
- **Roles**: Admin (Full Access), Compliance Officer (Rules + Reports), Viewer (Read-only).
- **Security**: JWT-based session management.

### 4.5 Dashboard Views
1. **Login/Auth**
2. **Overview Dashboard**: High-level metrics, pipeline funnels, activity feed.
3. **Rule Engine**: The visual control plane.
4. **Merchants**: Tabular view with filters, expandable detail panes, and manual override capabilities.
5. **Onboarding Live View**: Real-time pipeline tracking, LLM reasoning stream, and SMS thread view.
6. **Alerts & Monitoring**: Real-time incident feed with Ack/Dismiss/Escalate actions.
7. **Reports**: PDF report generation, preview, and download interface.

## 5. Data Model

Core relational structure prioritizing auditability.

| Table | Purpose |
| :--- | :--- |
| `users` | Auth and RBAC definitions. |
| `merchants` | Core entity, status, and metadata. |
| `merchant_documents` | Document references and verification statuses. |
| `verification_checks` | Granular results of individual registry/scraping checks. |
| `compliance_rules` | Serialized configuration state for hot-reloading. |
| `risk_profiles` | Historical and current LLM-generated risk scores and reasoning. |
| `onboarding_sessions` | Pipeline state tracking. |
| `agent_actions` | Audit trail of all autonomous decisions made by the system. |
| `sms_messages` | Log of all Twilio comms. |
| `transactions` | Ledger of simulated processing volume. |
| `transaction_alerts` | Anomalies flagged by the Audit Agent. |
| `audit_reports` | Generated PDF metadata and references. |
| `website_scrape_results` | Extracted compliance data from merchant sites. |

## 6. Regulatory Compliance Modeled

The system is designed around actual Indian regulatory frameworks to demonstrate domain expertise:
- **RBI Master Direction on Payment Aggregators (Sep 2025)**: Board-approved policy enforcement, merchant background checks.
- **CERT-In Guidelines**: SLA-bound (6-hour) incident reporting formats.
- **PMLA (Prevention of Money Laundering Act)**: KYC/KYB requirements and risk categorization.
- **PCI DSS**: Principles of secure data handling.
- **Audit Trails**: 5-year retention architecture for all critical actions.

## 7. Decision Log

| # | Decision | Alternatives Considered | Rationale |
|---|---|---|---|
| 1 | Modular services with shared DB | Microservices (polyglot/multi-DB), Redis event-driven | Demo scale doesn't require distributed DB complexity. Shared Postgres ensures transactional consistency for critical compliance data. |
| 2 | WebSocket config push (hot-reload) | DB polling, File watching | Most impressive for a demo — instant visual feedback in the UI and zero agent restart time. |
| 3 | TypeScript (Node.js + React) | Python/FastAPI, Go, Vanilla JS | End-to-end type safety across DB models, API payloads, compliance rules, and agent event streams, eliminating runtime schema bugs. |
| 4 | GPT-4o for all AI tasks | Rule-based heuristics, Hybrid small models | Real AI reasoning (handling edge cases in docs/sites) is the primary technical differentiator. |
| 5 | Simulated government APIs | Real API integrations (e.g., Setu, Karza) | Real APIs require paid accounts, KYC, and are subject to downtime. Simulation provides total control for demo scenarios. |
| 6 | Twilio for real SMS | Fully simulated local logging | Demonstrates ability to integrate real-world async communication systems; highly impressive during live demos. |
| 7 | Puppeteer for PDF + scraping | PDFKit, jsPDF, Playwright | Puppeteer is versatile enough to handle both high-fidelity HTML-to-PDF rendering and complex website scraping. |
| 8 | JWT + bcrypt auth | Session-based (Redis), OAuth | Industry standard, stateless, and easily maps to the required RBAC model. |
| 9 | Fake merchant site generator | Scraping real merchant URLs | Ensures a controlled, predictable demo environment without relying on external sites that may change or block scrapers. |
| 10| Neon Serverless PostgreSQL | AWS RDS, MongoDB, SQLite | Relational integrity and complex querying are critical for compliance audit trails. Neon DB provides full Postgres compatibility with zero idle compute cost, auto-scaling, and instant database branching. |

## 8. Assumptions

1. **Simulated Integrations**: Government registry lookups (PAN, GST, MCA, FSSAI) are simulated via realistic mock APIs returning predictable JSON.
2. **Document Verification**: OCR is bypassed; verification is simulated based on merchant profiles.
3. **Controlled Scraping**: Website scraping targets the internal mock server.
4. **Async Comms**: Twilio SMS sends real messages; merchant responses are auto-simulated internally after configurable delays to progress the pipeline.
5. **Scale**: The system is optimized for demo scale (hundreds to low thousands of merchants).
6. **Environment**: OpenAI API key, Neon PostgreSQL database URL, and minimal compute (EC2/Lambda/local Docker) are available.

## 9. Implementation Phases

### Phase 1: Foundation (Infrastructure + Database)
- Initialize mono-repo/service directories with `package.json`.
- Create `docker-compose.yml` (PostgreSQL local / Neon DB cloud config).
- Design and apply complete database schema.
- Create connection pools and ORM/Query builder setup.
- Build seed scripts with realistic Indian merchant data profiles.
- Implement JWT authentication middleware.

### Phase 2: Mock Infrastructure
- Build simulated government registry APIs (PAN, GST, FSSAI, Bank).
- Build the Fake Merchant Website Generator (serves realistic HTML).
- Configure Twilio client and setup the SMS simulation loop.

### Phase 3: API Server
- Stand up Express server with CORS and Auth.
- Implement User/Auth routes.
- Implement Merchant CRUD routes.
- Implement Compliance Rules CRUD (Control Plane API).
- Stand up Socket.io server for config broadcast.
- Build simulation control endpoints.

### Phase 4: KYX Agent Worker
- Implement the core agent loop with WebSocket listeners for hot-reloading.
- **Stage 1**: Document collection logic.
- **Stage 2**: Registry verification (HTTP calls to mock APIs).
- **Stage 3**: Puppeteer scraping and compliance analysis.
- **Stage 4**: OpenAI integration for risk scoring and reasoning.
- **Stage 5**: Self-correction loop via Twilio.
- Implement comprehensive structured logging.

### Phase 5: Audit Agent Worker
- Implement transaction monitoring logic evaluating against DB rules.
- Generate alerts and push via WebSocket.
- Create HTML templates for RBI and CERT-In reports.
- Implement Puppeteer PDF rendering.

### Phase 6: Frontend Foundation
- Initialize React + Vite application.
- Establish design system (Razorpay-inspired aesthetics, Tailwind/CSS modules).
- Build Layout, Sidebar, and React Router integration.
- Implement Login flow.
- Create API service layer and global WebSocket hook.

### Phase 7: Dashboard Views
- **Overview**: Metrics, charts, onboarding funnel.
- **Rule Engine**: The interactive control plane UI.
- **Merchants**: Data tables, filtering, detail views.
- **Onboarding Live View**: WebSocket-driven real-time pipeline visualization.
- **Alerts & Monitoring**: Interactive alert feed.
- **Reports**: Generation UI and PDF viewer.

### Phase 8: Polish & Deploy
- Add animations, transitions, and loading states.
- Hardening: error handling, edge cases, fallback UI.
- Deploy to Neon Serverless PostgreSQL + Minimal EC2 / AWS Lambda / Vercel.
- Write comprehensive `README.md` with setup instructions.
- Prepare demo script / video walkthrough.

## 10. Verification Plan

### 10.1 Automated Verification
- **API**: Integration tests for REST endpoints validating request/response shapes.
- **Auth**: Verify JWT lifecycle and RBAC restrictions.
- **Agent Pipeline**: Unit tests for individual stages; mock OpenAI responses to verify pipeline progression.
- **Config Injection**: Test that WebSocket broadcasts correctly mutate agent in-memory state.
- **Reporting**: Verify PDF byte streams are generated correctly.

### 10.2 Manual Verification (Demo Script)
- **End-to-End Onboarding**: Create merchant -> Agent processes -> SMS sent for missing data -> Simulated correction -> Approval.
- **Hot-Reloading**: Change a risk threshold in the UI -> See immediate behavior change in the next agent evaluation cycle without restarts.
- **Monitoring**: Inject a suspicious transaction via API -> Verify instant alert appearance in the dashboard.
- **Reporting**: Trigger RBI report generation -> Download -> Verify correct formatting and data aggregation.
- **Security**: Login as Viewer -> Attempt to modify rules -> Verify denial.

## 11. Business Impact Narrative

This project demonstrates an understanding of the critical intersection between engineering and business operations at scale:

- **Speed to Revenue**: Reduces merchant onboarding SLAs from 3-7 days to under 1 hour by automating repetitive checks and intelligently handling edge cases.
- **Operational Leverage**: Eliminates 80%+ of back-office engineering tickets for minor compliance rule tweaks. Non-technical compliance teams can self-serve via the Rule Engine.
- **Risk Mitigation**: Continuous monitoring catches suspicious activity in seconds, not days, protecting the aggregator from liability.
- **Audit Readiness**: Print-ready regulatory reports and immutable audit trails save 40+ hours per audit cycle, ensuring frictionless compliance with RBI and CERT-In mandates.
