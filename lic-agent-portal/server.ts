import express, { type Request, type Response } from 'express';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createServer as createViteServer } from 'vite';
import { db, generateCode, initializeDatabase } from './server/db.ts';
import {
  COMMISSION_STATUS_OPTIONS,
  GENDER_OPTIONS,
  PAYMENT_FREQUENCY_OPTIONS,
  PAYMENT_MODE_OPTIONS,
  PAYMENT_STATUS_OPTIONS,
  POLICY_STATUS_OPTIONS,
  POLICY_TYPE_OPTIONS,
} from './src/shared/types.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

initializeDatabase();

const app = express();
app.use(express.json({ limit: '3mb' }));

// Security headers suitable for embedded preview
app.use((_req, res, next) => {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
  next();
});

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
const PHONE_RE = /^[0-9+\-\s()]{7,18}$/;
const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

function isValidDateString(value: unknown): value is string {
  if (typeof value !== 'string' || !DATE_RE.test(value)) return false;
  const parsed = new Date(`${value}T00:00:00Z`);
  if (Number.isNaN(parsed.getTime())) return false;
  return parsed.toISOString().slice(0, 10) === value;
}

function asTrimmedString(value: unknown): string {
  return typeof value === 'string' ? value.trim() : '';
}

function parsePositiveId(raw: string): number | null {
  if (!/^\d+$/.test(raw)) return null;
  const num = Number(raw);
  return Number.isSafeInteger(num) && num > 0 ? num : null;
}

function roundMoney(value: number): number {
  return Math.round(value * 100) / 100;
}

function getSqlErrorMessage(err: unknown): string {
  if (err && typeof err === 'object' && 'message' in err && typeof err.message === 'string') {
    return err.message;
  }
  return '';
}

function validateClientBody(body: Record<string, unknown>) {
  const fieldErrors: Record<string, string> = {};
  const name = asTrimmedString(body.name);
  const dob = asTrimmedString(body.dob);
  const gender = asTrimmedString(body.gender);
  const email = asTrimmedString(body.email);
  const phone = asTrimmedString(body.phone);
  const address = asTrimmedString(body.address);
  const occupation = asTrimmedString(body.occupation);
  const nominee_name = asTrimmedString(body.nominee_name);

  if (!name) fieldErrors.name = 'Please enter the client name.';
  if (!dob || !isValidDateString(dob)) {
    fieldErrors.dob = 'Please enter a valid date of birth.';
  } else if (dob > new Date().toISOString().slice(0, 10)) {
    fieldErrors.dob = 'Date of birth cannot be in the future.';
  }
  if (!(GENDER_OPTIONS as readonly string[]).includes(gender)) {
    fieldErrors.gender = 'Please select a valid gender.';
  }
  if (!email) {
    fieldErrors.email = 'Please enter the email address.';
  } else if (!EMAIL_RE.test(email)) {
    fieldErrors.email = 'Please enter a valid email.';
  }
  const phoneDigits = phone.replace(/\D/g, '');
  if (!phone) {
    fieldErrors.phone = 'Please enter the phone number.';
  } else if (!PHONE_RE.test(phone) || phoneDigits.length < 10 || phoneDigits.length > 15) {
    fieldErrors.phone = 'Please enter a valid phone number.';
  }
  if (!address) fieldErrors.address = 'Please enter the residential address.';
  if (!occupation) fieldErrors.occupation = 'Please enter the occupation.';
  if (!nominee_name) fieldErrors.nominee_name = 'Please enter the nominee name.';

  const firstError = Object.values(fieldErrors)[0] ?? '';
  return {
    valid: Object.keys(fieldErrors).length === 0,
    error: firstError,
    fieldErrors,
    data: { name, dob, gender, email, phone, address, occupation, nominee_name },
  };
}

function validatePolicyBody(body: Record<string, unknown>, excludeId?: number) {
  const fieldErrors: Record<string, string> = {};
  const client_id = Number(body.client_id);
  const policy_number = asTrimmedString(body.policy_number).toUpperCase();
  const policy_name = asTrimmedString(body.policy_name);
  const policy_type = asTrimmedString(body.policy_type);
  const start_date = asTrimmedString(body.start_date);
  const end_date = asTrimmedString(body.end_date);
  const term_years = Number(body.term_years);
  const premium_amount = Number(body.premium_amount);
  const sum_assured = Number(body.sum_assured);
  const payment_frequency = asTrimmedString(body.payment_frequency);
  const status = asTrimmedString(body.status);

  if (!Number.isSafeInteger(client_id) || client_id <= 0) {
    fieldErrors.client_id = 'Please select a client.';
  } else {
    const client = db.prepare('SELECT id FROM clients WHERE id = ?').get(client_id);
    if (!client) fieldErrors.client_id = 'Selected client was not found.';
  }

  if (!policy_number) {
    fieldErrors.policy_number = 'Please enter the policy number.';
  } else {
    const existing = excludeId
      ? db.prepare('SELECT id FROM policies WHERE LOWER(policy_number) = LOWER(?) AND id != ?').get(policy_number, excludeId)
      : db.prepare('SELECT id FROM policies WHERE LOWER(policy_number) = LOWER(?)').get(policy_number);
    if (existing) {
      fieldErrors.policy_number = 'Policy number already exists.';
    }
  }

  if (!policy_name) fieldErrors.policy_name = 'Please enter the policy name.';
  if (!(POLICY_TYPE_OPTIONS as readonly string[]).includes(policy_type)) {
    fieldErrors.policy_type = 'Please select a valid policy type.';
  }
  if (!start_date || !isValidDateString(start_date)) {
    fieldErrors.start_date = 'Please enter a valid start date.';
  }
  if (!end_date || !isValidDateString(end_date)) {
    fieldErrors.end_date = 'Please enter a valid end date.';
  } else if (isValidDateString(start_date) && end_date <= start_date) {
    fieldErrors.end_date = 'End date must be after the start date.';
  }
  if (!Number.isInteger(term_years) || term_years < 1 || term_years > 100) {
    fieldErrors.term_years = 'Please enter a valid policy term (1–100 years).';
  }
  if (!Number.isFinite(premium_amount) || premium_amount <= 0) {
    fieldErrors.premium_amount = 'Please enter a valid premium amount.';
  }
  if (!Number.isFinite(sum_assured) || sum_assured <= 0) {
    fieldErrors.sum_assured = 'Please enter a valid sum assured amount.';
  }
  if (!(PAYMENT_FREQUENCY_OPTIONS as readonly string[]).includes(payment_frequency)) {
    fieldErrors.payment_frequency = 'Please select a valid payment frequency.';
  }
  if (!(POLICY_STATUS_OPTIONS as readonly string[]).includes(status)) {
    fieldErrors.status = 'Please select a valid policy status.';
  }

  const firstError = Object.values(fieldErrors)[0] ?? '';
  return {
    valid: Object.keys(fieldErrors).length === 0,
    error: firstError,
    fieldErrors,
    data: {
      client_id,
      policy_number,
      policy_name,
      policy_type,
      start_date,
      end_date,
      term_years,
      premium_amount: roundMoney(premium_amount),
      sum_assured: roundMoney(sum_assured),
      payment_frequency,
      status,
    },
  };
}

