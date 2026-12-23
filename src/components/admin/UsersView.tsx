'use client';

import { MoreVertical, UserPlus } from 'lucide-react';
import { DropdownMenu } from 'radix-ui';
import { useCallback, useEffect, useState } from 'react';
import { Button } from '@/components/ui/Button';
import { Dialog, DialogClose } from '@/components/ui/Dialog';
import { Field } from '@/components/ui/Field';
import { Select } from '@/components/ui/Select';
import { apiCall, ApiClientError } from '@/lib/api-client';
import { authClient } from '@/lib/auth-client';
import { ROLE_LABELS, type RoleKey } from '@/lib/access';
import type { listUsers } from '@/server/services/users';
import styles from '@/styles/modules/pages/admin.module.css';
import { DATE } from './parts';
import { Skeleton } from '@/components/ui/Skeleton';

type Data = Awaited<ReturnType<typeof listUsers>>;
type Person = Data['users'][number];
type Action = { kind: 'role' | 'disable' | 'enable' | 'delete' | 'owner'; person: Person };
const ALL = 'all';

const COPY: Record<Action['kind'], { title: (p: Person) => string; body: (p: Person) => string; verb: string; danger?: boolean }> = {
  role: {
    title: (p) => (p.role === 'admin' ? `Make ${p.name} a customer?` : `Make ${p.name} an admin?`),
    body: (p) =>
      p.role === 'admin'
        ? 'They lose access to the console at once. Their orders and designs stay.'
        : 'Admins can open the console: jobs, production files, products, users and settings.',
    verb: 'Change role',
  },
  disable: {
    title: (p) => `Disable ${p.name}?`,
    body: () => 'They are signed out and cannot sign in until you enable them again. Nothing is deleted.',
    verb: 'Disable',
  },
  enable: { title: (p) => `Enable ${p.name}?`, body: () => 'They can sign in again.', verb: 'Enable' },
  delete: {
    title: (p) => `Delete ${p.name}?`,
    body: () => 'The account and saved designs are removed for good. This cannot be undone.',
    verb: 'Delete',
    danger: true,
  },
  owner: {
    title: (p) => `Make ${p.name} the owner?`,
    body: () => 'You stop being the owner. Only the owner can change or remove the other admins. This is not easy to undo.',
    verb: 'Make owner',
    danger: true,
  },
};

