import { useState } from 'react';
import { useAuth } from '../../auth/AuthContext';
import Avatar from '../../components/ui/Avatar';
import { useToast } from '../../components/ui/Toaster';
import { FormError, PasswordField } from '../../components/auth/fields';
import { meApi } from '../../lib/api';
import { Badge, Label, Section } from './ui';

const MAX_AVATAR_CHARS = 60000; // the server stores a small data URL

/** Downscale a picked image to a 128px square JPEG data URL */
function resizeImage(file) {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      const size = 128;
      const canvas = document.createElement('canvas');
      canvas.width = canvas.height = size;
      const side = Math.min(img.width, img.height);
      canvas.getContext('2d').drawImage(img, (img.width - side) / 2, (img.height - side) / 2, side, side, 0, 0, size, size);
      URL.revokeObjectURL(url);
      resolve(canvas.toDataURL('image/jpeg', 0.85));
    };
    img.onerror = () => {
      URL.revokeObjectURL(url);
      reject(new Error('That file isn’t an image we can read'));
    };
    img.src = url;
  });
}

function Details() {
  const { user, updateUser } = useAuth();
  const { show } = useToast();
  const [name, setName] = useState(user.name);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const save = async (fields, done) => {
    setBusy(true);
    setError('');
    try {
      const { user: next } = await meApi.update(fields);
      updateUser(next);
      show({ message: done, tone: 'success', duration: 2500 });
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  };

  const pick = async (e) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    try {
      const dataUrl = await resizeImage(file);
      if (dataUrl.length > MAX_AVATAR_CHARS) throw new Error('That picture is too large');
      await save({ avatarUrl: dataUrl }, 'Photo updated');
    } catch (err) {
      setError(err.message);
    }
  };

  return (
    <Section title="Profile" hint="How you appear to your teammates.">
      <div className="flex flex-col gap-space-md p-space-lg">
        <div className="flex items-center gap-space-md">
          <div className="scale-150 pl-2">
            <Avatar name={user.name} src={user.avatarUrl} online={false} />
          </div>
          <div className="ml-space-md flex flex-wrap gap-space-sm">
            <label className="btn-secondary cursor-pointer">
              Upload photo
              <input type="file" accept="image/*" onChange={pick} className="sr-only" />
            </label>
            {user.avatarUrl && (
              <button type="button" className="btn-ghost" disabled={busy} onClick={() => save({ avatarUrl: '' }, 'Photo removed')}>
                Remove
              </button>
            )}
          </div>
        </div>
        <form
          onSubmit={(e) => {
            e.preventDefault();
            save({ name: name.trim() }, 'Profile saved');
          }}
          className="flex max-w-xl flex-col gap-space-md"
          noValidate
        >
          <Label text="Name">
            <input value={name} onChange={(e) => setName(e.target.value)} maxLength={100} className="input" />
          </Label>
          <Label text="Email">
            <input value={user.email} readOnly className="input opacity-70" />
          </Label>
          <div className="flex items-center gap-space-sm">
            <span className="font-label-sm text-label-sm text-on-surface">Role</span>
            <Badge>{user.role}</Badge>
          </div>
          <FormError message={error} />
          <div>
            <button type="submit" className="btn-primary" disabled={busy || !name.trim() || name.trim() === user.name}>
              Save changes
            </button>
          </div>
        </form>
      </div>
    </Section>
  );
}

function Password() {
  const { user } = useAuth();
  const { show } = useToast();
  const [form, setForm] = useState({ currentPassword: '', newPassword: '', confirmPassword: '' });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const set = (k) => (v) => setForm((f) => ({ ...f, [k]: v }));
  const google = user.authProvider === 'google';

  const submit = async (e) => {
    e.preventDefault();
    setError('');
    if (form.newPassword !== form.confirmPassword) return setError('The new passwords don’t match.');
    setBusy(true);
    try {
      await meApi.changePassword(form);
      setForm({ currentPassword: '', newPassword: '', confirmPassword: '' });
      show({ message: 'Password changed', tone: 'success', duration: 2500 });
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <Section title="Password" hint={google ? 'This account signs in with Google, so there is no password to change.' : 'Use at least 8 characters with a letter and a number.'}>
      {!google && (
        <form onSubmit={submit} className="flex max-w-xl flex-col gap-space-md p-space-lg" noValidate>
          <PasswordField label="Current password" autoComplete="current-password" value={form.currentPassword} onChange={set('currentPassword')} />
          <PasswordField label="New password" autoComplete="new-password" value={form.newPassword} onChange={set('newPassword')} />
          <PasswordField label="Confirm new password" autoComplete="new-password" value={form.confirmPassword} onChange={set('confirmPassword')} />
          <FormError message={error} />
          <div>
            <button type="submit" className="btn-primary" disabled={busy || !form.currentPassword || !form.newPassword}>
              {busy ? 'Saving…' : 'Change password'}
            </button>
          </div>
        </form>
      )}
    </Section>
  );
}

export default function ProfileTab() {
  return (
    <div className="flex flex-col gap-space-xl">
      <Details />
      <Password />
    </div>
  );
}