function validatePremiumBody(body: Record<string, unknown>) {
  const fieldErrors: Record<string, string> = {};
  const policy_id = Number(body.policy_id);
  const amount = Number(body.amount);
  const due_date = asTrimmedString(body.due_date);
  const rawPaymentDate = body.payment_date == null ? '' : asTrimmedString(body.payment_date);
  const rawPaymentMode = body.payment_mode == null ? '' : asTrimmedString(body.payment_mode);
  const status = asTrimmedString(body.status);

  if (!Number.isSafeInteger(policy_id) || policy_id <= 0) {
    fieldErrors.policy_id = 'Please select a policy.';
  } else {
    const policy = db.prepare('SELECT id FROM policies WHERE id = ?').get(policy_id);
    if (!policy) fieldErrors.policy_id = 'Selected policy was not found.';
  }

  if (!Number.isFinite(amount) || amount <= 0) {
    fieldErrors.amount = 'Please enter a valid premium amount.';
  }
  if (!due_date || !isValidDateString(due_date)) {
    fieldErrors.due_date = 'Please enter a valid due date.';
  }
  if (!(PAYMENT_STATUS_OPTIONS as readonly string[]).includes(status)) {
    fieldErrors.status = 'Please select a valid payment status.';
  }

  let payment_date: string | null = null;
  let payment_mode: string | null = null;

  if (status === 'Paid') {
    if (!rawPaymentDate || !isValidDateString(rawPaymentDate)) {
      fieldErrors.payment_date = 'Please enter a valid payment date.';
    } else {
      payment_date = rawPaymentDate;
    }
    if (!rawPaymentMode || !(PAYMENT_MODE_OPTIONS as readonly string[]).includes(rawPaymentMode)) {
      fieldErrors.payment_mode = 'Please select a payment mode.';
    } else {
      payment_mode = rawPaymentMode;
    }
  } else {
    if (rawPaymentDate) {
      if (!isValidDateString(rawPaymentDate)) {
        fieldErrors.payment_date = 'Please enter a valid payment date.';
      } else {
        payment_date = rawPaymentDate;
      }
    }
    if (rawPaymentMode) {
      if (!(PAYMENT_MODE_OPTIONS as readonly string[]).includes(rawPaymentMode)) {
        fieldErrors.payment_mode = 'Please select a valid payment mode.';
      } else {
        payment_mode = rawPaymentMode;
      }
    }
  }

  const firstError = Object.values(fieldErrors)[0] ?? '';
  return {
    valid: Object.keys(fieldErrors).length === 0,
    error: firstError,
    fieldErrors,
    data: {
      policy_id,
      amount: roundMoney(amount),
      due_date,
      payment_date,
      payment_mode,
      status,
    },
  };
}

function validateCommissionBody(body: Record<string, unknown>) {
  const fieldErrors: Record<string, string> = {};
  const agent_name = asTrimmedString(body.agent_name);
  const policy_id = Number(body.policy_id);
  const premium_amount = Number(body.premium_amount);
  const commission_percentage = Number(body.commission_percentage);
  const commission_date = asTrimmedString(body.commission_date);
  const status = asTrimmedString(body.status);

  if (!agent_name) fieldErrors.agent_name = 'Please enter the agent name.';
  if (!Number.isSafeInteger(policy_id) || policy_id <= 0) {
    fieldErrors.policy_id = 'Please select a policy.';
  } else {
    const policy = db.prepare('SELECT id FROM policies WHERE id = ?').get(policy_id);
    if (!policy) fieldErrors.policy_id = 'Selected policy was not found.';
  }
  if (!Number.isFinite(premium_amount) || premium_amount <= 0) {
    fieldErrors.premium_amount = 'Please enter a valid premium amount.';
  }
  if (!Number.isFinite(commission_percentage) || commission_percentage <= 0 || commission_percentage > 100) {
    fieldErrors.commission_percentage = 'Commission percentage must be between 0.01 and 100.';
  }
  if (!commission_date || !isValidDateString(commission_date)) {
    fieldErrors.commission_date = 'Please enter a valid commission date.';
  }
  if (!(COMMISSION_STATUS_OPTIONS as readonly string[]).includes(status)) {
    fieldErrors.status = 'Please select a valid commission status.';
  }

  const safePremium = Number.isFinite(premium_amount) && premium_amount > 0 ? roundMoney(premium_amount) : 0;
  const safePercent = Number.isFinite(commission_percentage) && commission_percentage > 0 ? roundMoney(commission_percentage) : 0;
  // Server-authoritative commission amount calculation
  const commission_amount = roundMoney((safePremium * safePercent) / 100);

  const firstError = Object.values(fieldErrors)[0] ?? '';
  return {
    valid: Object.keys(fieldErrors).length === 0,
    error: firstError,
    fieldErrors,
    data: {
      agent_name,
      policy_id,
      premium_amount: safePremium,
      commission_percentage: safePercent,
      commission_amount,
      commission_date,
      status,
    },
  };
}

