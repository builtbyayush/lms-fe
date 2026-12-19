'use client';

import { format } from 'date-fns';
import type { LeadNote } from '@/types';

export function FollowUpNotesHistory({
  notes,
  history,
}: {
  notes?: string;
  history?: LeadNote[] | null;
}) {
  const rows =
    history && history.length
      ? history
      : notes
        ? [{ text: notes, createdAt: null, createdBy: null }]
        : [];

  if (!rows.length) return null;

  return (
    <div className="space-y-2 rounded-lg border border-border bg-muted/30 p-3">
      <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
        Follow-up history
      </p>
      <ol className="space-y-2">
        {rows.map((row, index) => (
          <li key={`${row.createdAt ?? 'legacy'}-${index}`} className="text-sm">
            <p className="text-foreground">{row.text}</p>
            <p className="text-xs text-muted-foreground">
              {row.createdAt
                ? format(new Date(row.createdAt), 'PPp')
                : 'Earlier note'}
            </p>
          </li>
        ))}
      </ol>
    </div>
  );
}
