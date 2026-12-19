import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import { Lead, Sale, Interaction, Influencer, DateRange, User, Role, EmployeeSales } from '@/types';
import { fakeApi } from '@/services/fakeApi';
import { API_BASE_URL, parseApiError } from '@/lib/api';
import { mapLeadFromApi, mapLeadsFromApi, salesFromLeads } from '@/lib/lead-api-map';

/** Coalesce parallel loadLeads calls with identical query options. */
const inflightLeadsLoads = new Map<string, Promise<void>>();

function leadsLoadKey(opts?: {
  salesExecutiveId?: string;
  paymentInfoShared?: 'true' | 'false';
}): string {
  return JSON.stringify(opts ?? {});
}

interface Store {
  user: User | null;
  role: Role | null;
  token: string | null;
  setUser: (user: User | null) => void;
  setRole: (role: Role | null) => void;
  setToken: (token: string | null) => void;
  logout: () => void;
  refreshSession: () => Promise<void>;

  _hasHydrated: boolean;
  setHasHydrated: (state: boolean) => void;

  leads: Lead[];
  sales: Sale[];
  interactions: Interaction[];
  influencers: Influencer[];
  users: User[];
  employeeSales: EmployeeSales[];
  dateRange: DateRange;
  setDateRange: (range: DateRange) => void;

  loadLeads: (opts?: { salesExecutiveId?: string; paymentInfoShared?: 'true' | 'false' }) => Promise<void>;
  loadSales: () => Promise<void>;
  loadInteractions: () => Promise<void>;
  loadInfluencers: () => Promise<void>;
  loadUsers: () => Promise<void>;
  loadEmployeeSales: () => Promise<void>;

  // UI state for modals
  isListModalOpen: boolean;
  modalLeads: Lead[];
  modalTitle: string;
  openListModal: (leads: Lead[], title: string) => void;
  closeListModal: () => void;

  // Detail modal state
  selectedItem: Lead | Sale | Interaction | Influencer | null;
  selectedItemType: 'lead' | 'sale' | 'interaction' | 'influencer' | null;
  isModalOpen: boolean;
  openModal: (item: Lead | Sale | Interaction | Influencer, type: 'lead' | 'sale' | 'interaction' | 'influencer') => void;
  closeModal: (open?: boolean) => void;

  addLead: (lead: Omit<Lead, 'id' | 'createdAt'>) => Promise<Lead>;
  updateLead: (id: string, updates: Partial<Lead>) => Promise<Lead>;
  retryAfterSalesSync: (leadId: string) => Promise<Lead>;
  logContactAttempt: (leadId: string) => Promise<Lead>;
  deleteLead: (id: string) => Promise<void>;
  deleteLeadsBulk: (ids: string[]) => Promise<{ deletedCount: number }>;

  addSale: (sale: Omit<Sale, 'id' | 'createdAt'>) => Promise<void>;

  addInfluencer: (influencer: Omit<Influencer, 'id' | 'sourceCodes'>) => Promise<void>;
  updateInfluencer: (id: string, updates: Partial<Influencer>) => Promise<void>;
  deleteInfluencer: (id: string) => Promise<void>;
  addSourceCode: (influencerId: string, code: string) => Promise<void>;
  updateSourceCodeStatus: (influencerId: string, code: string, status: 'ACTIVE' | 'INACTIVE') => Promise<void>;
  deleteSourceCode: (influencerId: string, code: string) => Promise<void>;
}