const SAFE_AVATAR_DATA_RE = /^data:image\/(png|jpeg|jpg|webp);base64,[A-Za-z0-9+/=]+$/;
const SAFE_LOCAL_ASSET_RE = /^\/src\/assets\/images\/[A-Za-z0-9._-]+\.(jpg|jpeg|png|webp)$/;

function isValidAvatarUrl(value: string): boolean {
  if (SAFE_LOCAL_ASSET_RE.test(value)) return true;
  if (value.length <= 2_000_000 && SAFE_AVATAR_DATA_RE.test(value)) return true;
  try {
    const parsed = new URL(value);
    return parsed.protocol === 'https:' || parsed.protocol === 'http:';
  } catch {
    return false;
  }
}

function validateAdminProfileBody(body: Record<string, unknown>) {
  const fieldErrors: Record<string, string> = {};
  const full_name = asTrimmedString(body.full_name);
  const role_title = asTrimmedString(body.role_title);
  const agent_code = asTrimmedString(body.agent_code).toUpperCase();
  const branch_name = asTrimmedString(body.branch_name);
  const branch_code = asTrimmedString(body.branch_code);
  const division = asTrimmedString(body.division);
  const email = asTrimmedString(body.email);
  const phone = asTrimmedString(body.phone);
  const office_address = asTrimmedString(body.office_address);
  const license_number = asTrimmedString(body.license_number).toUpperCase();
  const default_commission_rate = Number(body.default_commission_rate);
  const rawAvatar = body.avatar_url == null ? '' : asTrimmedString(body.avatar_url);

  if (!full_name) fieldErrors.full_name = 'Please enter the admin name.';
  if (!role_title) fieldErrors.role_title = 'Please enter the role title.';
  if (!agent_code) fieldErrors.agent_code = 'Please enter the LIC agent code.';
  if (!branch_name) fieldErrors.branch_name = 'Please enter the branch name.';
  if (!branch_code) fieldErrors.branch_code = 'Please enter the branch code.';
  if (!division) fieldErrors.division = 'Please enter the division name.';
  if (!email) {
    fieldErrors.email = 'Please enter the email address.';
  } else if (!EMAIL_RE.test(email)) {
    fieldErrors.email = 'Please enter a valid email.';
  }
  const phoneDigits = phone.replace(/\D/g, '');
  if (!phone) {
    fieldErrors.phone = 'Please enter the phone number.';
  } else if (!PHONE_RE.test(phone) || phoneDigits.length < 10 || phoneDigits.length > 15) {
    fieldErrors.phone = 'Please enter a valid phone number.';
  }
  if (!office_address) fieldErrors.office_address = 'Please enter the office address.';
  if (!license_number) fieldErrors.license_number = 'Please enter the license number.';
  if (
    !Number.isFinite(default_commission_rate) ||
    default_commission_rate <= 0 ||
    default_commission_rate > 100
  ) {
    fieldErrors.default_commission_rate = 'Commission percentage must be between 0.01 and 100.';
  }

  let avatar_url: string | null = null;
  if (rawAvatar) {
    if (!isValidAvatarUrl(rawAvatar)) {
      fieldErrors.avatar_url = 'Please provide a valid image URL or upload a PNG/JPG/WebP image.';
    } else {
      avatar_url = rawAvatar;
    }
  }

  const firstError = Object.values(fieldErrors)[0] ?? '';
  return {
    valid: Object.keys(fieldErrors).length === 0,
    error: firstError,
    fieldErrors,
    data: {
      full_name,
      role_title,
      agent_code,
      branch_name,
      branch_code,
      division,
      email,
      phone,
      office_address,
      license_number,
      default_commission_rate: roundMoney(default_commission_rate),
      avatar_url,
    },
  };
}

// =========================================================
// Admin Profile API (/api/admin/profile/)
// =========================================================
app.get(['/api/admin/profile', '/api/admin/profile/'], (_req: Request, res: Response) => {
  try {
    const profile = db.prepare('SELECT * FROM admin_profile WHERE id = 1').get();
    if (!profile) return res.status(404).json({ error: 'Admin profile not found.' });
    res.json(profile);
  } catch (err) {
    console.error('GET /api/admin/profile error:', err);
    res.status(500).json({ error: 'Unable to load admin profile. Please try again.' });
  }
});

app.put(['/api/admin/profile', '/api/admin/profile/'], (req: Request, res: Response) => {
  const validation = validateAdminProfileBody((req.body ?? {}) as Record<string, unknown>);
  if (!validation.valid) {
    return res.status(400).json({ error: validation.error, fieldErrors: validation.fieldErrors });
  }

  try {
    const d = validation.data;
    db.prepare(`
      UPDATE admin_profile
      SET full_name = ?, role_title = ?, agent_code = ?, branch_name = ?, branch_code = ?,
          division = ?, email = ?, phone = ?, office_address = ?, license_number = ?,
          default_commission_rate = ?, avatar_url = ?, updated_at = datetime('now')
      WHERE id = 1
    `).run(
      d.full_name,
      d.role_title,
      d.agent_code,
      d.branch_name,
      d.branch_code,
      d.division,
      d.email,
      d.phone,
      d.office_address,
      d.license_number,
      d.default_commission_rate,
      d.avatar_url
    );

    const updated = db.prepare('SELECT * FROM admin_profile WHERE id = 1').get();
    res.json(updated);
  } catch (err) {
    console.error('PUT /api/admin/profile error:', err);
    res.status(500).json({ error: 'Unable to update admin profile. Please try again.' });
  }
});

