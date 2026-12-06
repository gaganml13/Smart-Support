import { useState } from 'react';
import { useAuth } from '../../auth/AuthContext';
import { useToast } from '../../components/ui/Toaster';
import { FormError } from '../../components/auth/fields';
import { rolesApi } from '../../lib/api';
import { Badge, Check, ErrorBlock, Label, Section, Skeleton, useLoad } from './ui';

function RoleForm({ role, permissions, readOnly, onSaved, onCancel }) {
  const { show } = useToast();
  const [name, setName] = useState(role?.name || '');
  const [description, setDescription] = useState(role?.description || '');
  const [picked, setPicked] = useState(role?.permissions || []);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const submit = async (e) => {
    e.preventDefault();
    setBusy(true);
    setError('');
    const body = { name: name.trim(), description: description.trim(), permissions: picked };
    try {
      if (role) await rolesApi.update(role._id, body);
      else await rolesApi.create(body);
      show({ message: role ? 'Role saved' : 'Role created', tone: 'success', duration: 2500 });
      await onSaved();
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <form onSubmit={submit} className="flex flex-col gap-space-md bg-surface-container-low p-space-lg" noValidate>
      {!readOnly && (
        <div className="grid gap-space-md md:grid-cols-2">
          <Label text="Role name">
            <input value={name} onChange={(e) => setName(e.target.value)} maxLength={60} className="input" autoFocus />
          </Label>
          <Label text="Description">
            <input value={description} onChange={(e) => setDescription(e.target.value)} maxLength={200} className="input" />
          </Label>
        </div>
      )}
      <fieldset>
        <legend className="mb-1 font-label-sm text-label-sm text-on-surface">Permissions</legend>
        <div className="grid gap-x-space-md md:grid-cols-2">
          {permissions.map((p) => (
            <Check
              key={p.key}
              label={p.label}
              description={p.description}
              checked={picked.includes(p.key)}
              disabled={readOnly}
              onChange={(on) => setPicked((list) => (on ? [...list, p.key] : list.filter((x) => x !== p.key)))}
            />
          ))}
        </div>
      </fieldset>
      <FormError message={error} />
      <div className="flex gap-space-sm">
        {!readOnly && (
          <button type="submit" className="btn-primary" disabled={busy || !name.trim()}>
            {role ? 'Save role' : 'Create role'}
          </button>
        )}
        <button type="button" className="btn-secondary" onClick={onCancel}>
          {readOnly ? 'Close' : 'Cancel'}
        </button>
      </div>
    </form>
  );
}

export default function RolesTab() {
  const { can } = useAuth();
  const { show } = useToast();
  const { data, failed, reload } = useLoad(rolesApi.list);
  const [editing, setEditing] = useState(null); // role _id | 'new' | null
  const canEdit = can('users.manage');

  const saved = async () => {
    setEditing(null);
    await reload();
  };
  const remove = async (role) => {
    if (!window.confirm(`Delete the “${role.name}” role?`)) return;
    try {
      await rolesApi.remove(role._id);
      show({ message: 'Role deleted', tone: 'success', duration: 2500 });
      await reload();
    } catch (err) {
      show({ message: err.message, tone: 'error', duration: 5000 });
    }
  };

  return (
    <div className="flex flex-col gap-space-xl">
      <ErrorBlock failed={failed} onRetry={reload} what="roles" />
      <Section
        title="Roles"
        count={data?.roles.length}
        hint="A role is a set of permissions. Built-in roles can’t be changed; create your own to fit your team."
        actions={
          canEdit && (
            <button type="button" className="btn-primary" disabled={!data || editing === 'new'} onClick={() => setEditing('new')}>
              New role
            </button>
          )
        }
      >
        {!data ? (
          !failed && <Skeleton />
        ) : (
          <ul className="mt-space-md divide-y divide-line border-t border-line">
            {editing === 'new' && (
              <li>
                <RoleForm permissions={data.permissions} onSaved={saved} onCancel={() => setEditing(null)} />
              </li>
            )}
            {data.roles.map((r) => (
              <li key={r._id}>
                <div className="flex flex-wrap items-center gap-space-md px-space-lg py-space-md">
                  <div className="min-w-0 flex-1">
                    <p className="flex items-center gap-space-sm font-label-md text-label-md text-on-surface">
                      {r.name}
                      {r.isSystem && <Badge>Built-in</Badge>}
                    </p>
                    <p className="font-body-sm text-body-sm text-secondary">
                      {r.description || `${r.permissions.length} permission${r.permissions.length === 1 ? '' : 's'}`} · {r.users} user{r.users === 1 ? '' : 's'}
                    </p>
                  </div>
                  <button type="button" className="btn-secondary h-8" onClick={() => setEditing(editing === r._id ? null : r._id)}>
                    {editing === r._id ? 'Close' : r.isSystem || !canEdit ? 'View' : 'Edit'}
                  </button>
                  {!r.isSystem && canEdit && (
                    <button type="button" className="btn-ghost h-8" onClick={() => remove(r)}>
                      Delete
                    </button>
                  )}
                </div>
                {editing === r._id && <RoleForm role={r} permissions={data.permissions} readOnly={r.isSystem || !canEdit} onSaved={saved} onCancel={() => setEditing(null)} />}
              </li>
            ))}
          </ul>
        )}
      </Section>
    </div>
  );
}
