import ipaddr from 'ipaddr.js';

export class BlockedError extends Error {
  readonly code = 'BLOCKED';
  constructor(message: string) {
    super(message);
    this.name = 'BlockedError';
  }
}

/** Ranges that are never allowed, even with ALLOW_PRIVATE_TARGETS (cloud metadata lives here). */
const ALWAYS_BLOCKED_RANGES = new Set(['linkLocal', 'unspecified', 'multicast', 'broadcast']);
/** Ranges that are allowed only when private targets are explicitly enabled for local testing. */
const PRIVATE_RANGES = new Set(['loopback', 'private', 'uniqueLocal', 'carrierGradeNat']);

const BLOCKED_HOSTNAMES = [/^localhost$/i, /\.localhost$/i, /^metadata\.google\.internal$/i, /\.internal$/i, /^metadata$/i];
const LOCAL_HOSTNAMES = [/^localhost$/i, /\.localhost$/i];

/** Well-known metadata endpoints that are blocked regardless of settings. */
const METADATA_ADDRESSES = new Set(['169.254.169.254', '169.254.170.2', 'fd00:ec2::254', '100.100.100.200']);

export interface SsrfPolicy {
  allowPrivate: boolean;
}

/** Throws BlockedError if this IP address may not be contacted. */
export function assertAllowedAddress(address: string, policy: SsrfPolicy): void {
  let parsed: ipaddr.IPv4 | ipaddr.IPv6;
  try {
    // process() converts IPv4-mapped IPv6 (::ffff:1.2.3.4) to plain IPv4.
    parsed = ipaddr.process(address);
  } catch {
    throw new BlockedError(`Invalid IP address "${address}".`);
  }
  // NAT64 (64:ff9b::/96) embeds an IPv4 address; check the embedded one.
  if (parsed.kind() === 'ipv6') {
    const v6 = parsed as ipaddr.IPv6;
    if (v6.match(ipaddr.parseCIDR('64:ff9b::/96'))) {
      const b = v6.toByteArray().slice(12);
      return assertAllowedAddress(b.join('.'), policy);
    }
  }
  const normalized = parsed.toNormalizedString();
  if (METADATA_ADDRESSES.has(normalized) || METADATA_ADDRESSES.has(parsed.toString())) {
    throw new BlockedError(`Address ${address} is a cloud metadata endpoint and is always blocked.`);
  }
  const range = parsed.range();
  if (range === 'unicast') return;
  if (ALWAYS_BLOCKED_RANGES.has(range)) {
    throw new BlockedError(`Address ${address} (${range}) is not allowed.`);
  }
  if (PRIVATE_RANGES.has(range)) {
    if (policy.allowPrivate) return;
    throw new BlockedError(
      `Address ${address} is a ${range} address. Private and local networks are blocked (set ALLOW_PRIVATE_TARGETS=true for local testing).`,
    );
  }
  // reserved, documentation, 6to4, teredo, benchmarking, etc.
  throw new BlockedError(`Address ${address} (${range}) is not a public address.`);
}

/** Validates the URL shape and host name (before DNS). Throws BlockedError. */
export function assertAllowedUrl(raw: string | URL, policy: SsrfPolicy): URL {
  let url: URL;
  try {
    url = typeof raw === 'string' ? new URL(raw) : raw;
  } catch {
    throw new BlockedError('That is not a valid URL.');
  }
  if (url.protocol !== 'http:' && url.protocol !== 'https:') {
    throw new BlockedError(`Only http and https URLs are allowed (got ${url.protocol.replace(':', '')}).`);
  }
  if (url.username || url.password) {
    throw new BlockedError('URLs with embedded credentials are not allowed.');
  }
  const host = url.hostname.replace(/^\[|\]$/g, '');
  if (!host) throw new BlockedError('The URL has no host name.');
  if (ipaddr.isValid(host)) {
    assertAllowedAddress(host, policy);
    return url;
  }
  const isLocalName = LOCAL_HOSTNAMES.some((r) => r.test(host));
  if (isLocalName && policy.allowPrivate) return url;
  if (BLOCKED_HOSTNAMES.some((r) => r.test(host))) {
    throw new BlockedError(`The host "${host}" is an internal name and is blocked.`);
  }
  // Reject numeric-looking hosts that WHATWG URL did not normalise to an IP (defence in depth).
  if (/^[0-9.]+$/.test(host) || /^0x/i.test(host)) {
    throw new BlockedError(`The host "${host}" is not a valid public host name.`);
  }
  if (!host.includes('.')) {
    if (policy.allowPrivate) return url;
    throw new BlockedError(`The host "${host}" is not a fully qualified public domain.`);
  }
  return url;
}
