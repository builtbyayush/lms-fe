'use client';

import { useEffect, useState } from 'react';
import { MainLayout } from '@/components/layout/main-layout';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { API_BASE_URL, parseApiError } from '@/lib/api';
import { selectZeroDraft } from '@/lib/utils';
import { useStore } from '@/store';
import {
  conversionProductPlanLabels,
  conversionProductPlans,
  type ConversionProductPlan,
} from '@/lib/conversion-options';

export default function PlanPricingPage() {
  const token = useStore((s) => s.token);
  const [prices, setPrices] = useState<Record<ConversionProductPlan, string>>({
    BASIC: '0',
    STANDARD: '0',
    PREMIUM: '0',
    ENTERPRISE: '0',
  });
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!token) return;
    let cancelled = false;
    (async () => {
      try {
        const res = await fetch(`${API_BASE_URL}/sales/leads/conversion-options`, {
          headers: { Authorization: `Bearer ${token}` },
        });
        if (!res.ok) throw new Error(await parseApiError(res));
        const body = (await res.json()) as {
          productPlans?: { id: ConversionProductPlan; price?: number }[];
        };
        if (cancelled) return;
        setPrices((prev) => {
          const next = { ...prev };
          for (const plan of body.productPlans ?? []) {
            if (conversionProductPlans.includes(plan.id)) {
              next[plan.id] = String(plan.price ?? 0);
            }
          }
          return next;
        });
      } catch (e) {
        if (!cancelled) setError(e instanceof Error ? e.message : 'Could not load plan prices');
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [token]);

  const save = async () => {
    setSaving(true);
    setError(null);
    setMessage(null);
    try {
      const res = await fetch(`${API_BASE_URL}/sales/leads/plan-prices`, {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          prices: conversionProductPlans.map((plan) => ({
            plan,
            price: Number(prices[plan] || 0),
          })),
        }),
      });
      if (!res.ok) throw new Error(await parseApiError(res));
      setMessage('Plan prices saved. New conversions will use these amounts.');
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not save plan prices');
    } finally {
      setSaving(false);
    }
  };

  return (
    <MainLayout>
      <Card className="max-w-xl">
        <CardHeader>
          <CardTitle>Conversion plan prices</CardTitle>
          <CardDescription>
            These amounts fill the sale amount when a rep selects a plan. The sale amount stays editable on the lead.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          {loading ? (
            <p className="text-sm text-muted-foreground">Loading prices…</p>
          ) : (
            conversionProductPlans.map((plan) => (
              <div key={plan} className="space-y-1">
                <label className="text-sm font-semibold" htmlFor={`price-${plan}`}>
                  {conversionProductPlanLabels[plan]} price (₹)
                </label>
                <Input
                  id={`price-${plan}`}
                  type="number"
                  min={0}
                  placeholder="0"
                  value={prices[plan]}
                  onFocus={(e) => {
                    if (e.currentTarget.value === '0') selectZeroDraft(e.currentTarget);
                  }}
                  onMouseUp={(e) => {
                    if (e.currentTarget.value === '0') {
                      e.preventDefault();
                      selectZeroDraft(e.currentTarget);
                    }
                  }}
                  onChange={(e) =>
                    setPrices((prev) => ({ ...prev, [plan]: e.target.value }))
                  }
                  onBlur={(e) => {
                    if (e.currentTarget.value.trim() === '') {
                      setPrices((prev) => ({ ...prev, [plan]: '0' }));
                    }
                  }}
                />
                <p className="text-xs text-muted-foreground">0 means this plan does not prefill a sale amount.</p>
              </div>
            ))
          )}
          {error && <p className="text-sm text-destructive">{error}</p>}
          {message && <p className="text-sm text-emerald-700 dark:text-emerald-300">{message}</p>}
          <Button type="button" onClick={() => void save()} disabled={saving || loading}>
            {saving ? 'Saving…' : 'Save prices'}
          </Button>
        </CardContent>
      </Card>
    </MainLayout>
  );
}
