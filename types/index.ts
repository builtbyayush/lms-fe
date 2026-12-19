import type {
  ConversionProductPlan,
  MarketplacePlatform,
  PlatformScope,
} from '@/lib/conversion-options';

export interface LeadNote {
  text: string;
  createdAt: string | null;
  createdBy?: string | null;
}

export type Role = 'ADMIN' | 'NON_ADMIN';

export interface User {
  id: string;
  name: string;
  email: string;
  role: Role;
}

export interface Influencer {
  id: string;
  name: string;
  sourceCodes: SourceCode[];
}

export interface SourceCode {
  id: string;
  code: string;
  status: 'ACTIVE' | 'INACTIVE';
  createdAt: string;
  updatedAt: string;
  activatedAt?: string;
}

export interface Lead {
  id: string;
  mobile: string;
  name: string;
  state: string;
  city?: string;
  address?: string;
  pincode?: string;
  email?: string;
  gstin?: string;
  companyName?: string;
  influencerId: string;
  sourceCode?: string;
  callStatus: 'CONNECTED' | 'NOT_CONNECTED' | 'BUSY' | 'WRONG_NUMBER';
  rating: number | null;
  notes?: string;
  notesHistory?: LeadNote[];
  followUpDate: string | null;
  /** Total contact attempts logged for this lead (server-managed). */
  contactAttempts?: number;
  /** Whether the current user already logged an attempt for this lead today (IST). */
  contactAttemptLoggedToday?: boolean;
  converted: boolean;
  gst?: boolean;
  gstStatus?: 'YES' | 'NO' | 'APPLIED' | 'APPLIED_THROUGH_US';
  gstCustomer?: boolean;
  salesAmount?: number | null;
  /** Collected so far. Null on older converted rows means treated as fully paid. */
  amountPaid?: number | null;
  /** Remaining balance returned by the API. */
  pendingAmount?: number;
  /** Whether payment-related details have been shared with the lead */
  paymentInfoShared?: boolean;
  /** ISO timestamp when the lead was first converted; used for month-wise conversion reporting */
  conversionDate?: string | null;
  conversionProductPlan?: ConversionProductPlan;
  marketplacePlatforms?: MarketplacePlatform[];
  platformScope?: PlatformScope | null;
  afterSalesSyncStatus?: 'pending' | 'synced' | 'failed' | 'skipped' | null;
  afterSalesSyncError?: string | null;
  afterSalesLastSyncAt?: string | null;
  createdAt: string;
  updatedAt: string;
  createdBy?: string;
}

export interface DateRange {
  from: Date | undefined;
  to: Date | undefined;
}

export type Interaction = LeadInteraction;

export interface LeadInteraction {
  id: string;
  leadId: string;
  interactionType: 'CALL' | 'FOLLOW_UP' | 'CONVERSION';
  notes: string;
  createdAt: string;
}

export interface Sale {
  id: string;
  leadId: string;
  influencerId: string;
  amount: number;
  amountPaid?: number;
  pendingAmount?: number;
  gst: boolean;
  saleDate: string;
  createdAt: string;
}

export interface EmployeeSales {
  id: string;
  name: string;
  sales: number;
}
