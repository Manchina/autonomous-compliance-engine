import dns from 'node:dns';
import net from 'node:net';
import { SanitizedUrlResult } from './types.js';
import { isPrivateOrRestrictedIp } from './ipValidator.js';

/**
 * Stage 1: Synchronous Syntax & Protocol Sanitizer
 * Verifies URL format, scheme (http/https), syntax, and direct IP literal safety.
 */
export function sanitizeUrlSyntax(
  rawUrl: string,
  allowLocalhost: boolean = false
): SanitizedUrlResult {
  if (!rawUrl || typeof rawUrl !== 'string') {
    return { isValid: false, failureReason: 'URL cannot be empty' };
  }

  let trimmed = rawUrl.trim();

  // Prepend https:// if protocol is omitted
  if (!/^[a-zA-Z][a-zA-Z0-9+.-]*:\/\//i.test(trimmed)) {
    trimmed = `https://${trimmed}`;
  }

  let parsed: URL;
  try {
    parsed = new URL(trimmed);
  } catch {
    return { isValid: false, failureReason: 'Malformed URL structure' };
  }

  // Enforce http / https protocols only
  if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
    return {
      isValid: false,
      failureReason: `Unsupported protocol: ${parsed.protocol}. Only HTTP and HTTPS are permitted.`
    };
  }

  const hostname = parsed.hostname.toLowerCase();

  // Basic hostname structure check
  if (!hostname || hostname.includes('..') || hostname.length > 253) {
    return { isValid: false, failureReason: 'Invalid hostname syntax' };
  }

  const isLocalhost =
    hostname === 'localhost' ||
    hostname === '127.0.0.1' ||
    hostname === '::1' ||
    hostname === '[::1]' ||
    hostname.endsWith('.localhost');

  if (isLocalhost) {
    if (allowLocalhost) {
      const cleanLocalPath = parsed.pathname === '/' ? '' : parsed.pathname.replace(/\/+$/, '');
      return {
        isValid: true,
        sanitizedUrl: `${parsed.protocol}//${parsed.host}${cleanLocalPath}${parsed.search}`,
        domain: parsed.host,
        protocol: parsed.protocol.replace(':', '')
      };
    }
    return {
      isValid: false,
      failureReason: 'Localhost and loopback destinations are restricted in production.'
    };
  }

  // If hostname is directly an IP literal (IPv4 or [IPv6]), test against restricted CIDRs immediately
  const rawHostWithoutBrackets = hostname.replace(/^\[|\]$/g, '');
  if (net.isIP(rawHostWithoutBrackets)) {
    if (isPrivateOrRestrictedIp(rawHostWithoutBrackets)) {
      if (allowLocalhost) {
        const cleanLocalPath = parsed.pathname === '/' ? '' : parsed.pathname.replace(/\/+$/, '');
        return {
          isValid: true,
          sanitizedUrl: `${parsed.protocol}//${parsed.host}${cleanLocalPath}${parsed.search}`,
          domain: parsed.host,
          protocol: parsed.protocol.replace(':', '')
        };
      }
      return {
        isValid: false,
        failureReason: `Target IP literal belongs to restricted address space: ${hostname}`
      };
    }
  }

  // Strip fragment and trailing slash normalization
  const cleanPath = parsed.pathname === '/' ? '' : parsed.pathname.replace(/\/+$/, '');
  const sanitizedUrl = `${parsed.protocol}//${parsed.host}${cleanPath}${parsed.search}`;

  return {
    isValid: true,
    sanitizedUrl,
    domain: parsed.host,
    protocol: parsed.protocol.replace(':', '')
  };
}

/**
 * Stage 2: Asynchronous DNS Resolution & IP Inspection
 * Resolves all A and AAAA records for the hostname and rejects hostnames
 * that resolve to internal/private/link-local/cloud metadata IPs (SSRF & DNS Rebinding mitigation).
 */
export async function validateUrlWithDns(
  rawUrl: string,
  allowLocalhost: boolean = false
): Promise<SanitizedUrlResult> {
  const syntaxResult = sanitizeUrlSyntax(rawUrl, allowLocalhost);
  if (!syntaxResult.isValid || !syntaxResult.sanitizedUrl) {
    return syntaxResult;
  }

  const parsed = new URL(syntaxResult.sanitizedUrl);
  const hostname = parsed.hostname.toLowerCase();

  const isLocalhost =
    hostname === 'localhost' ||
    hostname === '127.0.0.1' ||
    hostname === '::1' ||
    hostname === '[::1]' ||
    hostname.endsWith('.localhost');

  if (isLocalhost && allowLocalhost) {
    return syntaxResult;
  }

  const rawHostWithoutBrackets = hostname.replace(/^\[|\]$/g, '');

  // If already an IP, we verified it in syntax phase
  if (net.isIP(rawHostWithoutBrackets)) {
    return syntaxResult;
  }

  try {
    // Resolve all IPv4 and IPv6 records
    const lookupResults = await dns.promises.lookup(hostname, { all: true, verbatim: true });
    if (!lookupResults || lookupResults.length === 0) {
      return {
        isValid: false,
        failureReason: `DNS resolution returned no records for hostname: ${hostname}`
      };
    }

    for (const record of lookupResults) {
      if (isPrivateOrRestrictedIp(record.address)) {
        if (allowLocalhost) {
          return syntaxResult;
        }
        return {
          isValid: false,
          failureReason: `Hostname '${hostname}' resolved to restricted IP address: ${record.address}`
        };
      }
    }

    return syntaxResult;
  } catch (err: any) {
    return {
      isValid: false,
      failureReason: `DNS lookup failed for hostname '${hostname}': ${err.message || 'Domain unresolvable'}`
    };
  }
}

/**
 * Synchronous backward-compatible helper for syntax inspection
 */
export function sanitizeAndValidateUrl(
  rawUrl: string,
  allowLocalhost: boolean = false
): SanitizedUrlResult {
  return sanitizeUrlSyntax(rawUrl, allowLocalhost);
}

/**
 * Resolves a relative or absolute href against a base merchant origin.
 */
export function resolveTargetUrl(href: string, baseOrigin: string): string | null {
  if (!href || href.startsWith('javascript:') || href.startsWith('mailto:') || href.startsWith('tel:')) {
    return null;
  }

  try {
    const resolved = new URL(href, baseOrigin);
    // Strip hash fragment
    resolved.hash = '';
    return resolved.href;
  } catch {
    return null;
  }
}