/** The people list (D85): search, filters, invite, change role, disable, delete and hand over ownership. */
export function UsersView() {
  const me = authClient.useSession().data?.user;
  const [q, setQ] = useState('');
  const [role, setRole] = useState(ALL);
  const [status, setStatus] = useState(ALL);
  const [page, setPage] = useState(1);
  const [data, setData] = useState<Data | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [tick, setTick] = useState(0);
  const [action, setAction] = useState<Action | null>(null);
  const [inviting, setInviting] = useState(false);
  const reload = useCallback(() => setTick((n) => n + 1), []);

  useEffect(() => {
    let live = true;
    const qs = new URLSearchParams({ page: String(page) });
    if (q.trim()) qs.set('q', q.trim());
    if (role !== ALL) qs.set('role', role);
    if (status !== ALL) qs.set('status', status);
    // typing waits a moment so every key is not a request
    const t = setTimeout(
      () =>
        apiCall<Data>(`/api/v1/admin/users?${qs.toString()}`)
          .then((d) => live && (setData(d), setError(null)))
          .catch(() => live && setError('We could not load the users.')),
      q ? 250 : 0,
    );
    return () => {
      live = false;
      clearTimeout(t);
    };
  }, [q, role, status, page, tick]);

  const iAmOwner = Boolean(data?.users.find((u) => u.id === me?.id)?.isOwner);
  const pages = data ? Math.max(1, Math.ceil(data.total / data.pageSize)) : 1;

  return (
    <div className={styles.stack}>
      <div className={styles.actions}>
        <Button size="sm" icon={<UserPlus size={16} aria-hidden />} onClick={() => setInviting(true)}>
          Invite staff
        </Button>
      </div>
      <div className={styles.filterGrid}>
        <Field
          label="Search"
          placeholder="Name or email"
          value={q}
          onChange={(e) => {
            setQ(e.target.value);
            setPage(1);
          }}
        />
        <Select
          label="Role"
          value={role}
          onValueChange={(v) => (setRole(v), setPage(1))}
          options={[
            { value: ALL, label: 'All roles' },
            { value: 'admin', label: ROLE_LABELS.admin },
            { value: 'member', label: ROLE_LABELS.member },
          ]}
        />
        <Select
          label="Status"
          value={status}
          onValueChange={(v) => (setStatus(v), setPage(1))}
          options={[
            { value: ALL, label: 'Any status' },
            { value: 'active', label: 'Active' },
            { value: 'disabled', label: 'Disabled' },
          ]}
        />
      </div>
      {error && <p className={styles.alert}>{error}</p>}
      {!data && !error && <Skeleton shape="table" />}
      {data && data.users.length === 0 && (
        <div className={styles.empty}>
          <p>No one matches. Clear a filter or change the search.</p>
        </div>
      )}
      {data && data.users.length > 0 && (
        <ul className={styles.rows} aria-label="Users">
          {data.users.map((u) => (
            <li key={u.id} className={styles.userRow}>
              <div className={styles.grow}>
                <span className={styles.strong}>{u.name}</span> {u.id === me?.id && <span className={styles.note}>(you)</span>}{' '}
                {u.isOwner && <span className={`${styles.badge} ${styles.attention}`}>Owner</span>}
                <br />
                <span className={styles.note}>{u.email}</span>
              </div>
              <span>{ROLE_LABELS[u.role as RoleKey] ?? u.role}</span>
              <span className={styles.note}>
                {u.orders} {u.orders === 1 ? 'order' : 'orders'} · since {DATE.format(new Date(u.createdAt))}
              </span>
              <span className={`${styles.badge} ${u.banned ? styles.bad : styles.good}`}>{u.banned ? 'Disabled' : 'Active'}</span>
              {u.isOwner || u.id === me?.id ? <span /> : <RowMenu person={u} canMakeOwner={iAmOwner} onPick={(kind) => setAction({ kind, person: u })} />}
            </li>
          ))}
        </ul>
      )}
      {data && pages > 1 && (
        <div className={styles.pager}>
          <Button kind="secondary" size="sm" disabled={page <= 1} onClick={() => setPage(page - 1)}>
            Previous
          </Button>
          <span className={styles.note}>
            Page {page} of {pages}
          </span>
          <Button kind="secondary" size="sm" disabled={page >= pages} onClick={() => setPage(page + 1)}>
            Next
          </Button>
        </div>
      )}
      <ConfirmAction action={action} onClose={() => setAction(null)} onDone={reload} />
      <InviteDialog open={inviting} onClose={() => setInviting(false)} onDone={reload} />
    </div>
  );
}

function RowMenu({ person, canMakeOwner, onPick }: { person: Person; canMakeOwner: boolean; onPick: (k: Action['kind']) => void }) {
  return (
    <DropdownMenu.Root>
      <DropdownMenu.Trigger className={styles.iconButton} aria-label={`Actions for ${person.name}`}>
        <MoreVertical size={18} aria-hidden />
      </DropdownMenu.Trigger>
      <DropdownMenu.Portal>
        <DropdownMenu.Content className={styles.menu} align="end" sideOffset={4}>
          <DropdownMenu.Item className={styles.menuItem} onSelect={() => onPick('role')}>
            {person.role === 'admin' ? 'Make customer' : 'Make admin'}
          </DropdownMenu.Item>
          {canMakeOwner && person.role === 'admin' && !person.banned && (
            <DropdownMenu.Item className={styles.menuItem} onSelect={() => onPick('owner')}>
              Make owner
            </DropdownMenu.Item>
          )}
          <DropdownMenu.Item className={styles.menuItem} onSelect={() => onPick(person.banned ? 'enable' : 'disable')}>
            {person.banned ? 'Enable' : 'Disable'}
          </DropdownMenu.Item>
          <DropdownMenu.Item className={`${styles.menuItem} ${styles.menuDanger}`} onSelect={() => onPick('delete')}>
            Delete user
          </DropdownMenu.Item>
        </DropdownMenu.Content>
      </DropdownMenu.Portal>
    </DropdownMenu.Root>
  );
}