// =========================================================
// Dashboard Summary API
// =========================================================
app.get(['/api/dashboard', '/api/dashboard/'], (_req: Request, res: Response) => {
  try {
    const totalClientsRow = db.prepare('SELECT COUNT(*) AS count FROM clients').get() as { count: number };
    const totalPoliciesRow = db.prepare('SELECT COUNT(*) AS count FROM policies').get() as { count: number };
    const activePoliciesRow = db.prepare("SELECT COUNT(*) AS count FROM policies WHERE status = 'Active'").get() as { count: number };

    const pendingPremiumsRow = db.prepare(
      "SELECT COUNT(*) AS count, COALESCE(SUM(amount), 0) AS total FROM premiums WHERE status = 'Pending'"
    ).get() as { count: number; total: number };
    const overduePremiumsRow = db.prepare(
      "SELECT COUNT(*) AS count, COALESCE(SUM(amount), 0) AS total FROM premiums WHERE status = 'Overdue'"
    ).get() as { count: number; total: number };
    const paidPremiumsRow = db.prepare(
      "SELECT COALESCE(SUM(amount), 0) AS total FROM premiums WHERE status = 'Paid'"
    ).get() as { total: number };

    const commissionTotalsRow = db.prepare(`
      SELECT
        COALESCE(SUM(CASE WHEN status IN ('Approved', 'Paid') THEN commission_amount ELSE 0 END), 0) AS earned,
        COALESCE(SUM(CASE WHEN status = 'Pending' THEN commission_amount ELSE 0 END), 0) AS pending,
        COALESCE(SUM(CASE WHEN status = 'Approved' THEN commission_amount ELSE 0 END), 0) AS approved,
        COALESCE(SUM(CASE WHEN status = 'Paid' THEN commission_amount ELSE 0 END), 0) AS paid
      FROM commissions
    `).get() as { earned: number; pending: number; approved: number; paid: number };

    const policyCounts = db.prepare('SELECT status, COUNT(*) AS count FROM policies GROUP BY status').all() as Array<{
      status: string;
      count: number;
    }>;
    const policyMap = new Map(policyCounts.map((r) => [r.status, r.count]));
    const policy_status_breakdown = POLICY_STATUS_OPTIONS.map((status) => ({
      status,
      count: policyMap.get(status) ?? 0,
    }));

    const premiumCounts = db.prepare(
      'SELECT status, COUNT(*) AS count, COALESCE(SUM(amount), 0) AS amount FROM premiums GROUP BY status'
    ).all() as Array<{ status: string; count: number; amount: number }>;
    const premiumMap = new Map(premiumCounts.map((r) => [r.status, r]));
    const premium_status_breakdown = PAYMENT_STATUS_OPTIONS.map((status) => ({
      status,
      count: premiumMap.get(status)?.count ?? 0,
      amount: roundMoney(premiumMap.get(status)?.amount ?? 0),
    }));

    const commissionCounts = db.prepare(
      'SELECT status, COUNT(*) AS count, COALESCE(SUM(commission_amount), 0) AS amount FROM commissions GROUP BY status'
    ).all() as Array<{ status: string; count: number; amount: number }>;
    const commissionMap = new Map(commissionCounts.map((r) => [r.status, r]));
    const commission_status_breakdown = COMMISSION_STATUS_OPTIONS.map((status) => ({
      status,
      count: commissionMap.get(status)?.count ?? 0,
      amount: roundMoney(commissionMap.get(status)?.amount ?? 0),
    }));

    const attention_premiums = db.prepare(`
      SELECT
        pr.*,
        p.policy_number,
        p.policy_name,
        c.id AS client_id,
        c.name AS client_name
      FROM premiums pr
      INNER JOIN policies p ON p.id = pr.policy_id
      INNER JOIN clients c ON c.id = p.client_id
      WHERE pr.status IN ('Overdue', 'Pending')
      ORDER BY
        CASE pr.status WHEN 'Overdue' THEN 0 ELSE 1 END,
        pr.due_date ASC
      LIMIT 6
    `).all();

    const recent_policies = db.prepare(`
      SELECT
        p.*,
        c.name AS client_name,
        c.phone AS client_phone
      FROM policies p
      INNER JOIN clients c ON c.id = p.client_id
      ORDER BY p.created_at DESC, p.id DESC
      LIMIT 5
    `).all();

    const recent_commissions = db.prepare(`
      SELECT
        cm.*,
        p.policy_number,
        p.policy_name,
        c.id AS client_id,
        c.name AS client_name
      FROM commissions cm
      INNER JOIN policies p ON p.id = cm.policy_id
      INNER JOIN clients c ON c.id = p.client_id
      ORDER BY cm.commission_date DESC, cm.id DESC
      LIMIT 5
    `).all();

    res.json({
      total_clients: totalClientsRow.count,
      total_policies: totalPoliciesRow.count,
      active_policies: activePoliciesRow.count,
      pending_premiums_count: pendingPremiumsRow.count,
      overdue_premiums_count: overduePremiumsRow.count,
      pending_premiums_amount: roundMoney(pendingPremiumsRow.total),
      overdue_premiums_amount: roundMoney(overduePremiumsRow.total),
      paid_premiums_amount: roundMoney(paidPremiumsRow.total),
      total_commission_earned: roundMoney(commissionTotalsRow.earned),
      pending_commission_amount: roundMoney(commissionTotalsRow.pending),
      approved_commission_amount: roundMoney(commissionTotalsRow.approved),
      paid_commission_amount: roundMoney(commissionTotalsRow.paid),
      policy_status_breakdown,
      premium_status_breakdown,
      commission_status_breakdown,
      attention_premiums,
      recent_policies,
      recent_commissions,
    });
  } catch (err) {
    console.error('Dashboard error:', err);
    res.status(500).json({ error: 'Unable to load dashboard statistics. Please try again.' });
  }
});

