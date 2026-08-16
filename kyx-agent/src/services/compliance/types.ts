import { z } from 'zod';

export const RequiredPagesStatusSchema = z.object({
  about_us: z.boolean(),
  contact_us: z.boolean(),
  privacy_policy: z.boolean(),
  terms_and_conditions: z.boolean(),
  refund_cancellation_policy: z.boolean(),
  grievance_officer_present: z.boolean()
});

export const WebsiteComplianceEvaluationSchema = z.object({
  compliance_score: z.number().min(0).max(100),
  is_compliant: z.boolean(),
  required_pages_status: RequiredPagesStatusSchema,
  prohibited_items_found: z.array(z.string()),
  identified_risk_factors: z.array(z.string()),
  legal_name_match_confidence: z.number().min(0).max(1),
  summary_findings: z.string()
});

export type RequiredPagesStatus = z.infer<typeof RequiredPagesStatusSchema>;
export type WebsiteComplianceEvaluation = z.infer<typeof WebsiteComplianceEvaluationSchema>;

export const LegalEntityMatchSchema = z.object({
  is_exact_or_fuzzy_match: z.boolean(),
  match_confidence: z.number().min(0).max(1),
  entity_type: z.enum(['company', 'proprietorship', 'partnership', 'individual']),
  discrepancy_explanation: z.string(),
  requires_human_override: z.boolean()
});

export type LegalEntityMatchResult = z.infer<typeof LegalEntityMatchSchema>;

export interface MerchantComplianceContext {
  businessName: string;
  legalRegisteredName: string;
  category: string;
  panName?: string;
  gstName?: string;
  bankBeneficiaryName?: string;
}
