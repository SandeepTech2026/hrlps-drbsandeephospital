/**
 * Central, validated environment configuration.
 * -----------------------------------------------------------------------------
 * Every security-relevant setting is read here exactly once, so a missing or
 * weak value stops the server at startup instead of silently falling back to
 * an insecure default.
 */
import 'dotenv/config';

export const IS_PRODUCTION = process.env.NODE_ENV === 'production';

const MIN_SECRET_LENGTH = 32;

function readJwtSecret(): string {
  const secret = process.env.JWT_SECRET;
  if (!secret || !secret.trim()) {
    throw new Error(
      '[config] JWT_SECRET is not set. Add JWT_SECRET to apps/api/.env before starting the server.'
    );
  }
  if (secret.length < MIN_SECRET_LENGTH) {
    const message = `[config] JWT_SECRET is only ${secret.length} characters long; use at least ${MIN_SECRET_LENGTH} random characters.`;
    if (IS_PRODUCTION) throw new Error(message);
    console.warn(`${message} (allowed outside production)`);
  }
  return secret;
}

export const JWT_SECRET = readJwtSecret();

/**
 * Allowed browser origins, comma separated, e.g.
 * CORS_ORIGINS=https://app.example.com,https://admin.example.com
 * Outside production an unset value allows every origin so the local role
 * apps on their different ports keep working. In production it is mandatory.
 */
function readCorsOrigins(): string[] | null {
  const raw = process.env.CORS_ORIGINS;
  const list = (raw ?? '')
    .split(',')
    .map((o) => o.trim())
    .filter(Boolean);
  if (list.length === 0) {
    if (IS_PRODUCTION) {
      throw new Error(
        '[config] CORS_ORIGINS is not set. In production, list the frontend URLs that may call this API (comma separated).'
      );
    }
    return null;
  }
  return list;
}

export const CORS_ORIGINS = readCorsOrigins();

/** `true` reflects the request origin (development only); otherwise the allowlist. */
export const corsOriginOption: true | string[] = CORS_ORIGINS ?? true;

/**
 * The patient portal still uses a fixed demo one-time password, so it can
 * never be switched on in production. It stays off everywhere unless
 * PORTAL_ENABLED=true is set explicitly on a non-production server.
 */
export const PORTAL_ENABLED = process.env.PORTAL_ENABLED === 'true' && !IS_PRODUCTION;

/**
 * Set when the API runs behind a reverse proxy (nginx, a load balancer) so
 * req.ip is the real client address. Accepts the values Express accepts for
 * `trust proxy`, e.g. TRUST_PROXY=1
 */
export const TRUST_PROXY: string | number | boolean | undefined = (() => {
  const raw = process.env.TRUST_PROXY;
  if (!raw) return undefined;
  if (raw === 'true') return true;
  if (raw === 'false') return false;
  const n = Number(raw);
  return Number.isInteger(n) ? n : raw;
})();

/**
 * Public web address of the reception screen, e.g. https://reception.hospital.in
 * It is printed inside the QR code on receipts and prescriptions, which opens
 * <address>/verify/<receipt number>. When it is not set in production the
 * documents are printed without a QR code, because a code that leads nowhere
 * is worse than none. Outside production it defaults to the local reception
 * app so the code can be tried on the same computer.
 */
export const PUBLIC_VERIFY_BASE_URL: string | null = (() => {
  const raw = process.env.PUBLIC_VERIFY_BASE_URL?.trim();
  if (!raw) {
    if (IS_PRODUCTION) {
      console.warn('[config] PUBLIC_VERIFY_BASE_URL is not set. Receipts and prescriptions will be printed without a QR code.');
      return null;
    }
    return 'http://localhost:3012';
  }
  if (!/^https?:\/\/[^\s/]+/i.test(raw)) {
    throw new Error('[config] PUBLIC_VERIFY_BASE_URL must be a web address starting with http:// or https://');
  }
  return raw.replace(/\/+$/, '');
})();