export const useStore = create<Store>()(
  persist(
    (set, get) => {
      const authFetch = async (url: string, options: RequestInit = {}) => {
        const { token, role, logout } = get();
        const headers: Record<string, string> = {
          'Content-Type': 'application/json',
          ...(options.headers as Record<string, string> | undefined),
        };
        if (token) {
          headers['Authorization'] = `Bearer ${token}`;
        }

        const response = await fetch(url, { ...options, headers });

        if (response.status === 401 || response.status === 403) {
          logout();
          if (typeof window !== 'undefined') {
            const target = role === 'ADMIN' ? '/admin/login' : '/login';
            window.location.href = target;
          }
          throw new Error('UNAUTHORIZED');
        }

        return response;
      };

      return {
        user: null,
        role: null,
        token: null,
        setUser: (user) => set({ user }),
        setRole: (role) => set({ role }),
        setToken: (token) => set({ token }),
        logout: () => set({ user: null, role: null, token: null, leads: [], sales: [] }),
        refreshSession: async () => {
          const { token } = get();
          if (!token) return;
          const response = await authFetch(`${API_BASE_URL}/auth/me`);
          if (!response.ok) return;
          const body = (await response.json()) as { user?: User };
          if (!body.user?.role) return;
          set({ user: body.user, role: body.user.role });
        },

        _hasHydrated: false,
        setHasHydrated: (state) => set({ _hasHydrated: state }),

        leads: [],
        sales: [],
        interactions: [],
        influencers: [],
        users: [],
        employeeSales: [],
        dateRange: {
          from: undefined,
          to: undefined,
        },
        setDateRange: (dateRange) => set({ dateRange }),

        // Modal state
        isListModalOpen: false,
        modalLeads: [],
        modalTitle: '',
        openListModal: (leads, title) => set({ isListModalOpen: true, modalLeads: leads, modalTitle: title }),
        closeListModal: () => set({ isListModalOpen: false, modalLeads: [], modalTitle: '' }),

        // Detail modal state
        selectedItem: null,
        selectedItemType: null,
        isModalOpen: false,
        openModal: (item, type) => set({ selectedItem: item, selectedItemType: type, isModalOpen: true }),
        closeModal: (open) => {
          if (open === false || open === undefined) {
            set({ isModalOpen: false, selectedItem: null, selectedItemType: null });
          }
        },

        loadInfluencers: async () => {
          try {
            const role = get().role;
            const url =
              role === 'ADMIN'
                ? `${API_BASE_URL}/admin/influencers`
                : `${API_BASE_URL}/sales/influencers`;
            const response = await authFetch(url);
            if (!response.ok) return;
            const data = await response.json();
            set({ influencers: Array.isArray(data) ? data.map((i: any) => ({ ...i, id: String(i.id || i._id) })) : [] });
          } catch (error) {
            console.error('Error loading influencers:', error);
          }
        },

        loadUsers: async () => {
          try {
            const response = await authFetch(`${API_BASE_URL}/admin/users`); // Assuming this endpoint
            if (!response.ok) return;
            const data = await response.json();
            set({ users: Array.isArray(data) ? data.map((u: any) => ({ ...u, id: String(u.id || u._id) })) : [] });
          } catch (error) {
            console.error('Error loading users:', error);
          }
        },

        loadEmployeeSales: async () => {
          try {
            const { dateRange } = get();
            const params = new URLSearchParams();
            if (dateRange?.from) params.set('startDate', new Date(dateRange.from).toISOString());
            if (dateRange?.to) params.set('endDate', new Date(dateRange.to).toISOString());
            const qs = params.toString();
            const url = qs ? `${API_BASE_URL}/admin/dashboard/employee-sales?${qs}` : `${API_BASE_URL}/admin/dashboard/employee-sales`;
            const response = await authFetch(url);
            if (!response.ok) return;
            const data = await response.json();
            const employees = Array.isArray(data?.employees) ? data.employees : [];

            const mapped: EmployeeSales[] = employees.map((e: any, index: number) => ({
              id: String(e.id || e._id || index),
              name: e.name ?? 'Unknown',
              sales: Number(e.sales ?? 0),
            }));

            set({ employeeSales: mapped });
          } catch (error) {
            console.error('Error loading employee sales:', error);
          }
        },

        loadLeads: async (opts) => {
          const key = leadsLoadKey(opts);
          const existing = inflightLeadsLoads.get(key);
          if (existing) return existing;

          const task = (async () => {
            try {
              let url = `${API_BASE_URL}/sales/leads`;
              const params = new URLSearchParams();
              if (opts?.salesExecutiveId) {
                params.set('salesExecutiveId', opts.salesExecutiveId);
              }
              if (opts?.paymentInfoShared !== undefined) {
                params.set('paymentInfoShared', opts.paymentInfoShared);
              }
              const qs = params.toString();
              if (qs) {
                url += `?${qs}`;
              }

              const response = await authFetch(url);
              if (!response.ok) return;
              const data = await response.json();
              const cleanData = mapLeadsFromApi(data);

              set({
                leads: cleanData,
                sales: salesFromLeads(cleanData),
              });
            } catch (error) {
              console.error('Error loading leads:', error);
            }
          })();

          inflightLeadsLoads.set(key, task);
          try {
            await task;
          } finally {
            if (inflightLeadsLoads.get(key) === task) {
              inflightLeadsLoads.delete(key);
            }
          }
        },

        /** Derives sales from in-memory leads (no second full /sales/leads download). */
        loadSales: async () => {
          const { leads } = get();
          if (leads.length === 0) {
            await get().loadLeads();
            return;
          }
          set({ sales: salesFromLeads(leads) });
        },

        loadInteractions: async () => {
          const data = await fakeApi.getInteractions();
          set({ interactions: data });
        },

        addLead: async (lead) => {
          try {
            const response = await authFetch(`${API_BASE_URL}/sales/leads`, {
              method: 'POST',
              body: JSON.stringify(lead),
            });

            if (!response.ok) {
              const body = await response.json().catch(() => ({}));
              const message = body?.message ?? `Request failed (${response.status})`;
              const err = new Error(Array.isArray(message) ? message.join('. ') : message) as Error & { leadId?: string };
              if (response.status === 409 && (body?.leadId ?? body?.leadid)) {
                err.leadId = String(body.leadId ?? body.leadid);
              }
              throw err;
            }
            const rawLead = await response.json();
            const newLead = {
              ...rawLead,
              id: String(rawLead.id || rawLead._id),
              gstCustomer: (rawLead.gstStatus === 'YES' || rawLead.gstStatus === 'APPLIED' || rawLead.gstStatus === 'APPLIED_THROUGH_US') || rawLead.gstCustomer === true
            };
            set((state) => ({ leads: [...state.leads, newLead] }));
            return newLead;
          } catch (error) {
            console.error('Error adding lead:', error);
            throw error;
          }
        },

        updateLead: async (id, updates) => {
          try {
            const { contactAttempts: _omit, contactAttemptLoggedToday: _omit2, ...rest } =
              updates as Partial<Lead>;
            void _omit;
            void _omit2;
            const response = await authFetch(`${API_BASE_URL}/sales/leads/${id}`, {
              method: 'PATCH',
              body: JSON.stringify(rest),
            });
            if (!response.ok) {
              const message = await parseApiError(response);
              throw new Error(message);
            }
            const raw = (await response.json()) as Record<string, unknown>;
            const updated = mapLeadFromApi(raw);
            set((state) => ({
              leads: state.leads.map((l) => (l.id === id ? { ...l, ...updated } : l)),
            }));
            await get().loadLeads();
            return updated;
          } catch (error) {
            console.error('Update lead error:', error);
            throw error;
          }
        },

        retryAfterSalesSync: async (leadId) => {
          const response = await authFetch(
            `${API_BASE_URL}/sales/leads/${leadId}/retry-after-sales-sync`,
            { method: 'POST' },
          );
          if (!response.ok) {
            const message = await parseApiError(response);
            throw new Error(message);
          }
          const raw = (await response.json()) as Record<string, unknown>;
          const updated = mapLeadFromApi(raw);
          set((state) => ({
            leads: state.leads.map((l) => (l.id === leadId ? { ...l, ...updated } : l)),
          }));
          return updated;
        },

        logContactAttempt: async (leadId) => {
          const response = await authFetch(
            `${API_BASE_URL}/sales/leads/${leadId}/contact-attempts`,
            { method: 'POST' },
          );
          if (!response.ok) {
            const message = await parseApiError(response);
            throw new Error(message);
          }
          const raw = (await response.json()) as Record<string, unknown>;
          const updated = mapLeadFromApi(raw);
          set((state) => ({
            leads: state.leads.map((l) => (l.id === leadId ? { ...l, ...updated } : l)),
          }));
          return updated;
        },

        deleteLead: async (id) => {
          try {
            const response = await authFetch(`${API_BASE_URL}/sales/leads/${id}`, {
              method: 'DELETE',
            });
            if (!response.ok) throw new Error('Failed to delete lead');
            await get().loadLeads();
          } catch (error) {
            console.error('Delete lead error:', error);
            throw error;
          }
        },

        deleteLeadsBulk: async (ids) => {
          const unique = [...new Set(ids.filter(Boolean))];
          if (!unique.length) return { deletedCount: 0 };
          const response = await authFetch(`${API_BASE_URL}/sales/leads/bulk-delete`, {
            method: 'POST',
            body: JSON.stringify({ ids: unique }),
          });
          if (!response.ok) {
            const message = await parseApiError(response);
            throw new Error(message);
          }
          const body = (await response.json()) as { deletedCount?: number };
          await get().loadLeads();
          return { deletedCount: body.deletedCount ?? unique.length };
        },

        addSale: async (sale) => {
          await fakeApi.createSale(sale);
          await get().loadLeads();
        },

        addInfluencer: async (influencer) => {
          await get().loadInfluencers();
        },

        updateInfluencer: async (id, updates) => {
          try {
            const response = await authFetch(`${API_BASE_URL}/admin/influencers/${id}`, {
              method: 'PUT',
              body: JSON.stringify(updates),
            });
            if (!response.ok) throw new Error('Failed to update influencer');
            await get().loadInfluencers();
          } catch (error) {
            console.error('Update influencer error:', error);
            throw error;
          }
        },

        deleteInfluencer: async (id) => {
          try {
            const response = await authFetch(`${API_BASE_URL}/admin/influencers/${id}`, {
              method: 'DELETE',
            });
            if (!response.ok) throw new Error('Failed to delete influencer');
            await get().loadInfluencers();
          } catch (error) {
            console.error('Delete influencer error:', error);
            throw error;
          }
        },

        addSourceCode: async (influencerId, code) => {
          try {
            const response = await authFetch(`${API_BASE_URL}/admin/influencers/${influencerId}/source-code`, {
              method: 'POST',
              body: JSON.stringify({ code }),
            });
            if (!response.ok) throw new Error('Failed to add source code');
            await get().loadInfluencers();
          } catch (error) {
            console.error('Add source code error:', error);
            throw error;
          }
        },

        updateSourceCodeStatus: async (influencerId, code, status: 'ACTIVE' | 'INACTIVE') => {
          try {
            const response = await authFetch(`${API_BASE_URL}/admin/influencers/${influencerId}/source-code/status`, {
              method: 'PUT',
              body: JSON.stringify({ code, status }),
            });
            if (!response.ok) throw new Error('Failed to update source code status');
            await get().loadInfluencers();
          } catch (error) {
            console.error('Update source code status error:', error);
            throw error;
          }
        },

        deleteSourceCode: async (influencerId, code) => {
          try {
            const params = new URLSearchParams();
            params.set('code', code);
            const response = await authFetch(`${API_BASE_URL}/admin/influencers/${influencerId}/source-code?${params.toString()}`, {
              method: 'DELETE',
            });
            if (!response.ok) throw new Error('Failed to delete source code');
            await get().loadInfluencers();
          } catch (error) {
            console.error('Delete source code error:', error);
            throw error;
          }
        },
      };
    },
    {
      name: 'lms-store',
      partialize: (state) => ({ user: state.user, role: state.role, token: state.token }),
      onRehydrateStorage: () => (state) => {
        state?.setHasHydrated(true);
      },
    }
  )
);