// =========================================================
// Clients CRUD API (/api/clients/)
// =========================================================
app.get(['/api/clients', '/api/clients/'], (req: Request, res: Response) => {
  try {
    const search = asTrimmedString(req.query.search);
    const likePattern = `%${search}%`;
    const rows = search
      ? db.prepare(`
          SELECT
            c.*,
            (SELECT COUNT(*) FROM policies p WHERE p.client_id = c.id) AS policy_count
          FROM clients c
          WHERE c.name LIKE ? OR c.phone LIKE ? OR c.client_code LIKE ?
          ORDER BY c.id DESC
        `).all(likePattern, likePattern, likePattern)
      : db.prepare(`
          SELECT
            c.*,
            (SELECT COUNT(*) FROM policies p WHERE p.client_id = c.id) AS policy_count
          FROM clients c
          ORDER BY c.id DESC
        `).all();
    res.json(rows);
  } catch (err) {
    console.error('GET /api/clients error:', err);
    res.status(500).json({ error: 'Unable to load clients. Please try again.' });
  }
});

app.get(['/api/clients/:id', '/api/clients/:id/'], (req: Request, res: Response) => {
  const id = parsePositiveId(req.params.id);
  if (!id) return res.status(400).json({ error: 'Invalid client ID.' });

  try {
    const row = db.prepare(`
      SELECT
        c.*,
        (SELECT COUNT(*) FROM policies p WHERE p.client_id = c.id) AS policy_count
      FROM clients c
      WHERE c.id = ?
    `).get(id);
    if (!row) return res.status(404).json({ error: 'Client record not found.' });
    res.json(row);
  } catch (err) {
    console.error('GET /api/clients/:id error:', err);
    res.status(500).json({ error: 'Unable to load client details. Please try again.' });
  }
});

app.post(['/api/clients', '/api/clients/'], (req: Request, res: Response) => {
  const validation = validateClientBody((req.body ?? {}) as Record<string, unknown>);
  if (!validation.valid) {
    return res.status(400).json({ error: validation.error, fieldErrors: validation.fieldErrors });
  }

  try {
    const clientCode = generateCode('CL', 'clients');
    const { name, dob, gender, email, phone, address, occupation, nominee_name } = validation.data;
    const result = db.prepare(`
      INSERT INTO clients (client_code, name, dob, gender, email, phone, address, occupation, nominee_name)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
    `).run(clientCode, name, dob, gender, email, phone, address, occupation, nominee_name);

    const created = db.prepare(`
      SELECT c.*, 0 AS policy_count FROM clients c WHERE c.id = ?
    `).get(Number(result.lastInsertRowid));
    res.status(201).json(created);
  } catch (err) {
    console.error('POST /api/clients error:', err);
    res.status(500).json({ error: 'Unable to save the record. Please try again.' });
  }
});

app.put(['/api/clients/:id', '/api/clients/:id/'], (req: Request, res: Response) => {
  const id = parsePositiveId(req.params.id);
  if (!id) return res.status(400).json({ error: 'Invalid client ID.' });

  const existing = db.prepare('SELECT id FROM clients WHERE id = ?').get(id);
  if (!existing) return res.status(404).json({ error: 'Client record not found.' });

  const validation = validateClientBody((req.body ?? {}) as Record<string, unknown>);
  if (!validation.valid) {
    return res.status(400).json({ error: validation.error, fieldErrors: validation.fieldErrors });
  }

  try {
    const { name, dob, gender, email, phone, address, occupation, nominee_name } = validation.data;
    db.prepare(`
      UPDATE clients
      SET name = ?, dob = ?, gender = ?, email = ?, phone = ?, address = ?, occupation = ?, nominee_name = ?,
          updated_at = datetime('now')
      WHERE id = ?
    `).run(name, dob, gender, email, phone, address, occupation, nominee_name, id);

    const updated = db.prepare(`
      SELECT
        c.*,
        (SELECT COUNT(*) FROM policies p WHERE p.client_id = c.id) AS policy_count
      FROM clients c
      WHERE c.id = ?
    `).get(id);
    res.json(updated);
  } catch (err) {
    console.error('PUT /api/clients/:id error:', err);
    res.status(500).json({ error: 'Unable to update the record. Please try again.' });
  }
});

app.delete(['/api/clients/:id', '/api/clients/:id/'], (req: Request, res: Response) => {
  const id = parsePositiveId(req.params.id);
  if (!id) return res.status(400).json({ error: 'Invalid client ID.' });

  try {
    const result = db.prepare('DELETE FROM clients WHERE id = ?').run(id);
    if (result.changes === 0) return res.status(404).json({ error: 'Client record not found.' });
    res.json({ message: 'Record deleted successfully.' });
  } catch (err) {
    console.error('DELETE /api/clients/:id error:', err);
    res.status(500).json({ error: 'Unable to delete the record. Please try again.' });
  }
});

// =========================================================
// Policies CRUD API (/api/policies/)
// =========================================================
app.get(['/api/policies', '/api/policies/'], (req: Request, res: Response) => {
  try {
    const search = asTrimmedString(req.query.search);
    const status = asTrimmedString(req.query.status);
    const clientIdRaw = asTrimmedString(req.query.client_id);

    const clauses: string[] = [];
    const params: Array<string | number> = [];

    if (search) {
      const like = `%${search}%`;
      clauses.push('(p.policy_number LIKE ? OR p.policy_name LIKE ? OR c.name LIKE ? OR p.policy_code LIKE ?)');
      params.push(like, like, like, like);
    }
    if (status && (POLICY_STATUS_OPTIONS as readonly string[]).includes(status)) {
      clauses.push('p.status = ?');
      params.push(status);
    }
    if (clientIdRaw) {
      const clientId = parsePositiveId(clientIdRaw);
      if (clientId) {
        clauses.push('p.client_id = ?');
        params.push(clientId);
      }
    }

    const whereSql = clauses.length > 0 ? `WHERE ${clauses.join(' AND ')}` : '';
    const rows = db.prepare(`
      SELECT
        p.*,
        c.name AS client_name,
        c.phone AS client_phone
      FROM policies p
      INNER JOIN clients c ON c.id = p.client_id
      ${whereSql}
      ORDER BY p.id DESC
    `).all(...params);
    res.json(rows);
  } catch (err) {
    console.error('GET /api/policies error:', err);
    res.status(500).json({ error: 'Unable to load policies. Please try again.' });
  }
});

