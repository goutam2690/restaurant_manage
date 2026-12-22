'use client';

import { useState } from 'react';
import { ScrollText } from 'lucide-react';
import { api } from '@/lib/api';
import { dateTime, titleCase } from '@/lib/format';
import { useFetch } from '@/hooks/use-fetch';
import { Input } from '@/components/ui/input';
import { PageHeader } from '@/components/common/page-header';
import { Pagination } from '@/components/common/pagination';
import { EmptyState, ErrorState, RowsSkeleton } from '@/components/common/states';

const ACTION_TONE = { CREATE: 'bg-emerald-50 text-emerald-700', UPDATE: 'bg-sky-50 text-sky-700', DELETE: 'bg-red-50 text-red-700' };

function Meta({ meta }) {
  if (!meta || (typeof meta === 'object' && !Object.keys(meta).length)) return <span className="text-muted-foreground">—</span>;
  const text = JSON.stringify(meta);
  return <code className="line-clamp-2 max-w-md text-xs break-all text-muted-foreground" title={text}>{text}</code>;
}

export function AuditLogs() {
  const [page, setPage] = useState(1);
  const [entity, setEntity] = useState('');
  const { data, error, loading, refetch } = useFetch(`audit:${page}:${entity}`, (signal) => api('/admin/audit-logs', { query: { page, entity: entity.trim() || undefined }, signal }));

  return (
    <div>
      <PageHeader title="Audit logs" description="Every sensitive change: who did it, when, and from where." actions={<Input value={entity} onChange={(e) => { setEntity(e.target.value); setPage(1); }} placeholder="Filter by entity (e.g. Order)" className="w-56" />} />
      {error && <ErrorState error={error} onRetry={refetch} />}
      {loading && !data && <RowsSkeleton rows={10} />}
      {data?.items.length === 0 && <EmptyState icon={ScrollText} title="No audit entries" />}
      {data?.items.length > 0 && (
        <div className="overflow-x-auto rounded-2xl border bg-card">
          <table className="w-full min-w-[820px] text-sm">
            <thead className="bg-muted/60 text-left text-xs text-muted-foreground">
              <tr>{['When', 'User', 'Action', 'Entity', 'Details', 'IP'].map((h) => <th key={h} className="px-4 py-3 font-medium">{h}</th>)}</tr>
            </thead>
            <tbody className="divide-y">
              {data.items.map((l) => (
                <tr key={l.id} className="align-top">
                  <td className="px-4 py-3 text-xs whitespace-nowrap">{dateTime(l.createdAt)}</td>
                  <td className="px-4 py-3">{l.user ? <><p className="font-medium">{l.user.name}</p><p className="text-xs text-muted-foreground">{l.user.email}</p></> : <span className="text-muted-foreground">System</span>}</td>
                  <td className="px-4 py-3"><span className={`rounded-md px-2 py-0.5 text-xs font-semibold ${ACTION_TONE[l.action] || 'bg-neutral-100 text-neutral-700'}`}>{titleCase(l.action)}</span></td>
                  <td className="px-4 py-3 whitespace-nowrap">{l.entity}{l.entityId ? ` #${l.entityId}` : ''}</td>
                  <td className="px-4 py-3"><Meta meta={l.meta} /></td>
                  <td className="px-4 py-3 font-mono text-xs">{l.ip || '—'}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      <Pagination pagination={data?.pagination} onPage={setPage} />
    </div>
  );
}
