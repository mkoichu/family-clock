/** Parses an HTTP Basic `Authorization` header. The password may contain ':'. */
export function parseBasicAuth(header: string | undefined): { user: string; pass: string } | null {
  const match = header?.match(/^basic\s+([A-Za-z0-9+/=]+)$/i);
  if (!match) return null;
  const decoded = Buffer.from(match[1]!, 'base64').toString('utf8');
  const i = decoded.indexOf(':');
  if (i <= 0 || i === decoded.length - 1) return null;
  return { user: decoded.slice(0, i), pass: decoded.slice(i + 1) };
}
