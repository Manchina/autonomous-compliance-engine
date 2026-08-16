import net from 'node:net';

/**
 * Checks if an IPv4 address string falls into private, reserved, loopback,
 * or link-local/cloud-metadata ranges.
 */
export function isRestrictedIPv4(ip: string): boolean {
  const parts = ip.split('.').map(Number);
  if (parts.length !== 4 || parts.some((p) => isNaN(p) || p < 0 || p > 255)) {
    return true; // Invalid format treated as restricted
  }

  const [a, b, c, d] = parts;

  // 0.0.0.0/8 (Current network)
  if (a === 0) return true;

  // 10.0.0.0/8 (Private network RFC 1918)
  if (a === 10) return true;

  // 100.64.0.0/10 (Shared Address Space / CGNAT RFC 6598: 100.64.0.0 - 100.127.255.255)
  if (a === 100 && b >= 64 && b <= 127) return true;

  // 127.0.0.0/8 (Loopback RFC 1122)
  if (a === 127) return true;

  // 169.254.0.0/16 (Link-Local / AWS & Cloud Metadata RFC 3927)
  if (a === 169 && b === 254) return true;

  // 172.16.0.0/12 (Private network RFC 1918: 172.16.0.0 - 172.31.255.255)
  if (a === 172 && b >= 16 && b <= 31) return true;

  // 192.0.0.0/24 (IETF Protocol Assignments RFC 6890)
  if (a === 192 && b === 0 && c === 0) return true;

  // 192.0.2.0/24 (TEST-NET-1 RFC 5737)
  if (a === 192 && b === 0 && c === 2) return true;

  // 192.88.99.0/24 (6to4 Relay Anycast RFC 7526)
  if (a === 192 && b === 88 && c === 99) return true;

  // 192.168.0.0/16 (Private network RFC 1918)
  if (a === 192 && b === 168) return true;

  // 198.18.0.0/15 (Benchmark Testing RFC 2544: 198.18.0.0 - 198.19.255.255)
  if (a === 198 && (b === 18 || b === 19)) return true;

  // 198.51.100.0/24 (TEST-NET-2 RFC 5737)
  if (a === 198 && b === 51 && c === 100) return true;

  // 203.0.113.0/24 (TEST-NET-3 RFC 5737)
  if (a === 203 && b === 0 && c === 113) return true;

  // 224.0.0.0/4 (Multicast RFC 5771)
  if (a >= 224 && a <= 239) return true;

  // 240.0.0.0/4 (Reserved for future use RFC 1112)
  if (a >= 240) return true;

  // 255.255.255.255 (Limited Broadcast)
  if (a === 255 && b === 255 && c === 255 && d === 255) return true;

  return false;
}

/**
 * Checks if an IPv6 address string falls into loopback, private (ULA), link-local,
 * or IPv4-mapped private ranges.
 */
export function isRestrictedIPv6(ip: string): boolean {
  const normalized = ip.toLowerCase().trim();

  // Loopback ::1
  if (normalized === '::1' || normalized === '0:0:0:0:0:0:0:1') return true;

  // Unspecified ::
  if (normalized === '::' || normalized === '0:0:0:0:0:0:0:0') return true;

  // IPv4-mapped IPv6 (e.g. ::ffff:127.0.0.1 or ::ffff:7f00:1)
  if (normalized.startsWith('::ffff:') || normalized.startsWith('0:0:0:0:0:ffff:')) {
    const v4Part = normalized.substring(normalized.lastIndexOf(':') + 1);
    if (net.isIPv4(v4Part)) {
      return isRestrictedIPv4(v4Part);
    }
  }

  // Expand and check hex prefixes
  // Unique Local Addresses (fc00::/7 -> fc.. and fd..)
  if (/^f[cd][0-9a-f]{2}:/i.test(normalized) || normalized.startsWith('fc') || normalized.startsWith('fd')) {
    return true;
  }

  // Link-Local unicast (fe80::/10 -> fe8, fe9, fea, feb)
  if (/^fe[89ab][0-9a-f]:/i.test(normalized) || normalized.startsWith('fe80:')) {
    return true;
  }

  // Multicast (ff00::/8)
  if (/^ff[0-9a-f]{2}:/i.test(normalized) || normalized.startsWith('ff')) {
    return true;
  }

  // Discard-only prefix (100::/64)
  if (normalized.startsWith('100:')) {
    return true;
  }

  // Documentation prefix (2001:db8::/32)
  if (normalized.startsWith('2001:db8:') || normalized.startsWith('2001:0db8:')) {
    return true;
  }

  return false;
}

/**
 * Universal IP safety checker for both IPv4 and IPv6.
 */
export function isPrivateOrRestrictedIp(ip: string): boolean {
  const family = net.isIP(ip);
  if (family === 4) {
    return isRestrictedIPv4(ip);
  }
  if (family === 5 || family === 6) {
    return isRestrictedIPv6(ip);
  }
  return true; // Not a valid IP -> restricted/unsupported
}
