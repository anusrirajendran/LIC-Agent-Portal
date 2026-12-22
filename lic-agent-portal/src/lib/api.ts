import type {
  AdminProfile,
  AdminProfilePayload,
  ApiErrorResponse,
  ClientPayload,
  ClientRecord,
  CommissionPayload,
  CommissionRecord,
  DashboardSummary,
  PolicyPayload,
  PolicyRecord,
  PremiumPayload,
  PremiumRecord,
} from '../shared/types.ts';

export class ApiRequestError extends Error {
  status: number;
  fieldErrors: Record<string, string>;

  constructor(message: string, status: number, fieldErrors?: Record<string, string>) {
    super(message);
    this.name = 'ApiRequestError';
    this.status = status;
    this.fieldErrors = fieldErrors ?? {};
  }
}

async function request<T>(path: string, options?: RequestInit): Promise<T> {
  let response: Response;
  try {
    response = await fetch(path, {
      ...options,
      headers: {
        'Content-Type': 'application/json',
        ...(options?.headers ?? {}),
      },
    });
  } catch {
    throw new ApiRequestError('Unable to reach the server. Please check your connection and try again.', 0);
  }

  let data: unknown = null;
  try {
    data = await response.json();
  } catch {
    // Non-JSON response
  }

  if (!response.ok) {
    const errPayload = (data ?? {}) as Partial<ApiErrorResponse>;
    throw new ApiRequestError(
      errPayload.error || 'Unable to save the record. Please try again.',
      response.status,
      errPayload.fieldErrors
    );
  }

  return data as T;
}

function buildQuery(params: Record<string, string | number | undefined>): string {
  const sp = new URLSearchParams();
  for (const [key, value] of Object.entries(params)) {
    if (value !== undefined && String(value).trim() !== '') {
      sp.set(key, String(value).trim());
    }
  }
  const qs = sp.toString();
  return qs ? `?${qs}` : '';
}

export const api = {
  getDashboard(): Promise<DashboardSummary> {
    return request<DashboardSummary>('/api/dashboard/');
  },

  // Clients
  getClients(search?: string): Promise<ClientRecord[]> {
    return request<ClientRecord[]>(`/api/clients/${buildQuery({ search })}`);
  },
  createClient(payload: ClientPayload): Promise<ClientRecord> {
    return request<ClientRecord>('/api/clients/', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },
  updateClient(id: number, payload: ClientPayload): Promise<ClientRecord> {
    return request<ClientRecord>(`/api/clients/${id}/`, {
      method: 'PUT',
      body: JSON.stringify(payload),
    });
  },
  deleteClient(id: number): Promise<{ message: string }> {
    return request<{ message: string }>(`/api/clients/${id}/`, {
      method: 'DELETE',
    });
  },

  // Policies
  getPolicies(params?: { search?: string; status?: string; client_id?: number }): Promise<PolicyRecord[]> {
    return request<PolicyRecord[]>(
      `/api/policies/${buildQuery({
        search: params?.search,
        status: params?.status,
        client_id: params?.client_id,
      })}`
    );
  },
  createPolicy(payload: PolicyPayload): Promise<PolicyRecord> {
    return request<PolicyRecord>('/api/policies/', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },
  updatePolicy(id: number, payload: PolicyPayload): Promise<PolicyRecord> {
    return request<PolicyRecord>(`/api/policies/${id}/`, {
      method: 'PUT',
      body: JSON.stringify(payload),
    });
  },
  deletePolicy(id: number): Promise<{ message: string }> {
    return request<{ message: string }>(`/api/policies/${id}/`, {
      method: 'DELETE',
    });
  },

  // Premiums
  getPremiums(params?: { search?: string; status?: string }): Promise<PremiumRecord[]> {
    return request<PremiumRecord[]>(
      `/api/premiums/${buildQuery({
        search: params?.search,
        status: params?.status,
      })}`
    );
  },
  createPremium(payload: PremiumPayload): Promise<PremiumRecord> {
    return request<PremiumRecord>('/api/premiums/', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },
  updatePremium(id: number, payload: PremiumPayload): Promise<PremiumRecord> {
    return request<PremiumRecord>(`/api/premiums/${id}/`, {
      method: 'PUT',
      body: JSON.stringify(payload),
    });
  },
  deletePremium(id: number): Promise<{ message: string }> {
    return request<{ message: string }>(`/api/premiums/${id}/`, {
      method: 'DELETE',
    });
  },

  // Commissions
  getCommissions(params?: { search?: string; status?: string }): Promise<CommissionRecord[]> {
    return request<CommissionRecord[]>(
      `/api/commissions/${buildQuery({
        search: params?.search,
        status: params?.status,
      })}`
    );
  },
  createCommission(payload: CommissionPayload): Promise<CommissionRecord> {
    return request<CommissionRecord>('/api/commissions/', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },
  updateCommission(id: number, payload: CommissionPayload): Promise<CommissionRecord> {
    return request<CommissionRecord>(`/api/commissions/${id}/`, {
      method: 'PUT',
      body: JSON.stringify(payload),
    });
  },
  deleteCommission(id: number): Promise<{ message: string }> {
    return request<{ message: string }>(`/api/commissions/${id}/`, {
      method: 'DELETE',
    });
  },

  // Admin Profile
  getAdminProfile(): Promise<AdminProfile> {
    return request<AdminProfile>('/api/admin/profile/');
  },
  updateAdminProfile(payload: AdminProfilePayload): Promise<AdminProfile> {
    return request<AdminProfile>('/api/admin/profile/', {
      method: 'PUT',
      body: JSON.stringify(payload),
    });
  },
};
