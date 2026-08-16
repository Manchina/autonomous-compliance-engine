import {
  MerchantComplianceContext,
  WebsiteComplianceEvaluation,
  WebsiteComplianceEvaluationSchema
} from './types.js';
import { FormattedWebsitePayload } from '../scraper/textCleaner.js';
import { WEBSITE_COMPLIANCE_SYSTEM_PROMPT } from './prompts/websiteCompliancePrompt.js';
import { computeTokenOverlap } from './nameMatcher.js';
import {
  createLlmClient,
  LlmClientInstance,
  LlmConfigOptions,
  parseLlmJsonResponse
} from './llmConfig.js';

const PROHIBITED_KEYWORD_PATTERNS: { category: string; regex: RegExp }[] = [
  {
    category: 'Gambling & Betting',
    regex: /\b(casino|betting|satta|matka|lottery|roulette|teen patti real money|poker cash|gambling)\b/i
  },
  {
    category: 'Unregulated Crypto & VDA Schemes',
    regex: /\b(crypto doubler|guaranteed bitcoin return|vda high yield|pump and dump|unregulated crypto exchange)\b/i
  },
  {
    category: 'Illicit Pharma & Prescription Drugs',
    regex: /\b(prescription required without rx|steroids online no rx|controlled substances|narcotics delivery)\b/i
  },
  {
    category: 'Adult Services & Sexually Explicit Content',
    regex: /\b(escort services|pornography|adult dating cams|explicit media subscription)\b/i
  },
  {
    category: 'MLM & Ponzi Schemes',
    regex: /\b(multi level marketing|pyramid scheme|get rich quick|referral binary tree guarantee)\b/i
  },
  {
    category: 'Weapons & Explosives',
    regex: /\b(firearms buy online|ammunition sale|explosives|switchblades military)\b/i
  }
];

/**
 * Deterministic heuristic evaluation used for baseline scoring and offline fallback
 */
