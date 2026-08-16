# Autonomous Compliance Engine (Razorpay)

> **Autonomous compliance engine that replaces slow human review queues with self-correcting AI agents, managed via a no-code visual UI dashboard that updates system configurations in real time.**

---

## ⚡ Overview

Built for high-velocity Payment Aggregators (modeled on **Razorpay** and regulatory frameworks like **RBI Master Directions 2025/2026** and **CERT-In 6-hour incident guidelines**). 

The system replaces 3–7 day manual onboarding queues with autonomous, self-correcting AI pipelines, dynamic risk underwriters, real-time transaction velocity monitors, and automated regulatory report generators.

### 🌟 Key Highlights
- **Visual UI Control Plane**: Real-time no-code compliance engine. Adjust strictness, velocity thresholds, or risk scoring limits via dashboard; configurations hot-reload in running agent workers via WebSocket with zero downtime.
- **KYX Autonomous Onboarding Agent**: 5-stage verification pipeline (Document checking, Government Registries like PAN/GST/FSSAI/Bank Penny Drop, Website Compliance Scraping, GPT-4o Risk Underwriting, and Interactive Self-Correction via SMS).
- **Continuous Audit & Monitoring Agent**: Real-time transaction velocity and anomaly detection with automated, print-ready RBI & CERT-In compliance report generation (PDF).
- **Enterprise RBAC**: Role-based access control (`Admin`, `Compliance Officer`, `Viewer`).

---

## 🏗️ Architecture & Planning

- 📋 Detailed Planning Document: [`plan.md`](./plan.md)
- 📐 Comprehensive Architecture & Database Schema: [`architecture.md`](./architecture.md)
- 🔍 Compliance Data Sources & Scraping Spec: [`docs/scraping-and-compliance-sources.md`](./docs/scraping-and-compliance-sources.md)

---

## 🛠️ Tech Stack

- **Language**: TypeScript (End-to-end type safety across Frontend, Backend, and Agent workers)
- **Frontend**: React, Vite (TypeScript), Socket.io-client, Lucide Icons, Recharts, Tailwind/CSS
- **Backend API Server**: Node.js, Express (TypeScript), Socket.io, JWT, bcrypt
- **Autonomous Agents**: Node.js (TypeScript), OpenAI GPT-4o, Cheerio, Puppeteer
- **Database**: Neon Serverless PostgreSQL (Scale-to-zero compute, instant branching, UUIDs, JSONB, strict ENUMs & audit logs)
- **External Comms**: Twilio SMS integration + self-correction simulation
- **Deployment**: Neon DB + Minimal EC2 / AWS Lambda + Vercel / CloudFront (Near-zero idle cost)

---

## 📂 Repository Structure

```
autonomous-compliance-engine/
├── docs/                     # Compliance specs & regulatory documentation
├── frontend/                 # React + Vite (TypeScript) Control Plane Dashboard
├── api-server/               # Express REST API & WebSocket Gateway (TypeScript)
├── kyx-agent/                # Autonomous Merchant Onboarding Worker (TypeScript)
├── audit-agent/              # Continuous Monitoring & Regulatory Report Worker (TypeScript)
├── mock-merchant-server/     # Mock Merchant Sites & Registry API Simulator (TypeScript)
├── docker-compose.yml        # Multi-service local orchestrator
├── plan.md                   # Full implementation plan & product roadmap
├── architecture.md           # Deep-dive system architecture & SQL schema
└── README.md
```
