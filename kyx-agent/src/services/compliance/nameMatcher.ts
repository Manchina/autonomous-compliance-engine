import { LegalEntityMatchResult, LegalEntityMatchSchema } from './types.js';
import { LEGAL_NAME_MATCHER_SYSTEM_PROMPT } from './prompts/websiteCompliancePrompt.js';
import {
  createLlmClient,
  LlmClientInstance,
  LlmConfigOptions,
  parseLlmJsonResponse
} from './llmConfig.js';

const ABBREVIATION_MAP: Record<string, string> = {
  'pvt': 'private',
  'ltd': 'limited',
  'sol': 'solutions',
  'tech': 'technologies',
  'ent': 'enterprises',
  'intl': 'international',
  'corp': 'corporation',
  'co': 'company',
  'ind': 'industries',
  'serv': 'services',
  'sys': 'systems'
};

/**
 * Normalizes a company name by lowercasing, expanding common Indian business abbreviations,
 * and stripping punctuation.
 */
export function normalizeEntityName(name: string): string[] {
  if (!name) return [];

  const cleaned = name
    .toLowerCase()
    .replace(/[.,\/#!$%\^&\*;:{}=\-_`~()]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();

  const tokens = cleaned.split(' ').filter(Boolean);
  return tokens.map((t) => ABBREVIATION_MAP[t] || t);
}

/**
 * Computes token Jaccard similarity and token overlap between two entity names.
 */
export function computeTokenOverlap(nameA: string, nameB: string): number {
  const tokensA = new Set(normalizeEntityName(nameA));
  const tokensB = new Set(normalizeEntityName(nameB));

  if (tokensA.size === 0 || tokensB.size === 0) return 0;

  let intersectionCount = 0;
  for (const t of tokensA) {
    if (tokensB.has(t)) {
      intersectionCount++;
    }
  }

  const unionCount = new Set([...tokensA, ...tokensB]).size;
  return unionCount === 0 ? 0 : intersectionCount / unionCount;
}

/**
 * Fast deterministic rule-based matcher for legal entity names
 */
export function matchLegalNamesDeterministically(
  panName: string,
  gstName: string,
  bankName: string
): LegalEntityMatchResult {
  const scorePanGst = computeTokenOverlap(panName, gstName);
  const scorePanBank = computeTokenOverlap(panName, bankName);
  const scoreGstBank = computeTokenOverlap(gstName, bankName);

  const avgConfidence = (scorePanGst + scorePanBank + scoreGstBank) / 3;

  // Detect entity type based on keywords
  const combined = `${panName} ${gstName} ${bankName}`.toLowerCase();
  let entityType: 'company' | 'proprietorship' | 'partnership' | 'individual' = 'company';

  if (combined.includes('private limited') || combined.includes('pvt ltd') || combined.includes('llp')) {
    entityType = 'company';
  } else if (combined.includes('enterprise') || combined.includes('traders') || combined.includes('store')) {
    entityType = 'proprietorship';
  } else if (combined.includes('partners') || combined.includes('associates')) {
    entityType = 'partnership';
  } else if (!combined.includes('ltd') && !combined.includes('solutions')) {
    entityType = 'individual';
  }

  if (avgConfidence >= 0.7) {
    return {
      is_exact_or_fuzzy_match: true,
      match_confidence: Number(Math.min(1, avgConfidence + 0.2).toFixed(2)),
      entity_type: entityType,
      discrepancy_explanation: 'Names match with standard corporate abbreviation variations.',
      requires_human_override: false
    };
  }

  if (avgConfidence >= 0.45) {
    return {
      is_exact_or_fuzzy_match: true,
      match_confidence: Number(avgConfidence.toFixed(2)),
      entity_type: entityType,
      discrepancy_explanation: 'Partial token overlap across names. Acceptable under fuzzy threshold.',
      requires_human_override: false
    };
  }

  return {
    is_exact_or_fuzzy_match: false,
    match_confidence: Number(avgConfidence.toFixed(2)),
    entity_type: entityType,
    discrepancy_explanation: `Significant divergence between PAN (${panName}), GST (${gstName}), and Bank Name (${bankName}).`,
    requires_human_override: true
  };
}

export class LegalNameMatcher {
  private llm: LlmClientInstance | null = null;

  constructor(apiKey?: string, options?: LlmConfigOptions) {
    this.llm = createLlmClient({ apiKey, ...options });
  }

  async verifyNames(
    panName: string,
    gstName: string,
    bankName: string
  ): Promise<LegalEntityMatchResult> {
    // 1. Fast deterministic check
    const fastResult = matchLegalNamesDeterministically(panName, gstName, bankName);

    // If highly confident or no LLM client available, return fast match immediately
    if (fastResult.match_confidence >= 0.85 || !this.llm) {
      return fastResult;
    }

    // 2. LLM Disambiguation for borderline cases
    try {
      const response = await this.llm.client.chat.completions.create({
        model: this.llm.model,
        temperature: 0.1,
        response_format: { type: 'json_object' },
        messages: [
          { role: 'system', content: LEGAL_NAME_MATCHER_SYSTEM_PROMPT },
          {
            role: 'user',
            content: JSON.stringify({
              pan_name: panName,
              gst_name: gstName,
              bank_name: bankName
            })
          }
        ]
      });

      const rawContent = response.choices[0]?.message?.content || '{}';
      const parsed = parseLlmJsonResponse(rawContent);
      return LegalEntityMatchSchema.parse(parsed);
    } catch {
      // Fallback to deterministic evaluation if LLM fails
      return fastResult;
    }
  }
}
