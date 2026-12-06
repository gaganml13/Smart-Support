import { useCallback, useState } from 'react';
import { useAuth } from '../../auth/AuthContext';
import Avatar from '../../components/ui/Avatar';
import { useToast } from '../../components/ui/Toaster';
import { FormError } from '../../components/auth/fields';
import { invitesApi, rolesApi, teamsApi, usersApi } from '../../lib/api';
import { Badge, Check, CRIT_TONE, ErrorBlock, idOf, Section, Skeleton, useLoad, WARN_TONE } from './ui';

const day = (d) => new Date(d).toLocaleDateString([], { month: 'short', day: 'numeric', year: 'numeric' });

const fetchAll = async () => {
  const [u, i, r, t] = await Promise.all([usersApi.list(), invitesApi.list(), rolesApi.list(), teamsApi.list()]);
  return { users: u.users, invites: i.invites, roles: r.roles, teams: t.teams };
};

function InviteForm({ roles, teams, onInvited }) {
  const agent = roles.find((r) => r.name === 'Agent') || roles[0];
  const [email, setEmail] = useState('');
  const [roleId, setRoleId] = useState(agent?._id || '');
  const [teamId, setTeamId] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [result, setResult] = useState(null);
  const [copied, setCopied] = useState(false);

  const submit = async (e) => {
    e.preventDefault();
    setBusy(true);
    setError('');
    setResult(null);
    setCopied(false);
    try {
      setResult(await invitesApi.create({ email: email.trim(), roleId, ...(teamId ? { teamId } : {}) }));
      setEmail('');
      onInvited();
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  };
  const copy = () => navigator.clipboard?.writeText(result.link).then(() => setCopied(true), () => {});

  return (
    <section className="card flex flex-col gap-space-md p-space-lg">
      <h2 className="font-label-md text-label-md text-on-surface">Invite a teammate</h2>
      <form onSubmit={submit} className="flex flex-col gap-space-sm lg:flex-row" noValidate>
        <input type="email" aria-label="Email" placeholder="teammate@company.com" value={email} onChange={(e) => setEmail(e.target.value)} className="input lg:flex-1" />
        <select aria-label="Role" value={roleId} onChange={(e) => setRoleId(e.target.value)} className="input lg:w-44">
          {roles.map((r) => (
            <option key={r._id} value={r._id}>
              {r.name}
            </option>
          ))}
        </select>
        <select aria-label="Team" value={teamId} onChange={(e) => setTeamId(e.target.value)} className="input lg:w-44">
          <option value="">Default team</option>
          {teams.filter((t) => t.isActive).map((t) => (
            <option key={t._id} value={t._id}>
              {t.name}
            </option>
          ))}
        </select>
        <button type="submit" className="btn-primary" disabled={busy || !email.trim() || !roleId}>
          {busy ? 'Sending…' : 'Send invite'}
        </button>
      </form>
      <FormError message={error} />
      {result && (
        <div role="status" className={`flex flex-col gap-space-sm rounded-lg px-space-md py-space-sm font-body-sm text-body-sm ${result.emailSent ? 'bg-success-container text-on-success-container' : 'bg-warning-container text-on-warning-container'}`}>
          <p>
            {result.emailSent
              ? `Invitation emailed to ${result.invite.email}.`
              : `The invite for ${result.invite.email} was created, but the email couldn’t be sent. Send them this link yourself.`}
          </p>
          <div className="flex gap-space-sm">
            <input readOnly aria-label="Sign-up link" value={result.link} onFocus={(e) => e.target.select()} className="input h-8 font-mono text-label-sm" />
            <button type="button" onClick={copy} className="btn-secondary h-8 shrink-0 whitespace-nowrap">
              {copied ? 'Copied' : 'Copy link'}
            </button>
          </div>
        </div>
      )}
    </section>
  );
}

function UserRow({ user, me, roles, teams, onSaved }) {
  const { show } = useToast();
  const [editing, setEditing] = useState(false);
  const [roleId, setRoleId] = useState(idOf(user.roleId));
  const [teamIds, setTeamIds] = useState(user.teamIds.map(String));
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const self = user._id === me._id;
  const teamNames = teams.filter((t) => user.teamIds.map(String).includes(t._id)).map((t) => t.name);

  const save = async (fields, done) => {
    setBusy(true);
    setError('');
    try {
      await usersApi.update(user._id, fields);
      show({ message: done, tone: 'success', duration: 2500 });
      setEditing(false);
      await onSaved();
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  };

  const toggleTeam = (id, on) => setTeamIds((ids) => (on ? [...ids, id] : ids.filter((x) => x !== id)));

  return (
    <li className="flex flex-col gap-space-sm px-space-sm py-space-md">
      <div className="flex flex-wrap items-center gap-space-md">
        <Avatar name={user.name} src={user.avatarUrl} online={false} />
        <div className="min-w-0 flex-1">
          <p className="truncate font-label-md text-label-md text-on-surface">
            {user.name}
            {self && <span className="ml-1.5 font-body-sm text-body-sm text-secondary">(you)</span>}
          </p>
          <p className="truncate font-body-sm text-body-sm text-secondary">{user.email}</p>
        </div>
        {user.authProvider === 'google' && <Badge>Google</Badge>}
        {!user.isActive && <Badge tone={CRIT_TONE}>Deactivated</Badge>}
        <div className="flex flex-wrap items-center gap-1">
          {teamNames.map((n) => (
            <Badge key={n}>{n}</Badge>
          ))}
        </div>
        <Badge tone="bg-primary-fixed text-on-primary-fixed-variant">{user.role}</Badge>
        <button type="button" className="btn-secondary h-8" onClick={() => setEditing((v) => !v)} aria-expanded={editing}>
          {editing ? 'Close' : 'Edit'}
        </button>
      </div>
      {editing && (
        <div className="ml-11 flex flex-col gap-space-md rounded-lg bg-surface-container-low p-space-md">
          <div className="grid gap-space-md sm:grid-cols-2">
            <label className="flex flex-col gap-1.5">
              <span className="font-label-sm text-label-sm text-on-surface">Role</span>
              <select value={roleId} onChange={(e) => setRoleId(e.target.value)} disabled={self} className="input">
                {roles.map((r) => (
                  <option key={r._id} value={r._id}>
                    {r.name}
                  </option>
                ))}
              </select>
              {self && <span className="font-body-sm text-body-sm text-secondary">You can’t change your own role.</span>}
            </label>
            <fieldset>
              <legend className="mb-1.5 font-label-sm text-label-sm text-on-surface">Teams</legend>
              {teams.map((t) => (
                <Check key={t._id} label={t.name} checked={teamIds.includes(t._id)} onChange={(on) => toggleTeam(t._id, on)} />
              ))}
            </fieldset>
          </div>
          <FormError message={error} />
          <div className="flex flex-wrap gap-space-sm">
            <button type="button" className="btn-primary" disabled={busy} onClick={() => save({ ...(self ? {} : { roleId }), teamIds }, 'User updated')}>
              Save
            </button>
            {!self && (
              <button type="button" className="btn-secondary" disabled={busy} onClick={() => save({ isActive: !user.isActive }, user.isActive ? 'User deactivated' : 'User reactivated')}>
                {user.isActive ? 'Deactivate' : 'Reactivate'}
              </button>
            )}
          </div>
        </div>
      )}
    </li>
  );
}

export default function UsersTab() {
  const { user: me } = useAuth();
  const { runWithUndo, pendingIds } = useToast();
  const { data, setData, failed, reload } = useLoad(fetchAll);

  const revoke = (invite) =>
    runWithUndo({
      message: `Revoking invite for ${invite.email}…`,
      doneMessage: 'Invite revoked',
      ticketIds: [invite._id], // hides the row during the Undo window
      commit: (opts) => invitesApi.revoke(invite._id, opts),
      onCommit: () => setData((d) => ({ ...d, invites: d.invites.filter((i) => i._id !== invite._id) })),
      onError: reload,
    });

  const refresh = useCallback(() => reload(), [reload]);
  const open = data?.invites.filter((i) => !pendingIds.has(i._id));

  return (
    <div className="flex flex-col gap-space-xl">
      {data && <InviteForm roles={data.roles} teams={data.teams} onInvited={refresh} />}
      <ErrorBlock failed={failed} onRetry={reload} what="your team" />

      <Section title="Members" count={data?.users.length}>
        {!data ? (
          !failed && <Skeleton />
        ) : (
          <ul className="divide-y divide-line p-space-sm">
            {data.users.map((u) => (
              <UserRow key={u._id} user={u} me={me} roles={data.roles} teams={data.teams} onSaved={refresh} />
            ))}
          </ul>
        )}
      </Section>

      <Section title="Pending invites" count={open?.length}>
        {!open ? (
          !failed && <Skeleton rows={2} />
        ) : open.length === 0 ? (
          <p className="p-space-lg font-body-sm text-body-sm text-secondary">No pending invites.</p>
        ) : (
          <ul className="divide-y divide-line p-space-sm">
            {open.map((i) => (
              <li key={i._id} className="flex flex-wrap items-center gap-space-md px-space-sm py-space-md">
                <div className="min-w-0 flex-1">
                  <p className="truncate font-label-md text-label-md text-on-surface">{i.email}</p>
                  <p className="font-body-sm text-body-sm text-secondary">
                    Invited by {i.invitedBy?.name || 'a former teammate'} · {i.status === 'expired' ? 'expired' : 'expires'} {day(i.expiresAt)}
                  </p>
                </div>
                {i.status === 'expired' && <Badge tone={WARN_TONE}>Expired</Badge>}
                {i.teamId?.name && <Badge>{i.teamId.name}</Badge>}
                <Badge>{i.roleId?.name || '—'}</Badge>
                <button type="button" onClick={() => revoke(i)} className="btn-secondary h-8">
                  Revoke
                </button>
              </li>
            ))}
          </ul>
        )}
      </Section>
    </div>
  );
}
