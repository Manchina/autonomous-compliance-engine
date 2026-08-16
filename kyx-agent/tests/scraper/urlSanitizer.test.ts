import { describe, it, expect } from 'vitest';
import {
  sanitizeUrlSyntax,
  validateUrlWithDns,
  sanitizeAndValidateUrl,
  resolveTargetUrl
} from '../../src/services/scraper/urlSanitizer.js';
import { isPrivateOrRestrictedIp } from '../../src/services/scraper/ipValidator.js';
import { DomainRateLimiter, ScraperHttpClient } from '../../src/services/scraper/httpClient.js';

describe('Comprehensive IPv4 and IPv6 SSRF Validator', () => {
  it('should block IPv4 loopback and private subnets', () => {
    expect(isPrivateOrRestrictedIp('127.0.0.1')).toBe(true);
    expect(isPrivateOrRestrictedIp('127.1.2.3')).toBe(true);
    expect(isPrivateOrRestrictedIp('10.0.1.25')).toBe(true);
    expect(isPrivateOrRestrictedIp('192.168.1.1')).toBe(true);
    expect(isPrivateOrRestrictedIp('172.16.0.1')).toBe(true);
    expect(isPrivateOrRestrictedIp('172.31.255.254')).toBe(true);
    expect(isPrivateOrRestrictedIp('169.254.169.254')).toBe(true); // AWS Metadata
    expect(isPrivateOrRestrictedIp('0.0.0.0')).toBe(true);
    expect(isPrivateOrRestrictedIp('100.64.0.1')).toBe(true); // CGNAT
    expect(isPrivateOrRestrictedIp('255.255.255.255')).toBe(true);
  });

  it('should allow valid public IPv4 addresses', () => {
    expect(isPrivateOrRestrictedIp('8.8.8.8')).toBe(false);
    expect(isPrivateOrRestrictedIp('1.1.1.1')).toBe(false);
    expect(isPrivateOrRestrictedIp('142.250.190.46')).toBe(false); // Google
  });

  it('should block IPv6 loopback, ULA, link-local, and IPv4-mapped private addresses', () => {
    expect(isPrivateOrRestrictedIp('::1')).toBe(true);
    expect(isPrivateOrRestrictedIp('0:0:0:0:0:0:0:1')).toBe(true);
    expect(isPrivateOrRestrictedIp('::')).toBe(true);
    expect(isPrivateOrRestrictedIp('fe80::1')).toBe(true); // Link-local
    expect(isPrivateOrRestrictedIp('fc00::1')).toBe(true); // Unique Local
    expect(isPrivateOrRestrictedIp('fd12:3456:789a::1')).toBe(true); // Unique Local
    expect(isPrivateOrRestrictedIp('::ffff:127.0.0.1')).toBe(true); // IPv4-mapped loopback
    expect(isPrivateOrRestrictedIp('::ffff:169.254.169.254')).toBe(true); // IPv4-mapped metadata
    expect(isPrivateOrRestrictedIp('::ffff:10.0.0.1')).toBe(true); // IPv4-mapped private
  });

  it('should allow valid public IPv6 addresses', () => {
    expect(isPrivateOrRestrictedIp('2606:4700:4700::1111')).toBe(false); // Cloudflare IPv6
    expect(isPrivateOrRestrictedIp('2001:4860:4860::8888')).toBe(false); // Google IPv6
  });
});

describe('Scraper URL Sanitizer & Security Tests', () => {
  it('should normalize and accept valid public https URLs', () => {
    const res = sanitizeUrlSyntax('https://bharatkart.in/products');
    expect(res.isValid).toBe(true);
    expect(res.sanitizedUrl).toBe('https://bharatkart.in/products');
    expect(res.domain).toBe('bharatkart.in');
    expect(res.protocol).toBe('https');
  });

  it('should prepend https:// if protocol is omitted', () => {
    const res = sanitizeUrlSyntax('razorpay.com/docs');
    expect(res.isValid).toBe(true);
    expect(res.sanitizedUrl).toBe('https://razorpay.com/docs');
    expect(res.domain).toBe('razorpay.com');
  });

  it('should strip trailing slashes for clean comparison', () => {
    const res = sanitizeUrlSyntax('https://example.com/');
    expect(res.isValid).toBe(true);
    expect(res.sanitizedUrl).toBe('https://example.com');
  });

  it('should block unsupported protocols like ftp or file', () => {
    const ftpRes = sanitizeUrlSyntax('ftp://example.com/file');
    expect(ftpRes.isValid).toBe(false);
    expect(ftpRes.failureReason).toContain('Unsupported protocol');

    const fileRes = sanitizeUrlSyntax('file:///etc/passwd');
    expect(fileRes.isValid).toBe(false);
    expect(fileRes.failureReason).toContain('Unsupported protocol');
  });

  it('should block direct IP literals in private address spaces', () => {
    const res127 = sanitizeUrlSyntax('http://127.0.0.1:8080');
    expect(res127.isValid).toBe(false);

    const resMeta = sanitizeUrlSyntax('http://169.254.169.254');
    expect(resMeta.isValid).toBe(false);

    const resIpv6 = sanitizeUrlSyntax('http://[::1]:8080');
    expect(resIpv6.isValid).toBe(false);
  });

  it('should allow localhost only when allowLocalhost is explicitly enabled', () => {
    const resBlocked = sanitizeUrlSyntax('http://localhost:3002/store-1', false);
    expect(resBlocked.isValid).toBe(false);

    const resAllowed = sanitizeUrlSyntax('http://localhost:3002/store-1', true);
    expect(resAllowed.isValid).toBe(true);
    expect(resAllowed.sanitizedUrl).toBe('http://localhost:3002/store-1');
  });

  it('should properly resolve relative links and strip fragments', () => {
    const base = 'https://merchant.in/home';
    expect(resolveTargetUrl('/privacy-policy', base)).toBe('https://merchant.in/privacy-policy');
    expect(resolveTargetUrl('terms#section2', base)).toBe('https://merchant.in/terms');
    expect(resolveTargetUrl('https://other.com/about', base)).toBe('https://other.com/about');
    expect(resolveTargetUrl('javascript:void(0)', base)).toBeNull();
    expect(resolveTargetUrl('mailto:support@merchant.in', base)).toBeNull();
  });
});

describe('Asynchronous DNS Resolution & Rebinding Protection', () => {
  it('should resolve and reject localhost via DNS when not allowed', async () => {
    const res = await validateUrlWithDns('http://localhost/test', false);
    expect(res.isValid).toBe(false);
  });

  it('should allow valid public domains resolving to public IPs', async () => {
    const res = await validateUrlWithDns('https://one.one.one.one', false);
    expect(res.isValid).toBe(true);
  });
});

describe('SSRF-Hardened HttpClient Socket & Agent Level Checks', () => {
  it('should block HTTP connection to restricted IP at socket level', async () => {
    const client = new ScraperHttpClient({ allowLocalhost: false });
    await expect(client.get('http://127.0.0.1:9999')).rejects.toThrow(/Security Violation|SSRF/i);
  });

  it('should enforce concurrency throttling in DomainRateLimiter', async () => {
    const limiter = new DomainRateLimiter(2);
    let active = 0;
    let maxObserved = 0;

    const task = async () => {
      await limiter.acquire('example.com');
      active++;
      maxObserved = Math.max(maxObserved, active);
      await new Promise((r) => setTimeout(r, 20));
      active--;
      limiter.release('example.com');
    };

    await Promise.all([task(), task(), task(), task()]);
    expect(maxObserved).toBeLessThanOrEqual(2);
  });
});
