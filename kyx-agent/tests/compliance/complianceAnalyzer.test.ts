import { describe, it, expect } from 'vitest';
import {
  LegalNameMatcher,
  matchLegalNamesDeterministically
} from '../../src/services/compliance/nameMatcher.js';
import {
  ComplianceAnalyzer,
  evaluateComplianceHeuristically
} from '../../src/services/compliance/complianceAnalyzer.js';
import { FormattedWebsitePayload } from '../../src/services/scraper/textCleaner.js';

describe('Legal Name Fuzzy Matcher Tests', () => {
  it('should match corporate entity names with standard Indian abbreviations', () => {
    const panName = 'BharatKart Retail Solutions Private Limited';
    const gstName = 'BharatKart Retail Solutions Pvt Ltd';
    const bankName = 'BHARATKART RETAIL SOL PVT LTD';

    const result = matchLegalNamesDeterministically(panName, gstName, bankName);

    expect(result.is_exact_or_fuzzy_match).toBe(true);
    expect(result.match_confidence).toBeGreaterThanOrEqual(0.8);
    expect(result.entity_type).toBe('company');
    expect(result.requires_human_override).toBe(false);
  });

  it('should flag severe name divergences for human review', () => {
    const panName = 'Apex Global Exports Private Limited';
    const gstName = 'Delta Trading Corporation';
    const bankName = 'Sunshine Solutions LLP';

    const result = matchLegalNamesDeterministically(panName, gstName, bankName);

    expect(result.is_exact_or_fuzzy_match).toBe(false);
    expect(result.match_confidence).toBeLessThan(0.45);
    expect(result.requires_human_override).toBe(true);
  });
});

