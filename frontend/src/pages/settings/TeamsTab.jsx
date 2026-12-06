import { useState } from 'react';
import { useToast } from '../../components/ui/Toaster';
import { FormError } from '../../components/auth/fields';
import { categoryLabel } from '../../lib/tickets';
import { teamsApi, usersApi } from '../../lib/api';
import { Badge, Check, ErrorBlock, idOf, Label, Section, Skeleton, Toggle, useLoad, WARN_TONE } from './ui';

const fetchAll = async () => {
  const [t, u] = await Promise.all([teamsApi.list(), usersApi.list()]);
  return { teams: t.teams, categories: t.categories, users: u.users.filter((x) => x.isActive) };
};

const blank = { name: '', description: '', categories: [], leadIds: [], memberIds: [], notifyEmail: '', isActive: true };

function TeamForm({ team, categories, users, takenBy, onSaved, onCancel }) {
  const { show } = useToast();
  const [form, setForm] = useState(() =>
    team ? { name: team.name, description: team.description || '', categories: team.categories, leadIds: team.leadIds.map(idOf), memberIds: team.memberIds.map(idOf), notifyEmail: team.notifyEmail || '', isActive: team.isActive } : blank
  );
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const set = (k) => (v) => setForm((f) => ({ ...f, [k]: v }));
  const toggle = (k, id, on) => setForm((f) => ({ ...f, [k]: on ? [...f[k], id] : f[k].filter((x) => x !== id) }));
  const fallback = team?.isFallback;

  const submit = async (e) => {
    e.preventDefault();
    setBusy(true);
    setError('');
    const body = { ...form, name: form.name.trim(), description: form.description.trim(), notifyEmail: form.notifyEmail.trim() };
    if (fallback) delete body.categories;
    try {
      if (team) await teamsApi.update(team._id, body);
      else await teamsApi.create(body);
      show({ message: team ? 'Team saved' : 'Team created', tone: 'success', duration: 2500 });
      await onSaved();
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <form onSubmit={submit} className="flex flex-col gap-space-md bg-surface-container-low p-space-lg" noValidate>
      <div className="grid gap-space-md md:grid-cols-2">
        <Label text="Name">
          <input value={form.name} onChange={(e) => set('name')(e.target.value)} maxLength={60} className="input" autoFocus />
        </Label>
        <Label text="Notification email" hint="Optional shared inbox that gets escalation and spike emails.">
          <input type="email" value={form.notifyEmail} onChange={(e) => set('notifyEmail')(e.target.value)} placeholder="billing-team@company.com" className="input" />
        </Label>
      </div>
      <Label text="Description">
        <input value={form.description} onChange={(e) => set('description')(e.target.value)} maxLength={300} className="input" />
      </Label>
      <div className="grid gap-space-md md:grid-cols-3">
        <fieldset>
          <legend className="mb-1 font-label-sm text-label-sm text-on-surface">Categories handled</legend>
          {fallback ? (
            <p className="px-space-sm font-body-sm text-body-sm text-secondary">Fallback team: takes every category no other team handles.</p>
          ) : (
            categories.map((c) => {
              const owner = takenBy(c);
              return <Check key={c} label={categoryLabel(c)} description={owner ? `Handled by ${owner}` : undefined} checked={form.categories.includes(c)} disabled={Boolean(owner)} onChange={(on) => toggle('categories', c, on)} />;
            })
          )}
        </fieldset>
        <fieldset>
          <legend className="mb-1 font-label-sm text-label-sm text-on-surface">Team leads</legend>
          {users.map((u) => (
            <Check key={u._id} label={u.name} description={u.role} checked={form.leadIds.includes(u._id)} onChange={(on) => toggle('leadIds', u._id, on)} />
          ))}
        </fieldset>
        <fieldset>
          <legend className="mb-1 font-label-sm text-label-sm text-on-surface">Members (get assigned tickets)</legend>
          {users.map((u) => (
            <Check key={u._id} label={u.name} description={u.role} checked={form.memberIds.includes(u._id)} onChange={(on) => toggle('memberIds', u._id, on)} />
          ))}
        </fieldset>
      </div>
      {team && !fallback && (
        <div className="flex items-center gap-space-sm">
          <Toggle checked={form.isActive} onChange={set('isActive')} label="Team is active" />
          <span className="font-body-sm text-body-sm text-secondary">{form.isActive ? 'Active' : 'Inactive: its categories go to the fallback team'}</span>
        </div>
      )}
      <FormError message={error} />
      <div className="flex gap-space-sm">
        <button type="submit" className="btn-primary" disabled={busy || !form.name.trim()}>
          {team ? 'Save team' : 'Create team'}
        </button>
        <button type="button" className="btn-secondary" onClick={onCancel}>
          Cancel
        </button>
      </div>
    </form>
  );
}

export default function TeamsTab() {
  const { data, failed, reload } = useLoad(fetchAll);
  const [editing, setEditing] = useState(null); // team _id | 'new' | null

  const nameOf = (id) => data.users.find((u) => u._id === idOf(id))?.name;
  const takenBy = (editingId) => (category) => data.teams.find((t) => t._id !== editingId && t.isActive && t.categories.includes(category))?.name;
  const saved = async () => {
    setEditing(null);
    await reload();
  };

  return (
    <div className="flex flex-col gap-space-xl">
      <ErrorBlock failed={failed} onRetry={reload} what="teams" />
      <Section
        title="Teams"
        count={data?.teams.length}
        hint="New tickets go to the team that handles their category, then to the member with the fewest open tickets."
        actions={
          <button type="button" className="btn-primary" onClick={() => setEditing('new')} disabled={!data || editing === 'new'}>
            New team
          </button>
        }
      >
        {!data ? (
          !failed && <Skeleton />
        ) : (
          <ul className="mt-space-md divide-y divide-line border-t border-line">
            {editing === 'new' && (
              <li>
                <TeamForm categories={data.categories} users={data.users} takenBy={takenBy(null)} onSaved={saved} onCancel={() => setEditing(null)} />
              </li>
            )}
            {data.teams.map((t) => (
              <li key={t._id}>
                <div className="flex flex-wrap items-center gap-space-md px-space-lg py-space-md">
                  <div className="min-w-0 flex-1">
                    <p className="flex items-center gap-space-sm font-label-md text-label-md text-on-surface">
                      {t.name}
                      {t.isFallback && <Badge>Fallback</Badge>}
                      {!t.isActive && <Badge tone={WARN_TONE}>Inactive</Badge>}
                    </p>
                    <p className="font-body-sm text-body-sm text-secondary">
                      {t.isFallback ? 'Everything else' : t.categories.length ? t.categories.map(categoryLabel).join(', ') : 'No categories yet'}
                      {' · '}Lead{t.leadIds.length === 1 ? '' : 's'}: {t.leadIds.map(nameOf).filter(Boolean).join(', ') || 'none'}
                      {' · '}
                      {t.memberIds.length} member{t.memberIds.length === 1 ? '' : 's'} · {t.openTickets} open
                    </p>
                  </div>
                  <button type="button" className="btn-secondary h-8" onClick={() => setEditing(editing === t._id ? null : t._id)}>
                    {editing === t._id ? 'Close' : 'Edit'}
                  </button>
                </div>
                {editing === t._id && <TeamForm team={t} categories={data.categories} users={data.users} takenBy={takenBy(t._id)} onSaved={saved} onCancel={() => setEditing(null)} />}
              </li>
            ))}
          </ul>
        )}
      </Section>
    </div>
  );
}
