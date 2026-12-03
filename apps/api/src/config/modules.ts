import { Request, Response, NextFunction } from 'express';

/**
 * Modules that are not part of the released system yet.
 *
 * They are switched OFF unless named in ENABLED_MODULES (comma separated, or
 * "all"), so a half-built module can never be reached on a live server, even
 * by typing its address. Turn one on only while developing it, for example:
 *   ENABLED_MODULES=ip,ot
 */
export const OPTIONAL_MODULES = [
  'ip', // admissions, rooms and beds, discharge
  'ot', // operation theatre and surgeries
  'procedures', // procedure orders and procedure bills
  'finance', // accounts, expenses, daily cash closing
  'leakage', // revenue leakage dashboard
  'hr', // attendance, payroll, commissions
  'insurance', // insurance and TPA claims
  'notifications', // SMS / WhatsApp templates and logs
] as const;
export type OptionalModule = (typeof OPTIONAL_MODULES)[number];

const requested = (process.env.ENABLED_MODULES ?? '')
  .split(',')
  .map((m) => m.trim().toLowerCase())
  .filter(Boolean);

const unknown = requested.filter((m) => m !== 'all' && !(OPTIONAL_MODULES as readonly string[]).includes(m));
if (unknown.length > 0) {
  console.warn(`[modules] ENABLED_MODULES has unknown names: ${unknown.join(', ')}`);
}

const enabled = new Set<string>(requested.includes('all') ? OPTIONAL_MODULES : requested);

export const isModuleEnabled = (name: OptionalModule): boolean => enabled.has(name);

export const enabledModules = (): OptionalModule[] => OPTIONAL_MODULES.filter((m) => enabled.has(m));

/** Answers 404 for every route of a module that is switched off. */
export const requireModule =
  (name: OptionalModule) =>
  (_req: Request, res: Response, next: NextFunction): void => {
    if (enabled.has(name)) {
      next();
      return;
    }
    res.status(404).json({ error: 'This module is not available.', code: 'MODULE_DISABLED' });
  };
