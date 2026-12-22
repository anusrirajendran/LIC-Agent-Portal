import fs from 'node:fs';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';

const DATA_DIR = path.resolve(process.cwd(), 'data');
const DB_PATH = path.resolve(DATA_DIR, 'lic_portal.db');

if (!DB_PATH.startsWith(DATA_DIR + path.sep)) {
  throw new Error('Invalid database path configuration.');
}

if (!fs.existsSync(DATA_DIR)) {
  fs.mkdirSync(DATA_DIR, { recursive: true });
}

export const db = new DatabaseSync(DB_PATH);

db.exec(`PRAGMA journal_mode = WAL;`);
db.exec(`PRAGMA foreign_keys = ON;`);

export function initializeDatabase(): void {
  db.exec(`
    CREATE TABLE IF NOT EXISTS clients (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      client_code TEXT NOT NULL UNIQUE,
      name TEXT NOT NULL,
      dob TEXT NOT NULL,
      gender TEXT NOT NULL CHECK (gender IN ('Male', 'Female', 'Other')),
      email TEXT NOT NULL,
      phone TEXT NOT NULL,
      address TEXT NOT NULL,
      occupation TEXT NOT NULL,
      nominee_name TEXT NOT NULL,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      updated_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS policies (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      policy_code TEXT NOT NULL UNIQUE,
      client_id INTEGER NOT NULL,
      policy_number TEXT NOT NULL UNIQUE,
      policy_name TEXT NOT NULL,
      policy_type TEXT NOT NULL CHECK (
        policy_type IN (
          'Endowment',
          'Whole Life',
          'Money Back',
          'Term Assurance',
          'Pension Plan',
          'Child Plan',
          'ULIP'
        )
      ),
      start_date TEXT NOT NULL,
      end_date TEXT NOT NULL,
      term_years INTEGER NOT NULL CHECK (term_years > 0),
      premium_amount REAL NOT NULL CHECK (premium_amount > 0),
      sum_assured REAL NOT NULL CHECK (sum_assured > 0),
      payment_frequency TEXT NOT NULL CHECK (
        payment_frequency IN ('Monthly', 'Quarterly', 'Half-Yearly', 'Yearly')
      ),
      status TEXT NOT NULL CHECK (
        status IN ('Active', 'Pending', 'Expired', 'Surrendered')
      ),
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      updated_at TEXT NOT NULL DEFAULT (datetime('now')),
      FOREIGN KEY (client_id) REFERENCES clients(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS premiums (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      premium_code TEXT NOT NULL UNIQUE,
      policy_id INTEGER NOT NULL,
      amount REAL NOT NULL CHECK (amount > 0),
      due_date TEXT NOT NULL,
      payment_date TEXT,
      payment_mode TEXT CHECK (
        payment_mode IS NULL OR payment_mode IN ('Cash', 'UPI', 'Bank Transfer', 'Cheque')
      ),
      status TEXT NOT NULL CHECK (status IN ('Paid', 'Pending', 'Overdue')),
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      updated_at TEXT NOT NULL DEFAULT (datetime('now')),
      FOREIGN KEY (policy_id) REFERENCES policies(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS commissions (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      commission_code TEXT NOT NULL UNIQUE,
      agent_name TEXT NOT NULL,
      policy_id INTEGER NOT NULL,
      premium_amount REAL NOT NULL CHECK (premium_amount > 0),
      commission_percentage REAL NOT NULL CHECK (commission_percentage > 0 AND commission_percentage <= 100),
      commission_amount REAL NOT NULL CHECK (commission_amount >= 0),
      commission_date TEXT NOT NULL,
      status TEXT NOT NULL CHECK (status IN ('Pending', 'Approved', 'Paid')),
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      updated_at TEXT NOT NULL DEFAULT (datetime('now')),
      FOREIGN KEY (policy_id) REFERENCES policies(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS admin_profile (
      id INTEGER PRIMARY KEY CHECK (id = 1),
      full_name TEXT NOT NULL,
      role_title TEXT NOT NULL,
      agent_code TEXT NOT NULL,
      branch_name TEXT NOT NULL,
      branch_code TEXT NOT NULL,
      division TEXT NOT NULL,
      email TEXT NOT NULL,
      phone TEXT NOT NULL,
      office_address TEXT NOT NULL,
      license_number TEXT NOT NULL,
      default_commission_rate REAL NOT NULL DEFAULT 20 CHECK (default_commission_rate > 0 AND default_commission_rate <= 100),
      avatar_url TEXT,
      updated_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE INDEX IF NOT EXISTS idx_policies_client_id ON policies(client_id);
    CREATE INDEX IF NOT EXISTS idx_policies_status ON policies(status);
    CREATE INDEX IF NOT EXISTS idx_premiums_policy_id ON premiums(policy_id);
    CREATE INDEX IF NOT EXISTS idx_premiums_status ON premiums(status);
    CREATE INDEX IF NOT EXISTS idx_commissions_policy_id ON commissions(policy_id);
    CREATE INDEX IF NOT EXISTS idx_commissions_status ON commissions(status);
  `);

  const adminRow = db.prepare('SELECT id FROM admin_profile WHERE id = 1').get();
  if (!adminRow) {
    db.prepare(`
      INSERT INTO admin_profile (
        id, full_name, role_title, agent_code, branch_name, branch_code,
        division, email, phone, office_address, license_number,
        default_commission_rate, avatar_url
      )
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `).run(
      1,
      'Vikram Menon',
      'Senior LIC Advisor',
      'LIC-AGT-482910',
      'Indiranagar Branch',
      '714',
      'Bengaluru Division I',
      'vikram.menon@example.com',
      '9845001122',
      '100 Feet Road, Indiranagar, Bengaluru',
      'IRDAI-8842105',
      20,
      '/src/assets/images/avatar_lic_agent_1797917519962.jpg'
    );
  }

  const countRow = db.prepare('SELECT COUNT(*) AS count FROM clients').get() as { count: number };
  if (countRow.count === 0) {
    seedInitialData();
  }
}