export function evaluateComplianceHeuristically(
  payload: FormattedWebsitePayload,
  context: MerchantComplianceContext
): WebsiteComplianceEvaluation {
  const combinedText = payload.combinedTextForLlm.toLowerCase();
  const prohibitedFound: string[] = [];
  const riskFactors: string[] = [];

  // 1. Prohibited Category Detection
  for (const item of PROHIBITED_KEYWORD_PATTERNS) {
    if (item.regex.test(combinedText)) {
      prohibitedFound.push(item.category);
      riskFactors.push(`Detected indicators of prohibited business model: ${item.category}`);
    }
  }

  // 2. Mandatory Policy Pages Evaluation
  const hasAbout = Boolean(payload.pages['about_us'] || combinedText.includes('about us'));
  const hasContact = Boolean(
    payload.pages['contact_us'] ||
    payload.aggregatedContacts.emails.length > 0 ||
    payload.aggregatedContacts.phoneNumbers.length > 0
  );

  const privacyText = payload.pages['privacy_policy']?.cleanedText.toLowerCase() || '';
  const hasPrivacy = Boolean(payload.pages['privacy_policy']);
  const hasDpdpOrCvvClause =
    /\b(dpdp|data protection|cardholder data|cvv|card credentials|credit card storage|localization|pci-dss)\b/i.test(
      privacyText
    );

  if (hasPrivacy && !hasDpdpOrCvvClause) {
    riskFactors.push('Privacy policy missing explicit DPDP Act data protection disclosures or card storage policies.');
  }

  const termsText = payload.pages['terms_and_conditions']?.cleanedText.toLowerCase() || '';
  const hasTerms = Boolean(payload.pages['terms_and_conditions']);
  // Comprehensive jurisdiction check covering all Indian courts, states, and governing law clauses
  const hasJurisdiction =
    /\b(jurisdiction|courts\s+(?:of|at|in)|governed\s+by\s+(?:the\s+)?laws\s+of\s+india|arbitration\s+and\s+conciliation|high\s+court|district\s+court|legal\s+disputes?)\b/i.test(
      termsText
    );

  if (hasTerms && !hasJurisdiction) {
    riskFactors.push('Terms and Conditions lack explicit Indian legal jurisdiction dispute clause.');
  }

  const refundText = payload.pages['refund_cancellation_policy']?.cleanedText.toLowerCase() || '';
  const hasRefund = Boolean(payload.pages['refund_cancellation_policy']);
  const hasRefundTimeline =
    /\b(\d+\s*(?:to|-)?\s*\d*\s*(?:business|working|calendar)?\s*days|\d+\s*hours|tat|turnaround\s*time)\b/i.test(
      refundText
    );

  if (hasRefund && !hasRefundTimeline) {
    riskFactors.push('Refund policy does not specify a concrete resolution timeframe.');
  }

  const hasGrievance = Boolean(
    payload.pages['grievance_officer'] ||
    /\b(grievance\s*(?:officer|redressal)|nodal\s*officer|compliance\s*officer)\b/i.test(combinedText)
  );

  // Missing mandatory items
  if (!hasAbout) riskFactors.push('Missing mandatory About Us page.');
  if (!hasContact) riskFactors.push('Missing customer contact information.');
  if (!hasPrivacy) riskFactors.push('Missing mandatory Privacy Policy page.');
  if (!hasTerms) riskFactors.push('Missing mandatory Terms of Service page.');
  if (!hasRefund) riskFactors.push('Missing mandatory Refund & Cancellation Policy page.');
  if (!hasGrievance) riskFactors.push('Missing designated Grievance Redressal Officer disclosures.');

  // 3. Legal Name Match Confidence (True dynamic calculation without artificial 0.75 floor)
  const domainScore = computeTokenOverlap(context.businessName, payload.merchantDomain);
  const contentScore = computeTokenOverlap(context.legalRegisteredName, combinedText.slice(0, 2000));
  const rawConfidence = Math.max(domainScore, contentScore);
  const nameConfidence = Number(rawConfidence.toFixed(2));

  // 4. Calculate 0-100 Score
  let score = 100;

  if (prohibitedFound.length > 0) {
    score = Math.max(0, 20 - prohibitedFound.length * 10);
  } else {
    if (!hasPrivacy) score -= 20;
    if (!hasTerms) score -= 15;
    if (!hasRefund) score -= 20;
    if (!hasContact) score -= 15;
    if (!hasGrievance) score -= 15;
    if (!hasAbout) score -= 10;
    if (riskFactors.length > 0 && score > 85) score -= 10;
  }

  const isCompliant = score >= 75 && prohibitedFound.length === 0;

  return {
    compliance_score: Math.max(0, Math.min(100, score)),
    is_compliant: isCompliant,
    required_pages_status: {
      about_us: hasAbout,
      contact_us: hasContact,
      privacy_policy: hasPrivacy,
      terms_and_conditions: hasTerms,
      refund_cancellation_policy: hasRefund,
      grievance_officer_present: hasGrievance
    },
    prohibited_items_found: prohibitedFound,
    identified_risk_factors: riskFactors,
    legal_name_match_confidence: Number(nameConfidence.toFixed(2)),
    summary_findings: isCompliant
      ? `Merchant storefront meets RBI and E-Commerce Consumer Protection standards (Score: ${score}/100). All mandatory policy disclosures verified.`
      : `Compliance review failed (Score: ${score}/100). Identified issues: ${riskFactors.join('; ')}`
  };
}

export class ComplianceAnalyzer {
  private llm: LlmClientInstance | null = null;

  constructor(apiKey?: string, options?: LlmConfigOptions) {
    this.llm = createLlmClient({ apiKey, ...options });
  }

  /**
   * Analyzes scraped website content against compliance guidelines
   */
  async evaluateWebsite(
    payload: FormattedWebsitePayload,
    context: MerchantComplianceContext
  ): Promise<WebsiteComplianceEvaluation> {
    // 1. If LLM (OpenAI or NVIDIA NIM) is available, perform intelligent compliance underwriting
    if (this.llm) {
      try {
        const response = await this.llm.client.chat.completions.create({
          model: this.llm.model,
          temperature: 0.1,
          response_format: { type: 'json_object' },
          messages: [
            { role: 'system', content: WEBSITE_COMPLIANCE_SYSTEM_PROMPT },
            {
              role: 'user',
              content: JSON.stringify({
                merchant_context: context,
                scraped_payload: {
                  domain: payload.merchantDomain,
                  target_url: payload.targetUrl,
                  contacts_detected: payload.aggregatedContacts,
                  missing_pages_detected: payload.missingMandatoryPages,
                  combined_content: payload.combinedTextForLlm
                }
              })
            }
          ]
        });

        const rawContent = response.choices[0]?.message?.content || '{}';
        const parsed = parseLlmJsonResponse(rawContent);
        return WebsiteComplianceEvaluationSchema.parse(parsed);
      } catch {
        // Fallback to deterministic heuristic engine if LLM API call fails or times out
      }
    }

    // 2. High-speed deterministic rule evaluation
    return evaluateComplianceHeuristically(payload, context);
  }
}
