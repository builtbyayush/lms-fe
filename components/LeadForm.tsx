'use client';

import { useState, useEffect, useLayoutEffect, useRef, useMemo } from 'react';
import { useRouter } from 'next/navigation';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import * as z from 'zod';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { Calendar } from '@/components/ui/calendar';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';
import { useStore } from '@/store';
import { API_BASE_URL } from '@/lib/api';
import { format } from 'date-fns';
import { CalendarIcon, Star, CheckCircle, Loader2, Info, PhoneCall } from 'lucide-react';
import { Checkbox } from '@/components/ui/checkbox';
import { RadioGroup, RadioGroupItem } from '@/components/ui/radio-group';
import { FollowUpNotesHistory } from '@/components/FollowUpNotesHistory';
import { Influencer, Lead } from '@/types';
import { cn, selectZeroDraft } from '@/lib/utils';
import { useLeadFormBootstrap } from '@/hooks/useLeadFormBootstrap';
import {
  extractId,
  gstStatuses,
  leadCallStatuses,
  mapLeadToFormValues,
} from '@/lib/lead-form-map';
import {
  checkLeadMobileAvailability,
  fetchLeadById,
  otherOwnerLeadMessage,
} from '@/lib/check-lead-mobile';
import {
  conversionProductPlans,
  conversionProductPlanLabels,
  marketplacePlatforms,
  marketplacePlatformLabels,
  platformScopes,
  type MarketplacePlatform,
  type PlatformScope,
} from '@/lib/conversion-options';

const toId = extractId;

const states = [
  'Andhra Pradesh', 'Arunachal Pradesh', 'Assam', 'Bihar', 'Chhattisgarh',
  'Goa', 'Gujarat', 'Haryana', 'Himachal Pradesh', 'Jharkhand',
  'Karnataka', 'Kerala', 'Madhya Pradesh', 'Maharashtra', 'Manipur',
  'Meghalaya', 'Mizoram', 'Nagaland', 'Odisha', 'Punjab',
  'Rajasthan', 'Sikkim', 'Tamil Nadu', 'Telangana', 'Tripura',
  'Uttar Pradesh', 'Uttarakhand', 'West Bengal', 'Delhi', 'Jammu and Kashmir'
];

const GST_LABELS: Record<(typeof gstStatuses)[number], string> = {
  NO: 'No',
  YES: 'Yes',
  APPLIED: 'Applied',
  APPLIED_THROUGH_US: 'Applied Through Us',
};

const leadSchema = z.object({
  mobile: z.string().min(10, 'Mobile is too short').max(15, 'Mobile is too long'),
  name: z.string().optional(),
  state: z.string().optional(),
  city: z.string().optional(),
  address: z.string().optional(),
  pincode: z.string().optional(),
  email: z.string().email('Invalid email address').or(z.literal('')),
  gstin: z.string().optional(),
  companyName: z.string().optional(),
  influencerId: z.string().min(1, 'Please select an influencer'),
  sourceCode: z.string().optional(),
  callStatus: z.enum(leadCallStatuses).or(z.literal('')).refine((v) => v !== '', 'Please select call status'),
  rating: z.number().min(1).max(5).nullable().optional(),
  notes: z.string().optional(),
  followUpDate: z.date().nullable().optional(),
  converted: z.boolean(),
  salesAmount: z.number().min(0).optional().nullable(),
  amountPaid: z.number().min(0).optional().nullable(),
  gstStatus: z.enum(gstStatuses).default('NO'),
  paymentInfoShared: z.boolean().default(false),
  conversionProductPlan: z
    .enum(conversionProductPlans)
    .or(z.literal(''))
    .optional(),
  marketplacePlatforms: z.array(z.enum(marketplacePlatforms)).default([]),
  platformScope: z.enum(platformScopes).or(z.literal('')).optional(),
}).superRefine((data, ctx) => {
  if (!data.followUpDate) {
    ctx.addIssue({
      code: z.ZodIssueCode.custom,
      message: 'Follow-up date is required',
      path: ['followUpDate'],
    });
  }
  if (data.converted) {
    if (!data.email?.trim()) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: 'Email is required when converting',
        path: ['email'],
      });
    }
    if (!data.state?.trim()) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: 'State is required when converting',
        path: ['state'],
      });
    }
    if (!data.city?.trim()) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: 'City is required when converting',
        path: ['city'],
      });
    }
    if (!data.address?.trim()) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: 'Billing / home address is required when converting',
        path: ['address'],
      });
    }
    if (!data.pincode?.trim()) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: 'Pincode is required when converting',
        path: ['pincode'],
      });
    }
    if (data.gstStatus === 'YES' && !/^[0-9A-Za-z]{15}$/.test(String(data.gstin || '').trim())) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: 'Enter the 15-character GSTIN',
        path: ['gstin'],
      });
    }
    if (!data.platformScope) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: 'Select single-platform or all-platform scope',
        path: ['platformScope'],
      });
    }
    if (!data.conversionProductPlan) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: 'Select a product / plan for this conversion',
        path: ['conversionProductPlan'],
      });
    }
    if (data.platformScope === 'single' && data.marketplacePlatforms?.length !== 1) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: 'Select exactly one marketplace platform',
        path: ['marketplacePlatforms'],
      });
    }
    if (data.platformScope === 'all' && data.marketplacePlatforms?.length !== marketplacePlatforms.length) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: 'All-platform scope includes Amazon, Flipkart, and Meesho',
        path: ['marketplacePlatforms'],
      });
    }
    const amt = data.salesAmount;
    if (amt == null || Number(amt) <= 0) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: 'Sale amount is required when converting',
        path: ['salesAmount'],
      });
    }
    const paid = data.amountPaid == null || Number.isNaN(Number(data.amountPaid)) ? 0 : Number(data.amountPaid);
    if (amt != null && paid > Number(amt)) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: 'Amount paid cannot exceed the sale amount',
        path: ['amountPaid'],
      });
    }
  }
  if (data.callStatus === 'WRONG_NUMBER') return;
  const r = data.rating;
  if (r == null || r < 1 || r > 5) {
    ctx.addIssue({
      code: z.ZodIssueCode.custom,
      message: 'Please select a rating from 1 to 5 stars',
      path: ['rating'],
    });
  }
});

type LeadFormData = z.input<typeof leadSchema>;

interface LeadFormProps {
  initialMobile?: string;
  initialData?: Lead;
  onSuccess?: () => void;
  onCancel?: () => void;
  showCardWrapper?: boolean;
}

