/**
 * Small in-memory rate limiter for authentication endpoints.
 * -----------------------------------------------------------------------------
 * Counts attempts per key inside a fixed time window and answers 429 once the
 * limit is passed. State lives in this process, which is correct for the
 * current single-server deployment. When the API runs on more than one
 * instance this must move to a shared store.
 */
import { Request, Response, NextFunction } from 'express';

interface Bucket {
  count: number;
  resetAt: number;
}

interface RateLimitOptions {
  /** Maximum attempts per account key (username, mobile) inside one window. */
  max: number;
  /**
   * Maximum attempts per client address inside one window. Kept much higher
   * than `max` because a whole hospital usually shares one public address.
   */
  ipMax: number;
  /** Window length in milliseconds. */
  windowMs: number;
  /** Extra value to count by, in addition to the client IP (e.g. the username). */
  keyFrom?: (req: Request) => string | undefined;
  message?: string;
  /**
   * Count only attempts that fail. A successful request gives its count back,
   * so a shared desk account that signs in many times a day is never locked
   * out, while wrong passwords are still limited.
   */
  failuresOnly?: boolean;
}

export function rateLimit(options: RateLimitOptions) {
  const buckets = new Map<string, Bucket>();
  const { max, ipMax, windowMs, keyFrom, failuresOnly = false, message = 'Too many attempts. Please wait and try again.' } = options;

  // Drop expired buckets so the map cannot grow without bound.
  const sweep = setInterval(() => {
    const now = Date.now();
    for (const [key, bucket] of buckets) {
      if (bucket.resetAt <= now) buckets.delete(key);
    }
  }, windowMs);
  sweep.unref();

  const hit = (key: string, now: number): Bucket => {
    const current = buckets.get(key);
    if (!current || current.resetAt <= now) {
      const fresh = { count: 1, resetAt: now + windowMs };
      buckets.set(key, fresh);
      return fresh;
    }
    current.count += 1;
    return current;
  };

  return (req: Request, res: Response, next: NextFunction) => {
    const now = Date.now();
    const checks: Array<{ key: string; limit: number }> = [{ key: `ip:${req.ip ?? 'unknown'}`, limit: ipMax }];
    const extra = keyFrom?.(req);
    if (extra) checks.push({ key: `key:${extra.trim().toLowerCase()}`, limit: max });

    // Every key is counted on every request, so an attacker cannot dodge the
    // per-account limit by rotating addresses, or the per-address limit by
    // rotating account names.
    const blocked = checks
      .map(({ key, limit }) => ({ bucket: hit(key, now), limit }))
      .find(({ bucket, limit }) => bucket.count > limit)?.bucket;

    if (blocked) {
      const retryAfterSeconds = Math.max(1, Math.ceil((blocked.resetAt - now) / 1000));
      res.setHeader('Retry-After', String(retryAfterSeconds));
      res.status(429).json({ error: message, code: 'RATE_LIMITED', retryAfterSeconds });
      return;
    }
    if (failuresOnly) {
      res.on('finish', () => {
        if (res.statusCode >= 400) return;
        for (const { key } of checks) {
          const bucket = buckets.get(key);
          if (bucket && bucket.count > 0) bucket.count -= 1;
        }
      });
    }
    next();
  };
}

const bodyField = (field: string) => (req: Request) => {
  const value = req.body?.[field];
  return typeof value === 'string' ? value : undefined;
};

/** 10 failed attempts per 15 minutes per username, 100 per address. Successful sign-ins are not counted. */
export const loginRateLimit = rateLimit({
  max: 10,
  ipMax: 100,
  windowMs: 15 * 60 * 1000,
  failuresOnly: true,
  keyFrom: bodyField('username'),
  message: 'Too many login attempts. Please wait 15 minutes and try again.',
});

/** 5 attempts per hour per username, 30 per address. */
export const passwordResetRateLimit = rateLimit({
  max: 5,
  ipMax: 30,
  windowMs: 60 * 60 * 1000,
  keyFrom: bodyField('username'),
  message: 'Too many password reset attempts. Please try again later.',
});

/** 5 attempts per 15 minutes per mobile number, 30 per address. */
export const otpRateLimit = rateLimit({
  max: 5,
  ipMax: 30,
  windowMs: 15 * 60 * 1000,
  keyFrom: bodyField('mobile'),
  message: 'Too many one-time password attempts. Please try again later.',
});