app.get(['/api/policies/:id', '/api/policies/:id/'], (req: Request, res: Response) => {
  const id = parsePositiveId(req.params.id);
  if (!id) return res.status(400).json({ error: 'Invalid policy ID.' });

  try {
    const row = db.prepare(`
      SELECT
        p.*,
        c.name AS client_name,
        c.phone AS client_phone
      FROM policies p
      INNER JOIN clients c ON c.id = p.client_id
      WHERE p.id = ?
    `).get(id);
    if (!row) return res.status(404).json({ error: 'Policy record not found.' });
    res.json(row);
  } catch (err) {
    console.error('GET /api/policies/:id error:', err);
    res.status(500).json({ error: 'Unable to load policy details. Please try again.' });
  }
});

app.post(['/api/policies', '/api/policies/'], (req: Request, res: Response) => {
  const validation = validatePolicyBody((req.body ?? {}) as Record<string, unknown>);
  if (!validation.valid) {
    return res.status(400).json({ error: validation.error, fieldErrors: validation.fieldErrors });
  }

  try {
    const policyCode = generateCode('PL', 'policies');
    const d = validation.data;
    const result = db.prepare(`
      INSERT INTO policies (
        policy_code, client_id, policy_number, policy_name, policy_type,
        start_date, end_date, term_years, premium_amount, sum_assured,
        payment_frequency, status
      )
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `).run(
      policyCode,
      d.client_id,
      d.policy_number,
      d.policy_name,
      d.policy_type,
      d.start_date,
      d.end_date,
      d.term_years,
      d.premium_amount,
      d.sum_assured,
      d.payment_frequency,
      d.status
    );

    const created = db.prepare(`
      SELECT p.*, c.name AS client_name, c.phone AS client_phone
      FROM policies p
      INNER JOIN clients c ON c.id = p.client_id
      WHERE p.id = ?
    `).get(Number(result.lastInsertRowid));
    res.status(201).json(created);
  } catch (err) {
    if (getSqlErrorMessage(err).includes('UNIQUE constraint failed')) {
      return res.status(400).json({
        error: 'Policy number already exists.',
        fieldErrors: { policy_number: 'Policy number already exists.' },
      });
    }
    console.error('POST /api/policies error:', err);
    res.status(500).json({ error: 'Unable to save the record. Please try again.' });
  }
});

app.put(['/api/policies/:id', '/api/policies/:id/'], (req: Request, res: Response) => {
  const id = parsePositiveId(req.params.id);
  if (!id) return res.status(400).json({ error: 'Invalid policy ID.' });

  const existing = db.prepare('SELECT id FROM policies WHERE id = ?').get(id);
  if (!existing) return res.status(404).json({ error: 'Policy record not found.' });

  const validation = validatePolicyBody((req.body ?? {}) as Record<string, unknown>, id);
  if (!validation.valid) {
    return res.status(400).json({ error: validation.error, fieldErrors: validation.fieldErrors });
  }

  try {
    const d = validation.data;
    db.prepare(`
      UPDATE policies
      SET client_id = ?, policy_number = ?, policy_name = ?, policy_type = ?,
          start_date = ?, end_date = ?, term_years = ?, premium_amount = ?, sum_assured = ?,
          payment_frequency = ?, status = ?, updated_at = datetime('now')
      WHERE id = ?
    `).run(
      d.client_id,
      d.policy_number,
      d.policy_name,
      d.policy_type,
      d.start_date,
      d.end_date,
      d.term_years,
      d.premium_amount,
      d.sum_assured,
      d.payment_frequency,
      d.status,
      id
    );

    const updated = db.prepare(`
      SELECT p.*, c.name AS client_name, c.phone AS client_phone
      FROM policies p
      INNER JOIN clients c ON c.id = p.client_id
      WHERE p.id = ?
    `).get(id);
    res.json(updated);
  } catch (err) {
    if (getSqlErrorMessage(err).includes('UNIQUE constraint failed')) {
      return res.status(400).json({
        error: 'Policy number already exists.',
        fieldErrors: { policy_number: 'Policy number already exists.' },
      });
    }
    console.error('PUT /api/policies/:id error:', err);
    res.status(500).json({ error: 'Unable to update the record. Please try again.' });
  }
});

app.delete(['/api/policies/:id', '/api/policies/:id/'], (req: Request, res: Response) => {
  const id = parsePositiveId(req.params.id);
  if (!id) return res.status(400).json({ error: 'Invalid policy ID.' });

  try {
    const result = db.prepare('DELETE FROM policies WHERE id = ?').run(id);
    if (result.changes === 0) return res.status(404).json({ error: 'Policy record not found.' });
    res.json({ message: 'Record deleted successfully.' });
  } catch (err) {
    console.error('DELETE /api/policies/:id error:', err);
    res.status(500).json({ error: 'Unable to delete the record. Please try again.' });
  }
});

// =========================================================
// Premiums CRUD API (/api/premiums/)
// =========================================================
app.get(['/api/premiums', '/api/premiums/'], (req: Request, res: Response) => {
  try {
    const search = asTrimmedString(req.query.search);
    const status = asTrimmedString(req.query.status);

    const clauses: string[] = [];
    const params: string[] = [];

    if (search) {
      const like = `%${search}%`;
      clauses.push('(c.name LIKE ? OR p.policy_number LIKE ? OR pr.premium_code LIKE ? OR pr.status LIKE ?)');
      params.push(like, like, like, like);
    }
    if (status === 'Attention') {
      clauses.push("pr.status IN ('Pending', 'Overdue')");
    } else if (status && (PAYMENT_STATUS_OPTIONS as readonly string[]).includes(status)) {
      clauses.push('pr.status = ?');
      params.push(status);
    }

    const whereSql = clauses.length > 0 ? `WHERE ${clauses.join(' AND ')}` : '';
    const rows = db.prepare(`
      SELECT
        pr.*,
        p.policy_number,
        p.policy_name,
        c.id AS client_id,
        c.name AS client_name
      FROM premiums pr
      INNER JOIN policies p ON p.id = pr.policy_id
      INNER JOIN clients c ON c.id = p.client_id
      ${whereSql}
      ORDER BY
        CASE pr.status WHEN 'Overdue' THEN 0 WHEN 'Pending' THEN 1 ELSE 2 END,
        pr.due_date ASC,
        pr.id DESC
    `).all(...params);
    res.json(rows);
  } catch (err) {
    console.error('GET /api/premiums error:', err);
    res.status(500).json({ error: 'Unable to load premium records. Please try again.' });
  }
});