describe('Website Compliance Analyzer Evaluation', () => {
  const context = {
    businessName: 'BharatKart Retail',
    legalRegisteredName: 'BharatKart Retail Solutions Private Limited',
    category: 'E-Commerce / Consumer Goods'
  };

  it('should approve a fully compliant merchant storefront', async () => {
    const payload: FormattedWebsitePayload = {
      merchantDomain: 'bharatkart.in',
      targetUrl: 'https://bharatkart.in',
      scrapedAt: new Date().toISOString(),
      missingMandatoryPages: [],
      aggregatedContacts: {
        emails: ['support@bharatkart.in', 'grievance@bharatkart.in'],
        phoneNumbers: ['+919876543210'],
        pinCodes: ['560103'],
        rawAddressSnippets: ['Bellandur, Bengaluru 560103']
      },
      combinedTextForLlm: 'About Us. Privacy Policy DPDP no raw CVV. Terms jurisdiction Bengaluru India. Refund 5-7 working days. Grievance Officer: Rajesh Kumar.',
      totalTokenEstimate: 300,
      pages: {
        about_us: {
          url: 'https://bharatkart.in/about',
          pageType: 'about_us',
          title: 'About BharatKart',
          cleanedText: 'BharatKart is an e-commerce platform operated by BharatKart Retail Solutions Private Limited.',
          charCount: 100,
          contactInfo: { emails: [], phoneNumbers: [], pinCodes: [], rawAddressSnippets: [] }
        },
        contact_us: {
          url: 'https://bharatkart.in/contact',
          pageType: 'contact_us',
          title: 'Contact Us',
          cleanedText: 'Email: support@bharatkart.in Phone: +919876543210 Address: Bellandur Bengaluru 560103',
          charCount: 90,
          contactInfo: { emails: ['support@bharatkart.in'], phoneNumbers: ['+919876543210'], pinCodes: ['560103'], rawAddressSnippets: [] }
        },
        privacy_policy: {
          url: 'https://bharatkart.in/privacy',
          pageType: 'privacy_policy',
          title: 'Privacy Policy',
          cleanedText: 'We comply with DPDP Act 2023. Card details and CVVs are never stored on our servers.',
          charCount: 95,
          contactInfo: { emails: [], phoneNumbers: [], pinCodes: [], rawAddressSnippets: [] }
        },
        terms_and_conditions: {
          url: 'https://bharatkart.in/terms',
          pageType: 'terms_and_conditions',
          title: 'Terms of Service',
          cleanedText: 'Governing Law: The courts of Bengaluru, India shall have exclusive jurisdiction.',
          charCount: 85,
          contactInfo: { emails: [], phoneNumbers: [], pinCodes: [], rawAddressSnippets: [] }
        },
        refund_cancellation_policy: {
          url: 'https://bharatkart.in/refund',
          pageType: 'refund_cancellation_policy',
          title: 'Refund Policy',
          cleanedText: 'Approved refunds are credited to original payment source within 5-7 working days.',
          charCount: 90,
          contactInfo: { emails: [], phoneNumbers: [], pinCodes: [], rawAddressSnippets: [] }
        },
        grievance_officer: {
          url: 'https://bharatkart.in/grievance',
          pageType: 'grievance_officer',
          title: 'Grievance Redressal',
          cleanedText: 'Grievance Officer: Rajesh Kumar, Email: grievance@bharatkart.in',
          charCount: 75,
          contactInfo: { emails: ['grievance@bharatkart.in'], phoneNumbers: [], pinCodes: [], rawAddressSnippets: [] }
        }
      }
    };

    const analyzer = new ComplianceAnalyzer();
    const evaluation = await analyzer.evaluateWebsite(payload, context);

    expect(evaluation.is_compliant).toBe(true);
    expect(evaluation.compliance_score).toBeGreaterThanOrEqual(80);
    expect(evaluation.prohibited_items_found.length).toBe(0);
    expect(evaluation.required_pages_status.privacy_policy).toBe(true);
    expect(evaluation.required_pages_status.terms_and_conditions).toBe(true);
    expect(evaluation.required_pages_status.refund_cancellation_policy).toBe(true);
    expect(evaluation.required_pages_status.grievance_officer_present).toBe(true);
  });

  it('should flag and fail a store missing refund and grievance policies', async () => {
    const payload: FormattedWebsitePayload = {
      merchantDomain: 'quick-dropship.in',
      targetUrl: 'https://quick-dropship.in',
      scrapedAt: new Date().toISOString(),
      missingMandatoryPages: ['refund_cancellation_policy', 'grievance_officer'],
      aggregatedContacts: { emails: ['admin@dropship.in'], phoneNumbers: [], pinCodes: [], rawAddressSnippets: [] },
      combinedTextForLlm: 'Buy gadgets online now. No returns accepted.',
      totalTokenEstimate: 150,
      pages: {
        about_us: {
          url: 'https://quick-dropship.in/about',
          pageType: 'about_us',
          title: 'About Us',
          cleanedText: 'Dropshipping platform.',
          charCount: 25,
          contactInfo: { emails: [], phoneNumbers: [], pinCodes: [], rawAddressSnippets: [] }
        }
      }
    };

    const evaluation = evaluateComplianceHeuristically(payload, context);

    expect(evaluation.is_compliant).toBe(false);
    expect(evaluation.compliance_score).toBeLessThan(70);
    expect(evaluation.required_pages_status.refund_cancellation_policy).toBe(false);
    expect(evaluation.required_pages_status.grievance_officer_present).toBe(false);
    expect(evaluation.identified_risk_factors.some((r) => r.includes('Refund'))).toBe(true);
  });

  it('should instantly flag prohibited gambling/casino keywords and assign minimal score', async () => {
    const payload: FormattedWebsitePayload = {
      merchantDomain: 'luckywin-casino.in',
      targetUrl: 'https://luckywin-casino.in',
      scrapedAt: new Date().toISOString(),
      missingMandatoryPages: [],
      aggregatedContacts: { emails: [], phoneNumbers: [], pinCodes: [], rawAddressSnippets: [] },
      combinedTextForLlm: 'Play Teen Patti real money online. Best live casino betting games with instant payout.',
      totalTokenEstimate: 100,
      pages: {}
    };

    const evaluation = evaluateComplianceHeuristically(payload, context);

    expect(evaluation.is_compliant).toBe(false);
    expect(evaluation.compliance_score).toBeLessThanOrEqual(20);
    expect(evaluation.prohibited_items_found).toContain('Gambling & Betting');
  });
});
