export type Gender = 'Male' | 'Female' | 'Other';

export type PolicyType =
  | 'Endowment'
  | 'Whole Life'
  | 'Money Back'
  | 'Term Assurance'
  | 'Pension Plan'
  | 'Child Plan'
  | 'ULIP';

export type PaymentFrequency = 'Monthly' | 'Quarterly' | 'Half-Yearly' | 'Yearly';

export type PolicyStatus = 'Active' | 'Pending' | 'Expired' | 'Surrendered';

export type PaymentMode = 'Cash' | 'UPI' | 'Bank Transfer' | 'Cheque';

export type PaymentStatus = 'Paid' | 'Pending' | 'Overdue';

export type CommissionStatus = 'Pending' | 'Approved' | 'Paid';

export const GENDER_OPTIONS: readonly Gender[] = ['Male', 'Female', 'Other'];

export const POLICY_TYPE_OPTIONS: readonly PolicyType[] = [
  'Endowment',
  'Whole Life',
  'Money Back',
  'Term Assurance',
  'Pension Plan',
  'Child Plan',
  'ULIP',
];

export const PAYMENT_FREQUENCY_OPTIONS: readonly PaymentFrequency[] = [
  'Monthly',
  'Quarterly',
  'Half-Yearly',
  'Yearly',
];

export const POLICY_STATUS_OPTIONS: readonly PolicyStatus[] = [
  'Active',
  'Pending',
  'Expired',
  'Surrendered',
];

export const PAYMENT_MODE_OPTIONS: readonly PaymentMode[] = [
  'Cash',
  'UPI',
  'Bank Transfer',
  'Cheque',
];

export const PAYMENT_STATUS_OPTIONS: readonly PaymentStatus[] = [
  'Paid',
  'Pending',
  'Overdue',
];

export const COMMISSION_STATUS_OPTIONS: readonly CommissionStatus[] = [
  'Pending',
  'Approved',
  'Paid',
];

export interface ClientRecord {
  id: number;
  client_code: string;
  name: string;
  dob: string;
  gender: Gender;
  email: string;
  phone: string;
  address: string;
  occupation: string;
  nominee_name: string;
  policy_count: number;
  created_at: string;
  updated_at: string;
}

export interface ClientPayload {
  name: string;
  dob: string;
  gender: Gender;
  email: string;
  phone: string;
  address: string;
  occupation: string;
  nominee_name: string;
}

export interface PolicyRecord {
  id: number;
  policy_code: string;
  client_id: number;
  client_name: string;
  client_phone: string;
  policy_number: string;
  policy_name: string;
  policy_type: PolicyType;
  start_date: string;
  end_date: string;
  term_years: number;
  premium_amount: number;
  sum_assured: number;
  payment_frequency: PaymentFrequency;
  status: PolicyStatus;
  created_at: string;
  updated_at: string;
}

export interface PolicyPayload {
  client_id: number;
  policy_number: string;
  policy_name: string;
  policy_type: PolicyType;
  start_date: string;
  end_date: string;
  term_years: number;
  premium_amount: number;
  sum_assured: number;
  payment_frequency: PaymentFrequency;
  status: PolicyStatus;
}

export interface PremiumRecord {
  id: number;
  premium_code: string;
  policy_id: number;
  policy_number: string;
  policy_name: string;
  client_id: number;
  client_name: string;
  amount: number;
  due_date: string;
  payment_date: string | null;
  payment_mode: PaymentMode | null;
  status: PaymentStatus;
  created_at: string;
  updated_at: string;
}

export interface PremiumPayload {
  policy_id: number;
  amount: number;
  due_date: string;
  payment_date: string | null;
  payment_mode: PaymentMode | null;
  status: PaymentStatus;
}

export interface CommissionRecord {
  id: number;
  commission_code: string;
  agent_name: string;
  policy_id: number;
  policy_number: string;
  policy_name: string;
  client_id: number;
  client_name: string;
  premium_amount: number;
  commission_percentage: number;
  commission_amount: number;
  commission_date: string;
  status: CommissionStatus;
  created_at: string;
  updated_at: string;
}

export interface CommissionPayload {
  agent_name: string;
  policy_id: number;
  premium_amount: number;
  commission_percentage: number;
  commission_date: string;
  status: CommissionStatus;
}

export interface DashboardSummary {
  total_clients: number;
  total_policies: number;
  active_policies: number;
  pending_premiums_count: number;
  overdue_premiums_count: number;
  pending_premiums_amount: number;
  overdue_premiums_amount: number;
  paid_premiums_amount: number;
  total_commission_earned: number;
  pending_commission_amount: number;
  approved_commission_amount: number;
  paid_commission_amount: number;
  policy_status_breakdown: Array<{ status: PolicyStatus; count: number }>;
  premium_status_breakdown: Array<{ status: PaymentStatus; count: number; amount: number }>;
  commission_status_breakdown: Array<{ status: CommissionStatus; count: number; amount: number }>;
  attention_premiums: PremiumRecord[];
  recent_policies: PolicyRecord[];
  recent_commissions: CommissionRecord[];
}

export interface AdminProfile {
  id: number;
  full_name: string;
  role_title: string;
  agent_code: string;
  branch_name: string;
  branch_code: string;
  division: string;
  email: string;
  phone: string;
  office_address: string;
  license_number: string;
  default_commission_rate: number;
  avatar_url: string | null;
  updated_at: string;
}

export interface AdminProfilePayload {
  full_name: string;
  role_title: string;
  agent_code: string;
  branch_name: string;
  branch_code: string;
  division: string;
  email: string;
  phone: string;
  office_address: string;
  license_number: string;
  default_commission_rate: number;
  avatar_url: string | null;
}

export interface ApiErrorResponse {
  error: string;
  fieldErrors?: Record<string, string>;
}
