import http from 'node:http';
import https from 'node:https';
import dns from 'node:dns';
import net from 'node:net';
import axios, { AxiosInstance, AxiosRequestConfig, AxiosResponse } from 'axios';
import { HttpClientConfig } from './types.js';
import { isPrivateOrRestrictedIp } from './ipValidator.js';
import { sanitizeUrlSyntax } from './urlSanitizer.js';

export const BROWSER_USER_AGENTS = [
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36',
  'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36',
  'Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36'
];

export const DEFAULT_HEADERS = {
  'Accept': 'text/html,application/xhtml+xml,application/xml;q=0.9,image/avif,image/webp,*/*;q=0.8',
  'Accept-Language': 'en-US,en;q=0.9,hi;q=0.8',
  'Accept-Encoding': 'gzip, deflate',
  'Sec-Ch-Ua': '"Chromium";v="124", "Google Chrome";v="124"',
  'Sec-Ch-Ua-Mobile': '?0',
  'Sec-Ch-Ua-Platform': '"Windows"',
  'Sec-Fetch-Dest': 'document',
  'Sec-Fetch-Mode': 'navigate',
  'Sec-Fetch-Site': 'none',
  'Sec-Fetch-User': '?1',
  'Upgrade-Insecure-Requests': '1',
  'Cache-Control': 'no-cache',
  'Pragma': 'no-cache'
};

/**
 * Creates an SSRF-safe DNS lookup function for Node http/https Agents.
 * Validates the resolved IP at socket creation time to eliminate DNS Rebinding TOCTOU race conditions.
 */
function createSafeLookup(allowLocalhost: boolean = false) {
  return (
    hostname: string,
    options: dns.LookupOptions,
    callback: (err: NodeJS.ErrnoException | null, address: string | dns.LookupAddress[], family: number) => void
  ) => {
    const isLocalhost =
      hostname === 'localhost' ||
      hostname === '127.0.0.1' ||
      hostname === '::1' ||
      hostname === '[::1]' ||
      hostname.endsWith('.localhost');

    if (isLocalhost && allowLocalhost) {
      dns.lookup(hostname, options, callback);
      return;
    }

    dns.lookup(hostname, { ...options, all: true } as any, (err, addresses: any) => {
      if (err) {
        return callback(err, '', 4);
      }

      const records: dns.LookupAddress[] = Array.isArray(addresses)
        ? addresses
        : [{ address: addresses, family: 4 }];

      for (const rec of records) {
        if (isPrivateOrRestrictedIp(rec.address)) {
          if (!allowLocalhost) {
            const ssrfError: any = new Error(
              `SSRF Blocked: Hostname '${hostname}' attempted connection to restricted IP: ${rec.address}`
            );
            ssrfError.code = 'ERR_SSRF_BLOCKED';
            return callback(ssrfError, '', rec.family);
          }
        }
      }

      if (options && (options as any).all) {
        callback(null, records, 0);
      } else {
        const first = records[0];
        callback(null, first.address, first.family);
      }
    });
  };
}

export class DomainRateLimiter {
  private activeCounts = new Map<string, number>();
  private waitQueues = new Map<string, (() => void)[]>();
  private maxConcurrency: number;

  constructor(maxConcurrency: number = 3) {
    this.maxConcurrency = maxConcurrency;
  }

  async acquire(domain: string): Promise<void> {
    const current = this.activeCounts.get(domain) || 0;
    if (current < this.maxConcurrency) {
      this.activeCounts.set(domain, current + 1);
      return;
    }

    return new Promise((resolve) => {
      const queue = this.waitQueues.get(domain) || [];
      queue.push(resolve);
      this.waitQueues.set(domain, queue);
    });
  }

  release(domain: string): void {
    const queue = this.waitQueues.get(domain);
    if (queue && queue.length > 0) {
      const next = queue.shift()!;
      next();
    } else {
      const current = this.activeCounts.get(domain) || 1;
      this.activeCounts.set(domain, Math.max(0, current - 1));
    }
  }
}

export class ScraperHttpClient {
  private client: AxiosInstance;
  private limiter: DomainRateLimiter;
  private timeoutMs: number;
  private allowLocalhost: boolean;

  constructor(config: HttpClientConfig & { allowLocalhost?: boolean } = {}) {
    this.timeoutMs = config.timeoutMs || 8000;
    this.allowLocalhost = config.allowLocalhost || false;
    this.limiter = new DomainRateLimiter(config.concurrencyLimit || 3);

    const safeLookup = createSafeLookup(this.allowLocalhost);

    const httpAgent = new http.Agent({
      keepAlive: true,
      lookup: safeLookup as any
    });

    const httpsAgent = new https.Agent({
      keepAlive: true,
      lookup: safeLookup as any
    });

    this.client = axios.create({
      timeout: this.timeoutMs,
      maxRedirects: 5,
      validateStatus: (status) => status >= 200 && status < 400,
      httpAgent,
      httpsAgent,
      headers: {
        ...DEFAULT_HEADERS,
        'User-Agent': config.userAgent || BROWSER_USER_AGENTS[0]
      },
      beforeRedirect: (options, responseDetails) => {
        // Inspect redirect location header for SSRF targets
        const redirectUrl = responseDetails.headers?.location;
        if (redirectUrl) {
          const validated = sanitizeUrlSyntax(redirectUrl, this.allowLocalhost);
          if (!validated.isValid) {
            throw new Error(`SSRF Redirect Blocked: Target redirect location '${redirectUrl}' is restricted.`);
          }
        }
      }
    });
  }

  async get(url: string, config?: AxiosRequestConfig): Promise<AxiosResponse<string>> {
    // Preflight syntax and IP literal check
    const preflight = sanitizeUrlSyntax(url, this.allowLocalhost);
    if (!preflight.isValid) {
      throw new Error(`Security Violation: ${preflight.failureReason || 'Restricted target URL'}`);
    }

    let domain = 'unknown';
    try {
      domain = new URL(preflight.sanitizedUrl || url).hostname;
    } catch {
      // ignore
    }

    await this.limiter.acquire(domain);
    const startTime = Date.now();

    try {
      const response = await this.client.get<string>(preflight.sanitizedUrl || url, {
        ...config,
        responseType: 'text',
        headers: {
          ...this.client.defaults.headers.common,
          ...config?.headers
        }
      });
      return response;
    } catch (error: any) {
      const duration = Date.now() - startTime;
      if (error.code === 'ERR_SSRF_BLOCKED' || error.message?.includes('Security Violation') || error.message?.includes('SSRF')) {
        throw new Error(`Security Violation: ${error.message}`);
      }
      if (error.code === 'ECONNABORTED' || error.message?.includes('timeout')) {
        throw new Error(`Request to ${url} timed out after ${duration}ms (limit: ${this.timeoutMs}ms)`);
      }
      if (error.response) {
        throw new Error(`HTTP ${error.response.status} received from ${url}: ${error.response.statusText}`);
      }
      throw new Error(`Network error accessing ${url}: ${error.message || 'Connection failed'}`);
    } finally {
      this.limiter.release(domain);
    }
  }
}