app.get(['/api/premiums/:id', '/api/premiums/:id/'], (req: Request, res: Response) => {
  const id = parsePositiveId(req.params.id);
  if (!id) return res.status(400).json({ error: 'Invalid premium ID.' });

  try {
    const row = db.prepare(`
      SELECT
        pr.*,
        p.policy_number,
        p.policy_name,
        c.id AS client_id,
        c.name AS client_name
      FROM premiums pr
      INNER JOIN policies p ON p.id = pr.policy_id
      INNER JOIN clients c ON c.id = p.client_id
      WHERE pr.id = ?
    `).get(id);
    if (!row) return res.status(404).json({ error: 'Premium record not found.' });
    res.json(row);
  } catch (err) {
    console.error('GET /api/premiums/:id error:', err);
    res.status(500).json({ error: 'Unable to load premium record. Please try again.' });
  }
});

app.post(['/api/premiums', '/api/premiums/'], (req: Request, res: Response) => {
  const validation = validatePremiumBody((req.body ?? {}) as Record<string, unknown>);
  if (!validation.valid) {
    return res.status(400).json({ error: validation.error, fieldErrors: validation.fieldErrors });
  }

  try {
    const premiumCode = generateCode('PR', 'premiums');
    const d = validation.data;
    const result = db.prepare(`
      INSERT INTO premiums (premium_code, policy_id, amount, due_date, payment_date, payment_mode, status)
      VALUES (?, ?, ?, ?, ?, ?, ?)
    `).run(premiumCode, d.policy_id, d.amount, d.due_date, d.payment_date, d.payment_mode, d.status);

    const created = db.prepare(`
      SELECT
        pr.*,
        p.policy_number,
        p.policy_name,
        c.id AS client_id,
        c.name AS client_name
      FROM premiums pr
      INNER JOIN policies p ON p.id = pr.policy_id
      INNER JOIN clients c ON c.id = p.client_id
      WHERE pr.id = ?
    `).get(Number(result.lastInsertRowid));
    res.status(201).json(created);
  } catch (err) {
    console.error('POST /api/premiums error:', err);
    res.status(500).json({ error: 'Unable to save the record. Please try again.' });
  }
});

app.put(['/api/premiums/:id', '/api/premiums/:id/'], (req: Request, res: Response) => {
  const id = parsePositiveId(req.params.id);
  if (!id) return res.status(400).json({ error: 'Invalid premium ID.' });

  const existing = db.prepare('SELECT id FROM premiums WHERE id = ?').get(id);
  if (!existing) return res.status(404).json({ error: 'Premium record not found.' });

  const validation = validatePremiumBody((req.body ?? {}) as Record<string, unknown>);
  if (!validation.valid) {
    return res.status(400).json({ error: validation.error, fieldErrors: validation.fieldErrors });
  }

  try {
    const d = validation.data;
    db.prepare(`
      UPDATE premiums
      SET policy_id = ?, amount = ?, due_date = ?, payment_date = ?, payment_mode = ?, status = ?,
          updated_at = datetime('now')
      WHERE id = ?
    `).run(d.policy_id, d.amount, d.due_date, d.payment_date, d.payment_mode, d.status, id);

    const updated = db.prepare(`
      SELECT
        pr.*,
        p.policy_number,
        p.policy_name,
        c.id AS client_id,
        c.name AS client_name
      FROM premiums pr
      INNER JOIN policies p ON p.id = pr.policy_id
      INNER JOIN clients c ON c.id = p.client_id
      WHERE pr.id = ?
    `).get(id);
    res.json(updated);
  } catch (err) {
    console.error('PUT /api/premiums/:id error:', err);
    res.status(500).json({ error: 'Unable to update the record. Please try again.' });
  }
});

app.delete(['/api/premiums/:id', '/api/premiums/:id/'], (req: Request, res: Response) => {
  const id = parsePositiveId(req.params.id);
  if (!id) return res.status(400).json({ error: 'Invalid premium ID.' });

  try {
    const result = db.prepare('DELETE FROM premiums WHERE id = ?').run(id);
    if (result.changes === 0) return res.status(404).json({ error: 'Premium record not found.' });
    res.json({ message: 'Record deleted successfully.' });
  } catch (err) {
    console.error('DELETE /api/premiums/:id error:', err);
    res.status(500).json({ error: 'Unable to delete the record. Please try again.' });
  }
});

// =========================================================
// Commissions CRUD API (/api/commissions/)
// =========================================================
app.get(['/api/commissions', '/api/commissions/'], (req: Request, res: Response) => {
  try {
    const search = asTrimmedString(req.query.search);
    const status = asTrimmedString(req.query.status);

    const clauses: string[] = [];
    const params: string[] = [];

    if (search) {
      const like = `%${search}%`;
      clauses.push('(c.name LIKE ? OR p.policy_number LIKE ? OR cm.agent_name LIKE ? OR cm.commission_code LIKE ?)');
      params.push(like, like, like, like);
    }
    if (status && (COMMISSION_STATUS_OPTIONS as readonly string[]).includes(status)) {
      clauses.push('cm.status = ?');
      params.push(status);
    }

    const whereSql = clauses.length > 0 ? `WHERE ${clauses.join(' AND ')}` : '';
    const rows = db.prepare(`
      SELECT
        cm.*,
        p.policy_number,
        p.policy_name,
        c.id AS client_id,
        c.name AS client_name
      FROM commissions cm
      INNER JOIN policies p ON p.id = cm.policy_id
      INNER JOIN clients c ON c.id = p.client_id
      ${whereSql}
      ORDER BY cm.commission_date DESC, cm.id DESC
    `).all(...params);
    res.json(rows);
  } catch (err) {
    console.error('GET /api/commissions error:', err);
    res.status(500).json({ error: 'Unable to load commission records. Please try again.' });
  }
});