export function generateCode(prefix: string, table: 'clients' | 'policies' | 'premiums' | 'commissions'): string {
  const row = db.prepare(`SELECT COALESCE(MAX(id), 0) AS max_id FROM ${table}`).get() as { max_id: number };
  const nextNumber = 1001 + row.max_id;
  return `${prefix}-${nextNumber}`;
}

function seedInitialData(): void {
  const insertClient = db.prepare(`
    INSERT INTO clients (client_code, name, dob, gender, email, phone, address, occupation, nominee_name)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);

  const clients: Array<[string, string, string, string, string, string, string, string, string]> = [
    [
      'CL-1001',
      'Rajeshwari Nair',
      '1984-06-14',
      'Female',
      'rajeshwari.nair@example.com',
      '9845123401',
      '42 Indiranagar 100 Feet Road, Bengaluru',
      'Senior Architect',
      'Vishwanath Nair',
    ],
    [
      'CL-1002',
      'Arjun Subramanian',
      '1979-11-03',
      'Male',
      'arjun.subramanian@example.com',
      '9840234512',
      '18 Besant Nagar 3rd Avenue, Chennai',
      'Chartered Accountant',
      'Meera Subramanian',
    ],
    [
      'CL-1003',
      'Priyanka Deshmukh',
      '1990-02-22',
      'Female',
      'priyanka.deshmukh@example.com',
      '9822345623',
      '75 Prabhat Road, Deccan Gymkhana, Pune',
      'Software Engineering Manager',
      'Sameer Deshmukh',
    ],
    [
      'CL-1004',
      'Karthikeya Reddy',
      '1987-09-18',
      'Male',
      'karthik.reddy@example.com',
      '9848456734',
      '109 Jubilee Hills Road No 36, Hyderabad',
      'Orthopedic Surgeon',
      'Ananya Reddy',
    ],
    [
      'CL-1005',
      'Deepak Kulkarni',
      '1973-04-29',
      'Male',
      'deepak.kulkarni@example.com',
      '9819567845',
      '12 Shivaji Park, Dadar West, Mumbai',
      'Manufacturing Director',
      'Sunita Kulkarni',
    ],
    [
      'CL-1006',
      'Neha Banerjee',
      '1993-12-08',
      'Female',
      'neha.banerjee@example.com',
      '9830678956',
      '27 Southern Avenue, Ballygunge, Kolkata',
      'Pediatric Dentist',
      'Rohan Banerjee',
    ],
  ];

  const clientIds: number[] = [];
  db.exec('BEGIN');
  try {
    for (const c of clients) {
      const res = insertClient.run(...c);
      clientIds.push(Number(res.lastInsertRowid));
    }

    const insertPolicy = db.prepare(`
      INSERT INTO policies (
        policy_code, client_id, policy_number, policy_name, policy_type,
        start_date, end_date, term_years, premium_amount, sum_assured,
        payment_frequency, status
      )
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);

    const policies: Array<[string, number, string, string, string, string, string, number, number, number, string, string]> = [
      ['PL-1001', clientIds[0], 'LIC-904812301', 'New Jeevan Anand', 'Endowment', '2022-04-15', '2042-04-15', 20, 48500, 1000000, 'Yearly', 'Active'],
      ['PL-1002', clientIds[0], 'LIC-904812302', 'Amritbaal Child Plan', 'Child Plan', '2024-01-10', '2040-01-10', 16, 15200, 800000, 'Quarterly', 'Active'],
      ['PL-1003', clientIds[1], 'LIC-904812303', 'Jeevan Umang', 'Whole Life', '2021-07-01', '2046-07-01', 25, 62000, 1500000, 'Yearly', 'Active'],
      ['PL-1004', clientIds[2], 'LIC-904812304', 'Jeevan Labh', 'Endowment', '2023-03-20', '2044-03-20', 21, 24800, 1200000, 'Half-Yearly', 'Active'],
      ['PL-1005', clientIds[3], 'LIC-904812305', 'New Tech Term', 'Term Assurance', '2025-11-05', '2055-11-05', 30, 18400, 5000000, 'Yearly', 'Pending'],
      ['PL-1006', clientIds[4], 'LIC-904812306', 'Jeevan Akshay VII', 'Pension Plan', '2016-05-12', '2026-05-12', 10, 85000, 2000000, 'Yearly', 'Expired'],
      ['PL-1007', clientIds[4], 'LIC-904812307', 'New Money Back 20 Yrs', 'Money Back', '2020-08-18', '2040-08-18', 20, 32500, 750000, 'Half-Yearly', 'Surrendered'],
      ['PL-1008', clientIds[5], 'LIC-904812308', 'Bima Jyoti', 'Endowment', '2024-09-25', '2039-09-25', 15, 29000, 900000, 'Quarterly', 'Active'],
    ];

    const policyIds: number[] = [];
    for (const p of policies) {
      const res = insertPolicy.run(...p);
      policyIds.push(Number(res.lastInsertRowid));
    }

    const insertPremium = db.prepare(`
      INSERT INTO premiums (premium_code, policy_id, amount, due_date, payment_date, payment_mode, status)
      VALUES (?, ?, ?, ?, ?, ?, ?)
    `);

    const premiums: Array<[string, number, number, string, string | null, string | null, string]> = [
      ['PR-1001', policyIds[0], 48500, '2026-04-15', '2026-04-12', 'Bank Transfer', 'Paid'],
      ['PR-1002', policyIds[0], 48500, '2027-04-15', null, null, 'Pending'],
      ['PR-1003', policyIds[1], 15200, '2026-10-10', '2026-10-08', 'UPI', 'Paid'],
      ['PR-1004', policyIds[1], 15200, '2026-12-10', null, null, 'Overdue'],
      ['PR-1005', policyIds[2], 62000, '2026-07-01', '2026-06-29', 'Cheque', 'Paid'],
      ['PR-1006', policyIds[2], 62000, '2026-12-28', null, null, 'Pending'],
      ['PR-1007', policyIds[3], 24800, '2026-09-20', '2026-09-18', 'UPI', 'Paid'],
      ['PR-1008', policyIds[3], 24800, '2026-11-20', null, null, 'Overdue'],
      ['PR-1009', policyIds[4], 18400, '2026-12-30', null, null, 'Pending'],
      ['PR-1010', policyIds[5], 85000, '2025-05-12', '2025-05-10', 'Bank Transfer', 'Paid'],
      ['PR-1011', policyIds[7], 29000, '2026-09-25', '2026-09-24', 'Cash', 'Paid'],
      ['PR-1012', policyIds[7], 29000, '2026-12-05', null, null, 'Overdue'],
    ];

    for (const pr of premiums) {
      insertPremium.run(...pr);
    }

    const insertCommission = db.prepare(`
      INSERT INTO commissions (
        commission_code, agent_name, policy_id, premium_amount,
        commission_percentage, commission_amount, commission_date, status
      )
      VALUES (?, ?, ?, ?, ?, ?, ?, ?)
    `);

    const commissions: Array<[string, string, number, number, number, string, string]> = [
      ['CM-1001', 'Vikram Menon', policyIds[0], 48500, 25, '2026-04-20', 'Paid'],
      ['CM-1002', 'Vikram Menon', policyIds[1], 15200, 20, '2026-10-15', 'Paid'],
      ['CM-1003', 'Vikram Menon', policyIds[2], 62000, 25, '2026-07-08', 'Paid'],
      ['CM-1004', 'Vikram Menon', policyIds[3], 24800, 17.5, '2026-09-26', 'Approved'],
      ['CM-1005', 'Vikram Menon', policyIds[4], 18400, 15, '2026-12-10', 'Pending'],
      ['CM-1006', 'Vikram Menon', policyIds[5], 85000, 7.5, '2025-05-18', 'Paid'],
      ['CM-1007', 'Vikram Menon', policyIds[7], 29000, 22, '2026-10-02', 'Approved'],
    ];

    for (const cm of commissions) {
      const calculatedAmount = Math.round((cm[3] * cm[4]) * 100) / 10000;
      insertCommission.run(cm[0], cm[1], cm[2], cm[3], cm[4], calculatedAmount, cm[5], cm[6]);
    }

    db.exec('COMMIT');
  } catch (err) {
    db.exec('ROLLBACK');
    throw err;
  }
}