export function LeadForm({ initialMobile, initialData, onSuccess, onCancel, showCardWrapper = true }: LeadFormProps) {
  const router = useRouter();
  const { influencers, addLead, updateLead, retryAfterSalesSync, logContactAttempt, loadLeads, role, token } =
    useStore();
  const [planPrices, setPlanPrices] = useState<Partial<Record<string, number>>>({});
  const bootstrap = useLeadFormBootstrap(initialData?.id);

  const [originalLead, setOriginalLead] = useState<Lead | null>(null);
  const [discoveredLead, setDiscoveredLead] = useState<Lead | null>(null);
  const [showAlert, setShowAlert] = useState(false);
  const [showConfirmDialog, setShowConfirmDialog] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [attemptError, setAttemptError] = useState<string | null>(null);
  const [attemptLogging, setAttemptLogging] = useState(false);
  const [mobileDuplicateMessage, setMobileDuplicateMessage] = useState<string | null>(null);
  const [mobileCheckPending, setMobileCheckPending] = useState(false);
  const [influencerReadOnly, setInfluencerReadOnly] = useState(false);
  /** Bumped after RHF `reset` so Radix Select trees remount and pick up programmatic values. */
  const [selectMountKey, setSelectMountKey] = useState(0);
  const [afterSalesSyncMeta, setAfterSalesSyncMeta] = useState<{
    status?: Lead['afterSalesSyncStatus'];
    error?: string | null;
    lastSyncAt?: string | null;
  }>({});
  const [retryingAfterSales, setRetryingAfterSales] = useState(false);

  const hydrationKeyRef = useRef<string | null>(null);
  const discoverySnapshotRef = useRef<{ mobileDigits: string; leadId: string } | null>(null);

  /** If the lead references an influencer not in the list (e.g. inactive, different API), still render a row so the Select can show the value. */
  const influencersForForm = useMemo((): Influencer[] => {
    const fromBootstrap =
      bootstrap.status === 'ready' && bootstrap.lead ? bootstrap.lead : null;
    const refLead = fromBootstrap ?? originalLead ?? discoveredLead;
    const targetId = extractId(refLead?.influencerId);
    if (!targetId) return influencers;
    if (influencers.some((i) => toId(i.id) === targetId)) return influencers;
    const code = refLead?.sourceCode;
    const now = new Date().toISOString();
    const synthetic: Influencer = {
      id: targetId,
      name: 'Linked channel (legacy)',
      sourceCodes: code
        ? [
            {
              id: 'legacy:source',
              code: String(code),
              status: 'INACTIVE',
              createdAt: now,
              updatedAt: now,
            },
          ]
        : [],
    };
    return [...influencers, synthetic];
  }, [influencers, bootstrap, originalLead, discoveredLead]);

  const {
    register,
    handleSubmit,
    getValues,
    setValue,
    reset,
    watch,
    formState: { errors },
    setError,
  } = useForm<LeadFormData>({
    resolver: zodResolver(leadSchema),
    defaultValues: {
      mobile: initialMobile || initialData?.mobile || '',
      name: '',
      state: '',
      city: '',
      address: '',
      pincode: '',
      email: '',
      gstin: '',
      companyName: '',
      influencerId: '',
      sourceCode: '',
      callStatus: '',
      rating: null,
      notes: '',
      followUpDate: null,
      converted: false,
      salesAmount: null,
      amountPaid: null,
      gstStatus: 'NO',
      paymentInfoShared: false,
      conversionProductPlan: '',
      marketplacePlatforms: [],
      platformScope: '',
    },
  });

  const mobile = watch('mobile');
  const converted = watch('converted');
  const followUpDate = watch('followUpDate');
  const rating = watch('rating');
  const gstStatus = watch('gstStatus');
  const paymentInfoShared = watch('paymentInfoShared');
  const stateField = watch('state');
  const influencerIdField = watch('influencerId');
  const conversionProductPlan = watch('conversionProductPlan');
  const platformScope = watch('platformScope');
  const salesAmountWatch = watch('salesAmount');
  const amountPaidWatch = watch('amountPaid');
  const pendingPreview = Math.max(
    0,
    (Number(salesAmountWatch) || 0) - (Number(amountPaidWatch) || 0),
  );

  useEffect(() => {
    if (!token) return;
    let cancelled = false;
    (async () => {
      try {
        const res = await fetch(`${API_BASE_URL}/sales/leads/conversion-options`, {
          headers: { Authorization: `Bearer ${token}` },
        });
        if (!res.ok || cancelled) return;
        const body = (await res.json()) as {
          productPlans?: { id: string; price?: number }[];
        };
        const next: Partial<Record<string, number>> = {};
        for (const plan of body.productPlans ?? []) {
          if (plan?.id) next[plan.id] = Number(plan.price ?? 0);
        }
        if (!cancelled) setPlanPrices(next);
      } catch {
        /* prices stay empty; sale amount remains manual */
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [token]);
  const selectedPlatforms = watch('marketplacePlatforms') ?? [];

  const syncLeadMeta = (lead: Lead | null | undefined) => {
    if (!lead) return;
    setAfterSalesSyncMeta({
      status: lead.afterSalesSyncStatus ?? undefined,
      error: lead.afterSalesSyncError ?? null,
      lastSyncAt: lead.afterSalesLastSyncAt ?? null,
    });
  };

  /** DB may store a state string not in the static list; Radix must have a matching <SelectItem />. */
  const stateListForSelect = useMemo((): string[] => {
    const t = (stateField || '').trim();
    if (t && !states.includes(t)) {
      return [t, ...states];
    }
    return [...states];
  }, [stateField]);

  useEffect(() => {
    if (bootstrap.status === 'loading') {
      hydrationKeyRef.current = null;
    }
  }, [bootstrap.status]);

  /**
   * Single hydration pass after bootstrap: edit = API lead + influencer options in store; create = empty row.
   * useLayoutEffect so RHF + Radix Select see populated values in the same frame (avoids a wipe race with
   * a plain useEffect and clearing source on stale influencerId).
   */
  useLayoutEffect(() => {
    if (bootstrap.status !== 'ready') return;

    if (bootstrap.lead) {
      const lead = bootstrap.lead;
      const key = `edit:${lead.id}:${String(lead.updatedAt ?? '')}`;
      if (hydrationKeyRef.current === key) return;
      hydrationKeyRef.current = key;

      const infList = useStore.getState().influencers;
      const values = mapLeadToFormValues(lead, infList);
      setOriginalLead(lead);
      setDiscoveredLead(null);
      setShowAlert(false);
      setInfluencerReadOnly(!!lead.influencerId);
      reset({ ...values, notes: '' });
      syncLeadMeta(lead);
      setSelectMountKey((k) => k + 1);
      return;
    }

    const createKey = 'create';
    if (hydrationKeyRef.current === createKey) return;
    hydrationKeyRef.current = createKey;

    setOriginalLead(null);
    setDiscoveredLead(null);
    setShowAlert(false);
    setInfluencerReadOnly(false);
    discoverySnapshotRef.current = null;
    reset({
      mobile: initialMobile || '',
      name: '',
      state: '',
      city: '',
      address: '',
      pincode: '',
      email: '',
      gstin: '',
      companyName: '',
      influencerId: '',
      sourceCode: '',
      callStatus: '',
      rating: null,
      notes: '',
      followUpDate: null,
      converted: false,
      salesAmount: null,
      amountPaid: null,
      gstStatus: 'NO',
      paymentInfoShared: false,
      conversionProductPlan: '',
      marketplacePlatforms: [],
      platformScope: '',
    });
    setAfterSalesSyncMeta({});
    setSelectMountKey((k) => k + 1);
  }, [bootstrap, initialMobile, reset]);

  /**
   * Add flow: as soon as mobile has 10+ digits, check duplicates (including other reps).
   */
  useEffect(() => {
    if (bootstrap.status !== 'ready' || bootstrap.lead || initialData?.id) return;

    const clean = (mobile || '').replace(/\D/g, '');
    if (clean.length < 10) {
      setDiscoveredLead(null);
      setShowAlert(false);
      setInfluencerReadOnly(false);
      setMobileDuplicateMessage(null);
      setMobileCheckPending(false);
      discoverySnapshotRef.current = null;
      return;
    }

    const mobileDigits = clean.slice(-10);
    let cancelled = false;

    const timer = window.setTimeout(() => {
      const run = async () => {
        setMobileCheckPending(true);
        const { token, influencers: infList } = useStore.getState();
        const check = await checkLeadMobileAvailability(mobile, token);
        if (cancelled) return;
        setMobileCheckPending(false);

        if (!check || check.status === 'available') {
          setDiscoveredLead(null);
          setShowAlert(false);
          setInfluencerReadOnly(false);
          setMobileDuplicateMessage(null);
          discoverySnapshotRef.current = null;
          return;
        }

        if (check.status === 'owned_by_other' && !check.leadId) {
          setDiscoveredLead(null);
          setShowAlert(false);
          setInfluencerReadOnly(false);
          discoverySnapshotRef.current = null;
          setMobileDuplicateMessage(otherOwnerLeadMessage(check.ownerName));
          return;
        }

        const leadId = check.leadId;
        if (!leadId) {
          setMobileDuplicateMessage(null);
          return;
        }

        const found = await fetchLeadById(leadId, token);
        if (cancelled) return;

        if (!found) {
          setMobileDuplicateMessage(otherOwnerLeadMessage(check.ownerName));
          setDiscoveredLead(null);
          setShowAlert(false);
          return;
        }

        setMobileDuplicateMessage(null);

        const snap = discoverySnapshotRef.current;
        if (snap && snap.mobileDigits === mobileDigits && snap.leadId === found.id) {
          return;
        }
        discoverySnapshotRef.current = { mobileDigits, leadId: found.id };

        const values = mapLeadToFormValues(found, infList);
        setDiscoveredLead(found);
        setShowAlert(true);
        setInfluencerReadOnly(true);
        reset({ ...values, notes: '' });
        setSelectMountKey((k) => k + 1);
      };
      void run();
    }, 350);

    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [bootstrap, mobile, initialData?.id, reset]);

  const currentSourceCode = watch('sourceCode');
  const currentInfluencerId = watch('influencerId');

  const activeInfluencers = influencersForForm.map((inf) => {
    const activeCodes = (inf.sourceCodes ?? []).filter(sc => sc.status === 'ACTIVE');
    const hasCurrentInActive = activeCodes.some(sc => sc.code === currentSourceCode);
    const isSelectedInfluencer = toId(inf.id) === toId(currentInfluencerId);
    const existingCode = (inf.sourceCodes ?? []).find(sc => sc.code === currentSourceCode);
    // When editing, preserve the lead's existing sourceCode so Radix Select can pre-fill it:
    //  - INACTIVE codes: include the real entry so it shows with current status.
    //  - Removed/unknown codes: inject a synthetic INACTIVE option so the value renders
    //    instead of silently disappearing (fixes edit-lead dropdown wipe).
    let codesToShow = activeCodes;
    if (currentSourceCode && isSelectedInfluencer && !hasCurrentInActive) {
      if (existingCode) {
        codesToShow = [...activeCodes, existingCode];
      } else {
        const syntheticNow = new Date().toISOString();
        const synthetic = {
          id: `synthetic:${currentSourceCode}`,
          code: currentSourceCode,
          status: 'INACTIVE' as const,
          createdAt: syntheticNow,
          updatedAt: syntheticNow,
        };
        codesToShow = [...activeCodes, synthetic];
      }
    }
    return { ...inf, sourceCodes: codesToShow };
  });

  const sourceCodeOptions = activeInfluencers.find(i => toId(i.id) === toId(currentInfluencerId))?.sourceCodes ?? [];

  const isEditingExistingLead =
    Boolean(initialData?.id) || Boolean(originalLead?.id) || Boolean(discoveredLead?.id);
  const isMobileReadOnly = role !== 'ADMIN' && isEditingExistingLead;
  const blockSaveForDuplicateMobile =
    Boolean(mobileDuplicateMessage && !discoveredLead && !originalLead);
  const saveLeadDisabled = blockSaveForDuplicateMobile || mobileCheckPending;

  const attemptLead: Lead | null =
    originalLead ?? discoveredLead ?? (bootstrap.status === 'ready' ? bootstrap.lead : null);
  const editingLeadId = attemptLead?.id;
  const contactAttempts = Math.max(0, Math.floor(Number(attemptLead?.contactAttempts ?? 0)));
  const contactAttemptLoggedToday = !!attemptLead?.contactAttemptLoggedToday;

  const toggleMarketplacePlatform = (platform: MarketplacePlatform, checked: boolean) => {
    const current = getValues('marketplacePlatforms') ?? [];
    if (checked) {
      if (!current.includes(platform)) {
        setValue('marketplacePlatforms', [...current, platform], { shouldValidate: true });
      }
      return;
    }
    setValue(
      'marketplacePlatforms',
      current.filter((p) => p !== platform),
      { shouldValidate: true }
    );
  };

  const handleRetryAfterSales = async () => {
    if (!editingLeadId) return;
    setRetryingAfterSales(true);
    setSubmitError(null);
    try {
      const updated = await retryAfterSalesSync(editingLeadId);
      syncLeadMeta(updated);
      if (originalLead?.id === editingLeadId) {
        setOriginalLead({ ...originalLead, ...updated });
      }
      if (discoveredLead?.id === editingLeadId) {
        setDiscoveredLead({ ...discoveredLead, ...updated });
      }
    } catch (error) {
      const message =
        error instanceof Error ? error.message : 'Could not sync to After Sales.';
      setSubmitError(message);
    } finally {
      setRetryingAfterSales(false);
    }
  };

  const handleLogContactAttempt = async () => {
    if (!editingLeadId) return;
    setAttemptError(null);
    setAttemptLogging(true);
    try {
      const updated = await logContactAttempt(editingLeadId);
      if (originalLead?.id === editingLeadId) setOriginalLead(updated);
      if (discoveredLead?.id === editingLeadId) setDiscoveredLead(updated);
    } catch (error) {
      const message =
        error instanceof Error ? error.message : 'Could not log contact attempt.';
      setAttemptError(message);
    } finally {
      setAttemptLogging(false);
    }
  };

  const onSubmit = async (data: LeadFormData) => {
    if (mobileDuplicateMessage && !discoveredLead && !originalLead) {
      setError('mobile', { message: mobileDuplicateMessage });
      setSubmitError(mobileDuplicateMessage);
      return;
    }

    try {
      let savedLead: Lead;
      
      const selectedInfluencer = influencers.find(i => String(i.id) === String(data.influencerId));
      const activeSourceCode = data.sourceCode || '';

      if (data.influencerId && !activeSourceCode) {
        setSubmitError('Please select a source code.');
        return;
      }

      if (!data.followUpDate) {
        setError('followUpDate', {
          type: 'manual',
          message: 'Follow-up date is required',
        });
        return;
      }

      const isCreate = !originalLead && !discoveredLead;
      if (isCreate && !String(data.notes || '').trim()) {
        setError('notes', { type: 'manual', message: 'Notes are required' });
        return;
      }

      const ratingNum = data.rating != null ? Number(data.rating) : undefined;

      const payload: any = {
        name: data.name || '',
        mobile: data.mobile,
        state: data.state || '',
        city: data.city || '',
        address: data.address || '',
        pincode: data.pincode || '',
        ...(data.email?.trim() && { email: data.email.trim() }),
        ...(data.gstin?.trim() && { gstin: data.gstin.trim().toUpperCase() }),
        ...(data.companyName?.trim() && { companyName: data.companyName.trim() }),
        influencerId: data.influencerId,
        sourceCode: data.sourceCode || activeSourceCode,
        callStatus: data.callStatus,
        ...(data.callStatus !== 'WRONG_NUMBER' &&
          ratingNum != null &&
          ratingNum >= 1 &&
          ratingNum <= 5 && { rating: ratingNum }),
        ...(String(data.notes || '').trim() ? { notes: String(data.notes).trim() } : {}),
        converted: data.converted,
        amount: Number(data.salesAmount) || 0,
        salesAmount: Number(data.salesAmount) || 0,
        ...(data.converted ? { amountPaid: Number(data.amountPaid) || 0 } : {}),
        gstStatus: data.gstStatus || 'NO',
        gst: ['YES', 'APPLIED', 'APPLIED_THROUGH_US'].includes(data.gstStatus || 'NO'),
        gstCustomer: ['YES', 'APPLIED', 'APPLIED_THROUGH_US'].includes(data.gstStatus || 'NO'),
        paymentInfoShared: data.paymentInfoShared,
        followUpDate: data.followUpDate.toISOString(),
        ...(data.converted && data.conversionProductPlan
          ? { conversionProductPlan: data.conversionProductPlan }
          : {}),
        ...(data.converted && data.marketplacePlatforms?.length
          ? { marketplacePlatforms: data.marketplacePlatforms }
          : {}),
        ...(data.converted && data.platformScope
          ? { platformScope: data.platformScope }
          : {}),
      };

      console.log('🚀 Preparing to save lead. ID:', originalLead?.id || 'NEW');
      console.log('📦 Content:', payload);

      if (originalLead) {
        // Update existing lead (Edit Mode)
        const patchPayload = { ...payload };
        if (role !== 'ADMIN') delete patchPayload.mobile;
        const apiLead = await updateLead(originalLead.id, patchPayload);
        syncLeadMeta(apiLead);
        savedLead = apiLead;
      } else if (discoveredLead) {
        // Update discovered lead (Add Mode turned into Edit)
        const patchPayload = { ...payload };
        if (role !== 'ADMIN') delete patchPayload.mobile;
        const apiLead = await updateLead(discoveredLead.id, patchPayload);
        syncLeadMeta(apiLead);
        savedLead = apiLead;
      } else {
        // Create new lead
        savedLead = await addLead(payload);
      }

      // Create sale if converted is true and sale details are provided
      if (data.converted && data.salesAmount && data.salesAmount > 0) {
        // Check if sale already exists for this lead
        const { sales, addSale } = useStore.getState();
        const existingSale = sales.find(s => s.leadId === savedLead.id);
        
        if (!existingSale) {
          await addSale({
            leadId: savedLead.id,
            influencerId: savedLead.influencerId,
            amount: data.salesAmount || 0,
            gst: ['YES', 'APPLIED', 'APPLIED_THROUGH_US'].includes(data.gstStatus || 'NO'),
            saleDate: new Date().toISOString(),
          });
        }
      }
      
      setShowConfirmDialog(true);
      setSubmitError(null);
    } catch (error) {
      console.error('Error saving lead:', error);
      const message = error instanceof Error ? error.message : 'Failed to save lead. Please try again.';
      const existingLeadId = (error as Error & { leadId?: string }).leadId;
      setSubmitError(message);
      // Same-user duplicate: navigate to edit so they can update their own lead (no page refresh)
      if (existingLeadId) {
        router.push(`/sales/add-lead?leadId=${encodeURIComponent(existingLeadId)}&duplicate=1`);
        return;
      }
    }
  };

  const handleConfirm = async () => {
    setShowConfirmDialog(false);
    // Ensure store is updated before navigating
    const { loadLeads } = useStore.getState();
    await loadLeads();
    if (onSuccess) {
      onSuccess();
    } else {
      router.push('/sales/dashboard');
    }
  };

  const handleRatingClick = (value: number) => {
    if (watch('callStatus') === 'WRONG_NUMBER') {
      setValue('rating', null);
      return;
    }
    setValue('rating', value);
  };

  const formContent = (
    <form onSubmit={handleSubmit(onSubmit)} className="space-y-6">
      {submitError && (
        <Alert variant="destructive" className="border-l-4 border-l-destructive bg-danger-soft border-destructive/20 shadow-md mb-4">
          <AlertTitle className="font-semibold text-destructive">Validation Error</AlertTitle>
          <AlertDescription className="mt-1 text-destructive">{submitError}</AlertDescription>
        </Alert>
      )}
      {(showAlert && (discoveredLead || originalLead)) && (
        <Alert className="border-l-4 border-l-blue-500 shadow-md mb-4">
          <AlertTitle className="font-semibold">Lead Information</AlertTitle>
          <AlertDescription className="mt-1">
            {originalLead 
              ? `You are editing ${originalLead.name}'s details.` 
              : `A lead with this mobile number already exists (${discoveredLead?.name}). Switching to edit mode.`}
          </AlertDescription>
        </Alert>
      )}

      <Card className="border border-blue-200/80 bg-blue-50/40 dark:bg-blue-950/20 dark:border-blue-900/50 shadow-sm">
        <CardHeader className="py-4 px-5 pb-2">
          <div className="flex items-start gap-3">
            <Info className="h-5 w-5 text-blue-600 shrink-0 mt-0.5" />
            <div>
              <CardTitle className="text-sm font-semibold text-foreground">
                Follow-up date is required
              </CardTitle>
              <CardDescription className="text-sm mt-1">
                Every lead must have a follow-up date. Clicking the selected date again will not remove it.
              </CardDescription>
            </div>
          </div>
        </CardHeader>
      </Card>

      {isEditingExistingLead && (
        <Card className="border border-border bg-muted/30 shadow-sm">
          <CardHeader className="py-4 px-5 pb-2">
            <CardTitle className="text-sm font-semibold">Contact attempts</CardTitle>
            <CardDescription className="text-sm">
              Log one attempt when you try to reach this client (call, WhatsApp, follow-up). You can add at most one
              attempt per lead per day; the total cannot be edited manually.
            </CardDescription>
          </CardHeader>
          <CardContent className="px-5 pb-5 pt-0 space-y-3">
            {attemptError && (
              <p className="text-sm text-destructive font-medium">{attemptError}</p>
            )}
            <div className="flex flex-wrap items-center gap-3">
              <span className="text-2xl font-semibold tabular-nums min-w-[2ch]">{contactAttempts}</span>
              <span className="text-sm text-muted-foreground">
                {contactAttempts === 1 ? 'attempt recorded' : 'attempts recorded'}
              </span>
              <Button
                type="button"
                variant="secondary"
                className="gap-2"
                disabled={contactAttemptLoggedToday || attemptLogging || !editingLeadId}
                onClick={() => void handleLogContactAttempt()}
              >
                {attemptLogging ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <PhoneCall className="h-4 w-4" />
                )}
                {contactAttemptLoggedToday ? 'Logged for today' : 'Log contact attempt'}
              </Button>
            </div>
            {contactAttemptLoggedToday && (
              <p className="text-sm text-muted-foreground">
                You already logged an attempt for this lead today. You can log again tomorrow if needed.
              </p>
            )}
            {contactAttempts >= 5 && (
              <p className="text-sm text-amber-800 dark:text-amber-200/90 bg-amber-50 dark:bg-amber-950/30 border border-amber-200/80 dark:border-amber-900/50 rounded-md px-3 py-2">
                This lead has 5 or more contact attempts recorded. No action is required from you now; admins will
                review these leads in a dedicated view later.
              </p>
            )}
          </CardContent>
        </Card>
      )}

      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">

        <div className="space-y-2">
          <label className="text-sm font-semibold text-foreground">Mobile Number <span className="text-destructive">*</span></label>
          <Input
            {...register('mobile')}
            placeholder="9876543210"
            readOnly={isMobileReadOnly}
            autoComplete={isMobileReadOnly ? 'off' : 'tel'}
            className={cn(
              "h-11 border-2 transition-colors",
              isMobileReadOnly ? 'bg-muted cursor-not-allowed' : 'hover:border-primary/50 focus:border-primary',
              (errors.mobile || mobileDuplicateMessage) && 'border-destructive'
            )}
          />
          {mobileCheckPending && !isMobileReadOnly && (
            <p className="text-xs text-muted-foreground flex items-center gap-1">
              <Loader2 className="h-3 w-3 animate-spin" />
              Checking mobile number…
            </p>
          )}
          {isMobileReadOnly && (
            <p className="text-xs text-muted-foreground">Mobile can only be changed by an administrator.</p>
          )}
          {mobileDuplicateMessage && !discoveredLead && !originalLead && (
            <p className="text-sm text-red-600 font-medium">{mobileDuplicateMessage}</p>
          )}
          {errors.mobile && (
            <p className="text-sm text-red-600 font-medium">{errors.mobile.message}</p>
          )}
        </div>

        <div className="space-y-2">
          <label className="text-sm font-semibold text-foreground">Name</label>
          <Input 
            {...register('name')} 
            placeholder="John Doe"
            className={cn(
              "h-11 border-2 transition-colors hover:border-primary/50 focus:border-primary",
              errors.name && 'border-destructive'
            )}
          />
          {errors.name && (
            <p className="text-sm text-red-600 font-medium">{errors.name.message}</p>
          )}
        </div>

        <div className="space-y-2">
          <label className="text-sm font-semibold text-foreground">State</label>
          <Select
            key={`state-${selectMountKey}`}
            value={stateField && (stateField as string).trim() !== '' ? (stateField as string) : undefined}
            onValueChange={(value) => setValue('state', value)}
          >
            <SelectTrigger className={cn(
              "h-11 border-2 transition-colors hover:border-primary/50",
              errors.state && 'border-destructive'
            )}>
              <SelectValue placeholder="Select state" />
            </SelectTrigger>
            <SelectContent>
              {stateListForSelect.map((state) => (
                <SelectItem key={state} value={state}>
                  {state}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          {errors.state && (
            <p className="text-sm text-red-600 font-medium">{errors.state.message}</p>
          )}
        </div>

        <div className="space-y-2">
          <label className="text-sm font-semibold text-foreground">City</label>
          <Input 
            {...register('city')} 
            placeholder="Bangalore"
            className={cn(
              "h-11 border-2 transition-colors hover:border-primary/50 focus:border-primary",
              errors.city && 'border-destructive'
            )}
          />
          {errors.city && (
            <p className="text-sm text-red-600 font-medium">{errors.city.message}</p>
          )}
        </div>

        <div className="space-y-2">
          <label className="text-sm font-semibold text-foreground">Billing / home address</label>
          <Input 
            {...register('address')} 
            placeholder="123 Main Street"
            className={cn(
              "h-11 border-2 transition-colors hover:border-primary/50 focus:border-primary",
              errors.address && 'border-destructive'
            )}
          />
          {errors.address && (
            <p className="text-sm text-red-600 font-medium">{errors.address.message}</p>
          )}
        </div>

        <div className="space-y-2">
          <label className="text-sm font-semibold text-foreground">Pincode</label>
          <Input 
            {...register('pincode')} 
            placeholder="560001"
            className={cn(
              "h-11 border-2 transition-colors hover:border-primary/50 focus:border-primary",
              errors.pincode && 'border-destructive'
            )}
          />
          {errors.pincode && (
            <p className="text-sm text-red-600 font-medium">{errors.pincode.message}</p>
          )}
        </div>

        <div className="space-y-2">
          <label className="text-sm font-semibold text-foreground">Email</label>
          <Input 
            {...register('email')} 
            placeholder="jane.doe@example.com"
            type="email"
            className={cn(
              "h-11 border-2 transition-colors hover:border-primary/50 focus:border-primary",
              errors.email && 'border-destructive'
            )}
          />
          {errors.email && (
            <p className="text-sm text-red-600 font-medium">{errors.email.message}</p>
          )}
        </div>

        <div className="space-y-2">
          <label className="text-sm font-semibold text-foreground">Influencer <span className="text-destructive">*</span></label>
          <Select
            key={`influencer-${selectMountKey}`}
            value={influencerIdField && String(influencerIdField).trim() !== '' ? String(influencerIdField) : undefined}
            onValueChange={(value) => {
              const prev = getValues('influencerId');
              if (prev && value !== prev) {
                setValue('sourceCode', '');
              }
              setValue('influencerId', value);
            }}
            disabled={influencerReadOnly}
          >
            <SelectTrigger className={cn(
              "h-11 border-2 transition-colors",
              influencerReadOnly ? 'bg-muted cursor-not-allowed' : 'hover:border-primary/50',
              errors.influencerId && 'border-destructive'
            )}>
              <SelectValue placeholder="Select influencer" />
            </SelectTrigger>
            <SelectContent>
              {activeInfluencers.map((inf) => (
                <SelectItem key={inf.id} value={inf.id}>
                  {inf.name}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          {errors.influencerId && (
            <p className="text-sm text-red-600 font-medium">{errors.influencerId.message}</p>
          )}
        </div>

        <div className="space-y-2">
          <label className="text-sm font-semibold text-foreground">Source Code <span className="text-destructive">*</span></label>
          <Select
            key={`source-${selectMountKey}`}
            value={watch('sourceCode') || 'placeholder'}
            onValueChange={(value: string) => {
              if (value === 'placeholder') {
                setValue('sourceCode', '');
                return;
              }
              setValue('sourceCode', value);
            }}
            disabled={!watch('influencerId')}
          >
            <SelectTrigger className={cn(
              "h-11 border-2 transition-colors",
              !watch('influencerId') ? 'bg-muted' : 'hover:border-primary/50',
              errors.sourceCode && 'border-destructive'
            )}>
              <SelectValue placeholder="Select source code" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="placeholder">
                Select source code
              </SelectItem>
              {sourceCodeOptions.map((sc) => (
                <SelectItem key={sc.code} value={sc.code}>
                  {sc.code}
                  {sc.status === 'INACTIVE' ? ' (inactive)' : ''}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          {!watch('influencerId') && (
            <p className="text-sm text-muted-foreground">Select an influencer first</p>
          )}
          {watch('influencerId') && (activeInfluencers.find(i => String(i.id) === String(watch('influencerId')))?.sourceCodes ?? []).length === 0 && (
            <p className="text-sm text-amber-600">No active source codes — contact admin to activate</p>
          )}
          {errors.sourceCode && (
            <p className="text-sm text-red-600 font-medium">{errors.sourceCode.message}</p>
          )}
        </div>

        <div className="space-y-2">
          <label className="text-sm font-semibold text-foreground">Call Status <span className="text-destructive">*</span></label>
          <Select
            key={`callStatus-${selectMountKey}`}
            value={watch('callStatus') || 'placeholder'}
            onValueChange={(value: string) => {
              if (value === 'placeholder') {
                setValue('callStatus', '');
                return;
              }
              setValue('callStatus', value as (typeof leadCallStatuses)[number]);
              if (value === 'WRONG_NUMBER') {
                setValue('rating', null);
              }
            }}
          >
            <SelectTrigger className={cn(
              "h-11 border-2 transition-colors hover:border-primary/50",
              errors.callStatus && 'border-destructive'
            )}>
              <SelectValue placeholder="Select call status" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="placeholder">
                Select call status
              </SelectItem>
              {leadCallStatuses.map((status) => (
                <SelectItem key={status} value={status}>
                  {status.replace('_', ' ')}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          {errors.callStatus && (
            <p className="text-sm text-red-600 font-medium">{errors.callStatus.message}</p>
          )}
        </div>

        <div className="space-y-2">
          <label className="text-sm font-semibold text-foreground">
            Rating{' '}
            {watch('callStatus') !== 'WRONG_NUMBER' && (
              <span className="text-destructive">*</span>
            )}
          </label>
          <div className="flex gap-1">
            {[1, 2, 3, 4, 5].map((value) => (
              <Button
                key={value}
                type="button"
                variant={rating === value ? 'default' : 'outline'}
                size="icon"
                onClick={() => handleRatingClick(value)}
                disabled={watch('callStatus') === 'WRONG_NUMBER'}
              >
                <Star
                  className={cn(
                    'h-4 w-4',
                    rating && rating >= value ? 'fill-yellow-400 text-yellow-400' : ''
                  )}
                />
              </Button>
            ))}
          </div>
          {watch('callStatus') === 'WRONG_NUMBER' && (
            <p className="text-xs text-muted-foreground">Rating is not required for wrong numbers.</p>
          )}
          {errors.rating && (
            <p className="text-sm text-red-600 font-medium">{errors.rating.message}</p>
          )}
        </div>

        <div className="space-y-2 md:col-span-2">
          <label className="text-sm font-semibold text-foreground">
            {isEditingExistingLead ? 'Add follow-up note' : 'Notes'}
            {!isEditingExistingLead && <span className="text-destructive"> *</span>}
          </label>
          {isEditingExistingLead && (
            <FollowUpNotesHistory
              notes={attemptLead?.notes}
              history={attemptLead?.notesHistory}
            />
          )}
          <Input 
            {...register('notes')} 
            placeholder={isEditingExistingLead ? 'Append a new follow-up note...' : 'Enter notes here...'}
            className={cn(
              "h-11 border-2 transition-colors hover:border-primary/50 focus:border-primary",
              errors.notes && 'border-destructive'
            )}
          />
          {errors.notes && (
            <p className="text-sm text-red-600 font-medium">{errors.notes.message}</p>
          )}
        </div>

        <div className="space-y-2">
          <label className="text-sm font-medium">
            Follow-up Date
            <span className="text-destructive"> *</span>
          </label>
          <Popover key={`followUp-${selectMountKey}`}>
            <PopoverTrigger asChild>
              <Button
                variant="outline"
                type="button"
                className={cn(
                  'w-full justify-start text-left font-normal',
                  !followUpDate && 'text-muted-foreground',
                  errors.followUpDate && 'border-destructive border-2'
                )}
              >
                <CalendarIcon className="mr-2 h-4 w-4" />
                {followUpDate ? format(followUpDate, 'PPP') : 'Pick a date'}
              </Button>
            </PopoverTrigger>
            <PopoverContent className="w-auto p-4 border border-border rounded-md shadow-md">
              <Calendar
                mode="single"
                required
                selected={followUpDate || undefined}
                onSelect={(date) => {
                  if (!date) return;
                  setValue('followUpDate', date, { shouldValidate: true, shouldDirty: true });
                }}
                initialFocus
              />
            </PopoverContent>
          </Popover>
          {errors.followUpDate && (
            <p className="text-sm text-red-600 font-medium">{errors.followUpDate.message}</p>
          )}
        </div>

        <div className="space-y-2">
          <label className="text-sm font-medium" htmlFor="lead-converted">Converted</label>
          <div className="flex items-center gap-3">
            <button
              id="lead-converted"
              type="button"
              role="switch"
              aria-checked={converted}
              aria-label="Converted"
              onClick={() => setValue('converted', !converted)}
              className={cn(
                "relative inline-flex h-7 w-14 items-center rounded-full transition-all focus:outline-none focus:ring-2 focus:ring-emerald-500 focus:ring-offset-2",
                converted ? "bg-emerald-500" : "bg-muted"
              )}
            >
              <span
                className={cn(
                  "inline-block h-5 w-5 transform rounded-full bg-card shadow-lg transition-transform",
                  converted ? "translate-x-8" : "translate-x-1"
                )}
              />
            </button>
            <span className={cn("text-sm font-semibold transition-colors", converted ? "text-emerald-600" : "text-muted-foreground")}>
              {converted ? 'Yes' : 'No'}
            </span>
          </div>
        </div>

        <div className="space-y-2">
          <label className="text-sm font-semibold text-foreground">GST Status</label>
          <Select
            key={`gst-${selectMountKey}`}
            value={gstStatus || 'NO'}
            onValueChange={(v) => setValue('gstStatus', v as (typeof gstStatuses)[number])}
          >
            <SelectTrigger className={cn("h-11 border-2 transition-colors hover:border-primary/50", errors.gstStatus && "border-destructive")}>
              <SelectValue placeholder="Select GST status" />
            </SelectTrigger>
            <SelectContent>
              {gstStatuses.map((s) => (
                <SelectItem key={s} value={s}>
                  {GST_LABELS[s]}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          {errors.gstStatus && (
            <p className="text-sm text-red-600 font-medium">{errors.gstStatus.message}</p>
          )}
        </div>

        <div className="space-y-2">
          <label className="text-sm font-semibold text-foreground">
            GSTIN {gstStatus === 'YES' && converted ? <span className="text-destructive">*</span> : null}
          </label>
          <Input
            {...register('gstin')}
            placeholder="15-character GSTIN"
            className={cn(
              "h-11 border-2 transition-colors hover:border-primary/50 focus:border-primary",
              errors.gstin && 'border-destructive'
            )}
          />
          {errors.gstin && (
            <p className="text-sm text-red-600 font-medium">{errors.gstin.message}</p>
          )}
        </div>

        <div className="space-y-2">
          <label className="text-sm font-semibold text-foreground">Company name</label>
          <Input
            {...register('companyName')}
            placeholder="Optional"
            className="h-11 border-2 transition-colors hover:border-primary/50 focus:border-primary"
          />
        </div>

        <div className="flex items-start gap-3 rounded-lg border border-border bg-muted/40 p-4">
          <Checkbox
            id="paymentInfoShared"
            checked={paymentInfoShared}
            onCheckedChange={(c) => setValue('paymentInfoShared', c === true)}
          />
          <div className="space-y-1">
            <label htmlFor="paymentInfoShared" className="text-sm font-semibold text-foreground cursor-pointer leading-none">
              Payment information shared with lead
            </label>
            <p className="text-xs text-muted-foreground">
              Check when payment-related details have been communicated to this lead.
            </p>
          </div>
        </div>

        {converted && (
          <>
            <div className="space-y-2 md:col-span-2">
              <label className="text-sm font-semibold text-foreground">
                Product / plan <span className="text-destructive">*</span>
              </label>
              <Select
                key={`plan-${selectMountKey}`}
                value={conversionProductPlan || 'placeholder'}
                onValueChange={(v) => {
                  if (v === 'placeholder') {
                    setValue('conversionProductPlan', '', { shouldValidate: true });
                    return;
                  }
                  setValue('conversionProductPlan', v as (typeof conversionProductPlans)[number], {
                    shouldValidate: true,
                  });
                  const price = planPrices[v];
                  if (price != null && price > 0) {
                    setValue('salesAmount', price, { shouldValidate: true });
                  }
                }}
              >
                <SelectTrigger
                  className={cn(
                    'h-11 border-2 transition-colors hover:border-primary/50',
                    errors.conversionProductPlan && 'border-destructive'
                  )}
                >
                  <SelectValue placeholder="Select product / plan" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="placeholder">Select product / plan</SelectItem>
                  {conversionProductPlans.map((plan) => (
                    <SelectItem key={plan} value={plan}>
                      {conversionProductPlanLabels[plan]}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
              {errors.conversionProductPlan && (
                <p className="text-sm text-red-600 font-medium">
                  {errors.conversionProductPlan.message}
                </p>
              )}
            </div>

            <div className="space-y-2 md:col-span-2">
              <label className="text-sm font-semibold text-foreground">
                Platform scope <span className="text-destructive">*</span>
              </label>
              <RadioGroup
                value={platformScope || ''}
                onValueChange={(value) => {
                  const scope = value as PlatformScope;
                  setValue('platformScope', scope, { shouldValidate: true });
                  if (scope === 'all') {
                    setValue('marketplacePlatforms', [...marketplacePlatforms], {
                      shouldValidate: true,
                    });
                  } else if ((getValues('marketplacePlatforms') ?? []).length !== 1) {
                    setValue('marketplacePlatforms', [], { shouldValidate: true });
                  }
                }}
                className="flex flex-wrap gap-4"
              >
                <label className="flex items-center gap-2 text-sm font-medium">
                  <RadioGroupItem value="single" id="scope-single" />
                  Single platform
                </label>
                <label className="flex items-center gap-2 text-sm font-medium">
                  <RadioGroupItem value="all" id="scope-all" />
                  All platforms
                </label>
              </RadioGroup>
              {errors.platformScope && (
                <p className="text-sm text-red-600 font-medium">
                  {errors.platformScope.message}
                </p>
              )}
            </div>

            <div className="space-y-2 md:col-span-2">
              <label className="text-sm font-semibold text-foreground">
                After Sales platforms <span className="text-destructive">*</span>
              </label>
              <p className="text-xs text-muted-foreground">
                Single-platform scope opens one marketplace. All-platform scope opens Amazon,
                Flipkart, and Meesho.
              </p>
              <div className="flex flex-wrap gap-4 pt-1">
                {marketplacePlatforms.map((platform) => (
                  <div key={platform} className="flex items-center gap-2">
                    <Checkbox
                      id={`platform-${platform}`}
                      checked={selectedPlatforms.includes(platform)}
                      disabled={platformScope === 'all'}
                      onCheckedChange={(c) => {
                        if (platformScope === 'single') {
                          setValue(
                            'marketplacePlatforms',
                            c === true ? [platform] : [],
                            { shouldValidate: true },
                          );
                          return;
                        }
                        toggleMarketplacePlatform(platform, c === true);
                      }}
                    />
                    <label
                      htmlFor={`platform-${platform}`}
                      className="text-sm font-medium cursor-pointer"
                    >
                      {marketplacePlatformLabels[platform]}
                    </label>
                  </div>
                ))}
              </div>
              {errors.marketplacePlatforms && (
                <p className="text-sm text-red-600 font-medium">
                  {errors.marketplacePlatforms.message}
                </p>
              )}
            </div>

            <div className="space-y-2">
              <label className="text-sm font-semibold text-foreground" htmlFor="lead-sales-amount">Sale amount (₹) <span className="text-destructive">*</span></label>
              <Input
                id="lead-sales-amount"
                type="number"
                {...register('salesAmount', { valueAsNumber: true })}
                placeholder="50000"
                onFocus={(event) => {
                  if (event.currentTarget.value === '0') selectZeroDraft(event.currentTarget);
                }}
                onMouseUp={(event) => {
                  if (event.currentTarget.value === '0') {
                    event.preventDefault();
                    selectZeroDraft(event.currentTarget);
                  }
                }}
                className="h-11 border-2 transition-colors hover:border-primary/50 focus:border-primary"
              />
              {errors.salesAmount && (
                <p className="text-sm text-red-600 font-medium">{errors.salesAmount.message}</p>
              )}
              {conversionProductPlan && planPrices[conversionProductPlan] != null && (
                <p className="text-xs text-muted-foreground">
                  Configured plan price: ₹{Number(planPrices[conversionProductPlan]).toLocaleString()}. You can edit the sale amount.
                </p>
              )}
            </div>

            <div className="space-y-2">
              <label className="text-sm font-semibold text-foreground" htmlFor="lead-amount-paid">Amount paid (₹) <span className="text-destructive">*</span></label>
              <Input
                id="lead-amount-paid"
                type="number"
                min={0}
                placeholder="0"
                value={amountPaidWatch == null || Number.isNaN(Number(amountPaidWatch)) ? '' : amountPaidWatch}
                onChange={(event) => {
                  const raw = event.target.value;
                  setValue('amountPaid', raw === '' ? null : Number(raw), { shouldValidate: true, shouldDirty: true });
                }}
                onFocus={(event) => {
                  if (event.currentTarget.value === '0') selectZeroDraft(event.currentTarget);
                }}
                onMouseUp={(event) => {
                  if (event.currentTarget.value === '0') {
                    event.preventDefault();
                    selectZeroDraft(event.currentTarget);
                  }
                }}
                onBlur={() => {
                  const current = getValues('amountPaid');
                  if (current == null || Number.isNaN(Number(current))) {
                    setValue('amountPaid', 0, { shouldValidate: true });
                  }
                }}
                className="h-11 border-2 transition-colors hover:border-primary/50 focus:border-primary"
              />
              <p className="text-xs text-muted-foreground">Leave blank for ₹0. Typing replaces a selected 0.</p>
              {errors.amountPaid && (
                <p className="text-sm text-red-600 font-medium">{errors.amountPaid.message}</p>
              )}
              <p className="text-sm font-medium text-foreground">
                Pending amount:{' '}
                <span className="text-amber-700 dark:text-amber-300">
                  ₹{pendingPreview.toLocaleString()}
                </span>
              </p>
            </div>

            {(afterSalesSyncMeta.status || isEditingExistingLead) && editingLeadId && (
              <div className="md:col-span-2 rounded-lg border border-border bg-muted/40 p-4 space-y-2">
                <p className="text-sm font-semibold">After Sales sync</p>
                {afterSalesSyncMeta.status ? (
                  <p className="text-sm text-muted-foreground">
                    Status:{' '}
                    <span className="font-medium text-foreground">
                      {afterSalesSyncMeta.status}
                    </span>
                    {afterSalesSyncMeta.lastSyncAt
                      ? ` · Last attempt ${format(new Date(afterSalesSyncMeta.lastSyncAt), 'PPp')}`
                      : ''}
                  </p>
                ) : (
                  <p className="text-sm text-muted-foreground">
                    Sync runs automatically when you save a newly converted lead.
                  </p>
                )}
                {afterSalesSyncMeta.error && afterSalesSyncMeta.status === 'failed' && (
                  <p className="text-sm text-destructive">{afterSalesSyncMeta.error}</p>
                )}
                {afterSalesSyncMeta.status === 'skipped' && (
                  <p className="text-sm text-amber-800 dark:text-amber-200/90">
                    Webhook is not configured on the server ({afterSalesSyncMeta.error ?? 'missing URL/secret'}).
                  </p>
                )}
                {(afterSalesSyncMeta.status === 'failed' ||
                  afterSalesSyncMeta.status === 'skipped') && (
                  <Button
                    type="button"
                    variant="secondary"
                    size="sm"
                    disabled={retryingAfterSales}
                    onClick={() => void handleRetryAfterSales()}
                  >
                    {retryingAfterSales ? (
                      <Loader2 className="h-4 w-4 animate-spin mr-2" />
                    ) : null}
                    Retry After Sales sync
                  </Button>
                )}
              </div>
            )}
          </>
        )}
      </div>

      <div className="flex gap-4 pt-4 border-t">
        <Button
          type="submit"
          disabled={saveLeadDisabled}
          className="h-11 px-8 gradient-primary shadow-md hover:shadow-lg font-semibold"
        >
          Save Lead
        </Button>
        <Button 
          type="button" 
          variant="outline" 
          onClick={() => (onCancel ? onCancel() : router.back())}
          className="h-11 px-8 font-semibold"
        >
          Cancel
        </Button>
      </div>

      <Dialog open={showConfirmDialog} onOpenChange={setShowConfirmDialog}>
        <DialogContent className="bg-success-soft border border-success/30 sm:max-w-md">
          <DialogHeader className="flex flex-col items-center justify-center text-center space-y-4 pt-4">
            <div className="rounded-full bg-success/20 p-3">
              <CheckCircle className="h-8 w-8 text-success" />
            </div>
            <DialogTitle className="text-xl text-success">Lead Saved Successfully!</DialogTitle>
            <DialogDescription className="text-success font-medium">
              The lead details have been recorded in the system.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter className="sm:justify-center pb-4">
            <Button
              onClick={handleConfirm}
              className="bg-success text-success-foreground hover:bg-success/85 min-w-[120px]"
            >
              Okay, Great!
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </form>
  );

  const blockingLoader = (
    <div className="flex flex-col items-center justify-center py-16 gap-4">
      <Loader2 className="h-12 w-12 animate-spin text-primary" />
      <p className="text-muted-foreground font-medium text-center px-4">
        Loading influencers, source codes, and lead data…
      </p>
    </div>
  );

  if (bootstrap.status === 'error') {
    const errWrap = (
      <Alert variant="destructive" className="max-w-lg">
        <AlertTitle>Could not load lead form</AlertTitle>
        <AlertDescription className="mt-2">{bootstrap.message}</AlertDescription>
        <Button type="button" variant="outline" className="mt-4" onClick={() => window.location.reload()}>
          Retry
        </Button>
      </Alert>
    );
    if (!showCardWrapper) {
      return <div className="space-y-4">{errWrap}</div>;
    }
    return (
      <div className="space-y-8">
        <Card className="shadow-lg border-0">
          <CardContent className="p-6">{errWrap}</CardContent>
        </Card>
      </div>
    );
  }

  if (bootstrap.status === 'loading') {
    if (!showCardWrapper) {
      return <div className="min-h-[240px] flex items-center justify-center">{blockingLoader}</div>;
    }
    return (
      <div className="space-y-8">
        <Card className="shadow-lg border-0">
          <CardContent className="p-10">{blockingLoader}</CardContent>
        </Card>
      </div>
    );
  }

  if (!showCardWrapper) {
    return (
      <div className="space-y-6">
        {formContent}
      </div>
    );
  }

  return (
    <div className="space-y-8">
      <Card className="shadow-lg border-0">
        <CardHeader className="border-b border-border bg-muted/40">
          <CardTitle className="text-2xl font-semibold">Lead Information</CardTitle>
          <CardDescription className="mt-1.5">Enter the lead details below. All fields marked with * are required.</CardDescription>
        </CardHeader>
        <CardContent className="p-6">
          {formContent}
        </CardContent>
      </Card>
    </div>
  );
}