app.get(['/api/commissions/:id', '/api/commissions/:id/'], (req: Request, res: Response) => {
  const id = parsePositiveId(req.params.id);
  if (!id) return res.status(400).json({ error: 'Invalid commission ID.' });

  try {
    const row = db.prepare(`
      SELECT
        cm.*,
        p.policy_number,
        p.policy_name,
        c.id AS client_id,
        c.name AS client_name
      FROM commissions cm
      INNER JOIN policies p ON p.id = cm.policy_id
      INNER JOIN clients c ON c.id = p.client_id
      WHERE cm.id = ?
    `).get(id);
    if (!row) return res.status(404).json({ error: 'Commission record not found.' });
    res.json(row);
  } catch (err) {
    console.error('GET /api/commissions/:id error:', err);
    res.status(500).json({ error: 'Unable to load commission record. Please try again.' });
  }
});

app.post(['/api/commissions', '/api/commissions/'], (req: Request, res: Response) => {
  const validation = validateCommissionBody((req.body ?? {}) as Record<string, unknown>);
  if (!validation.valid) {
    return res.status(400).json({ error: validation.error, fieldErrors: validation.fieldErrors });
  }

  try {
    const commissionCode = generateCode('CM', 'commissions');
    const d = validation.data;
    const result = db.prepare(`
      INSERT INTO commissions (
        commission_code, agent_name, policy_id, premium_amount,
        commission_percentage, commission_amount, commission_date, status
      )
      VALUES (?, ?, ?, ?, ?, ?, ?, ?)
    `).run(
      commissionCode,
      d.agent_name,
      d.policy_id,
      d.premium_amount,
      d.commission_percentage,
      d.commission_amount,
      d.commission_date,
      d.status
    );

    const created = db.prepare(`
      SELECT
        cm.*,
        p.policy_number,
        p.policy_name,
        c.id AS client_id,
        c.name AS client_name
      FROM commissions cm
      INNER JOIN policies p ON p.id = cm.policy_id
      INNER JOIN clients c ON c.id = p.client_id
      WHERE cm.id = ?
    `).get(Number(result.lastInsertRowid));
    res.status(201).json(created);
  } catch (err) {
    console.error('POST /api/commissions error:', err);
    res.status(500).json({ error: 'Unable to save the record. Please try again.' });
  }
});

app.put(['/api/commissions/:id', '/api/commissions/:id/'], (req: Request, res: Response) => {
  const id = parsePositiveId(req.params.id);
  if (!id) return res.status(400).json({ error: 'Invalid commission ID.' });

  const existing = db.prepare('SELECT id FROM commissions WHERE id = ?').get(id);
  if (!existing) return res.status(404).json({ error: 'Commission record not found.' });

  const validation = validateCommissionBody((req.body ?? {}) as Record<string, unknown>);
  if (!validation.valid) {
    return res.status(400).json({ error: validation.error, fieldErrors: validation.fieldErrors });
  }

  try {
    const d = validation.data;
    db.prepare(`
      UPDATE commissions
      SET agent_name = ?, policy_id = ?, premium_amount = ?, commission_percentage = ?,
          commission_amount = ?, commission_date = ?, status = ?, updated_at = datetime('now')
      WHERE id = ?
    `).run(
      d.agent_name,
      d.policy_id,
      d.premium_amount,
      d.commission_percentage,
      d.commission_amount,
      d.commission_date,
      d.status,
      id
    );

    const updated = db.prepare(`
      SELECT
        cm.*,
        p.policy_number,
        p.policy_name,
        c.id AS client_id,
        c.name AS client_name
      FROM commissions cm
      INNER JOIN policies p ON p.id = cm.policy_id
      INNER JOIN clients c ON c.id = p.client_id
      WHERE cm.id = ?
    `).get(id);
    res.json(updated);
  } catch (err) {
    console.error('PUT /api/commissions/:id error:', err);
    res.status(500).json({ error: 'Unable to update the record. Please try again.' });
  }
});

app.delete(['/api/commissions/:id', '/api/commissions/:id/'], (req: Request, res: Response) => {
  const id = parsePositiveId(req.params.id);
  if (!id) return res.status(400).json({ error: 'Invalid commission ID.' });

  try {
    const result = db.prepare('DELETE FROM commissions WHERE id = ?').run(id);
    if (result.changes === 0) return res.status(404).json({ error: 'Commission record not found.' });
    res.json({ message: 'Record deleted successfully.' });
  } catch (err) {
    console.error('DELETE /api/commissions/:id error:', err);
    res.status(500).json({ error: 'Unable to delete the record. Please try again.' });
  }
});

// Unknown API route fallback
app.use('/api', (_req: Request, res: Response) => {
  res.status(404).json({ error: 'API endpoint not found.' });
});

// JSON body parse error handler
app.use((err: unknown, _req: Request, res: Response, next: (e?: unknown) => void) => {
  if (err && typeof err === 'object' && 'type' in err && err.type === 'entity.parse.failed') {
    return res.status(400).json({ error: 'Invalid request payload.' });
  }
  next(err);
});

async function startServer() {
  const port = Number(process.env.PORT) || 3000;
  const isProd = process.env.NODE_ENV === 'production';

  if (!isProd) {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.resolve(distDir, 'index.html'));
    });
  }

  app.listen(port, '0.0.0.0', () => {
    console.log(`LIC Agent Portal server listening on http://localhost:${port}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
