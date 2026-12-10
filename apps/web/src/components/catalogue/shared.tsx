'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useState, type FormEvent, type ReactNode } from 'react';
import type { DestinationDto, Page, VehicleDto } from '@toursaas/contracts';
import { Modal } from '@/components/Modal';
import { Button, ErrorNote } from '@/components/ui';
import { api, apiAll } from '@/lib/api';

export type Kind = 'destinations' | 'hotels' | 'vehicles' | 'routes' | 'activities';

export const toPaise = (s: string): number | null => (s.trim() === '' ? null : Math.round(Number(s) * 100));
export const fromPaise = (p: number | null | undefined): string => (p === null || p === undefined ? '' : String(p / 100));
export const toNum = (s: string): number | null => (s.trim() === '' ? null : Number(s));
export const splitList = (s: string): string[] => [...new Set(s.split(/[,\n]/).map((x) => x.trim()).filter(Boolean))];

/** Everything of one kind, for dropdowns: fetches every page, so nothing is cut off at 100. */
export function useAll<T>(kind: Kind) {
  return useQuery({ queryKey: ['catalogue', kind, 'all'], queryFn: async (): Promise<Page<T>> => { const items = await apiAll<T>(`/catalogue/${kind}`); return { items, total: items.length, page: 1, limit: Math.max(items.length, 1) }; } });
}
export const useDestinations = () => useAll<DestinationDto>('destinations');
export const useVehicles = () => useAll<VehicleDto>('vehicles');

export const selectCls =
  'min-h-11 w-full rounded-lg border border-slate-300 bg-white px-3 text-base outline-none focus:border-brand-500 focus:ring-2 focus:ring-brand-200';

/**
 * Add/edit dialog shared by every kind. `body` builds the request from the form's state;
 * editing an existing record also offers hide/show and delete.
 */
export function EditorModal<Dto extends { id: string; is_active: boolean }>({
  kind, label, existing, body, onClose, canDelete, canEdit, children,
}: {
  kind: Kind;
  label: string;
  existing: Dto | null;
  body: () => object;
  onClose: () => void;
  canDelete: boolean;
  canEdit: boolean;
  children: ReactNode;
}) {
  const qc = useQueryClient();
  const [confirmDelete, setConfirmDelete] = useState(false);
  const done = () => {
    qc.invalidateQueries({ queryKey: ['catalogue'] });
    onClose();
  };
  const save = useMutation({
    mutationFn: () =>
      existing
        ? api(`/catalogue/${kind}/${existing.id}`, { method: 'PUT', body: body() })
        : api(`/catalogue/${kind}`, { body: body() }),
    onSuccess: done,
  });
  const toggle = useMutation({
    mutationFn: () => api(`/catalogue/${kind}/${existing!.id}`, { method: 'PUT', body: { is_active: !existing!.is_active } }),
    onSuccess: done,
  });
  const remove = useMutation({
    mutationFn: () => api(`/catalogue/${kind}/${existing!.id}`, { method: 'DELETE' }),
    onSuccess: done,
  });
  const error = save.error ?? toggle.error ?? remove.error;
  const submit = (e: FormEvent) => {
    e.preventDefault();
    save.mutate();
  };
  return (
    <Modal title={existing ? `Edit ${label}` : `Add ${label}`} onClose={onClose}>
      <form onSubmit={submit} className="space-y-4">
        {error && <ErrorNote message={error.message} />}
        <fieldset disabled={!canEdit && !!existing} className="space-y-4">
          {children}
        </fieldset>
        {(canEdit || !existing) && (
          <Button type="submit" className="w-full" disabled={save.isPending}>
            {save.isPending ? 'Saving…' : existing ? 'Save changes' : `Add ${label}`}
          </Button>
        )}
        {existing && (
          <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 pt-3">
            {canEdit && (
              <Button type="button" variant="secondary" onClick={() => toggle.mutate()} disabled={toggle.isPending}>
                {existing.is_active ? 'Hide from new itineraries' : 'Show again'}
              </Button>
            )}
            {canDelete &&
              (confirmDelete ? (
                <span className="flex items-center gap-2 text-sm">
                  Delete for good?
                  <Button type="button" variant="danger" onClick={() => remove.mutate()} disabled={remove.isPending}>Yes, delete</Button>
                  <Button type="button" variant="ghost" onClick={() => setConfirmDelete(false)}>No</Button>
                </span>
              ) : (
                <Button type="button" variant="ghost" onClick={() => setConfirmDelete(true)}>Delete</Button>
              ))}
          </div>
        )}
      </form>
    </Modal>
  );
}