function ConfirmAction({ action, onClose, onDone }: { action: Action | null; onClose: () => void; onDone: () => void }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const copy = action ? COPY[action.kind] : null;

  const go = async () => {
    if (!action) return;
    const { kind, person } = action;
    setBusy(true);
    setError(null);
    try {
      if (kind === 'delete' && person.orders > 0) throw new Error('This person has orders, so the account cannot be deleted. Disable it instead.');
      if (kind === 'owner') await apiCall('/api/v1/admin/owner/transfer', { body: { userId: person.id } });
      else {
        const res =
          kind === 'role'
            ? await authClient.admin.setRole({ userId: person.id, role: person.role === 'admin' ? 'member' : 'admin' })
            : kind === 'disable'
              ? await authClient.admin.banUser({ userId: person.id, banReason: 'Disabled by an admin' })
              : kind === 'enable'
                ? await authClient.admin.unbanUser({ userId: person.id })
                : await authClient.admin.removeUser({ userId: person.id });
        if (res.error) throw new Error(res.error.message ?? 'That did not work.');
      }
      onDone();
      onClose();
    } catch (e) {
      setError(e instanceof Error ? e.message : 'That did not work.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <Dialog
      title={action && copy ? copy.title(action.person) : 'Confirm'}
      description={action && copy ? copy.body(action.person) : undefined}
      open={Boolean(action)}
      onOpenChange={(o) => {
        if (!o) {
          setError(null);
          onClose();
        }
      }}
      actions={
        <>
          <DialogClose asChild>
            <Button kind="quiet">Cancel</Button>
          </DialogClose>
          <Button kind={copy?.danger ? 'danger' : 'primary'} onClick={go} busy={busy}>
            {copy?.verb}
          </Button>
        </>
      }
    >
      {error && (
        <p className={styles.alert} role="alert">
          {error}
        </p>
      )}
    </Dialog>
  );
}

function InviteDialog({ open, onClose, onDone }: { open: boolean; onClose: () => void; onDone: () => void }) {
  const [form, setForm] = useState({ name: '', email: '', role: 'admin' });
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [message, setMessage] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const send = async () => {
    setBusy(true);
    setErrors({});
    setMessage(null);
    try {
      await apiCall('/api/v1/admin/users/invite', { body: form });
      setForm({ name: '', email: '', role: 'admin' });
      onDone();
      onClose();
    } catch (e) {
      if (e instanceof ApiClientError && e.fields) setErrors(Object.fromEntries(Object.entries(e.fields).map(([k, v]) => [k, v[0]])));
      setMessage(e instanceof ApiClientError ? e.message : 'The invite did not go out.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <Dialog
      title="Invite staff"
      description="They get an email with a link to set a password. The link works for 3 days."
      open={open}
      onOpenChange={(o) => !o && onClose()}
      actions={
        <>
          <DialogClose asChild>
            <Button kind="quiet">Cancel</Button>
          </DialogClose>
          <Button busy={busy} onClick={send}>
            {busy ? 'Sending…' : 'Send invite'}
          </Button>
        </>
      }
    >
      <Field label="Name" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} error={errors.name} />
      <Field label="Email" type="email" value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} error={errors.email} />
      <Select
        label="Role"
        value={form.role}
        onValueChange={(v) => setForm({ ...form, role: v })}
        options={[
          { value: 'admin', label: ROLE_LABELS.admin },
          { value: 'member', label: ROLE_LABELS.member },
        ]}
      />
      {message && (
        <p className={styles.alert} role="alert">
          {message}
        </p>
      )}
    </Dialog>
  );
}
