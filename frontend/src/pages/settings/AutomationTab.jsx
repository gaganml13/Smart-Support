import { useEffect, useState } from 'react';
import { useToast } from '../../components/ui/Toaster';
import { FormError } from '../../components/auth/fields';
import { PRIORITY_META, categoryLabel } from '../../lib/tickets';
import { settingsApi } from '../../lib/api';
import { ErrorBlock, Label, Section, Skeleton, Toggle, useLoad } from './ui';

const pct = (v) => String(Math.round(v * 100));

const toForm = ({ settings: s }) => ({
  autoThreshold: pct(s.autoThreshold),
  reviewThreshold: pct(s.reviewThreshold),
  spikeThreshold: String(s.spikeThreshold),
  autoReply: { ...s.autoReply },
  slaHours: Object.fromEntries(Object.entries(s.slaHours).map(([k, v]) => [k, String(v)])),
});

export default function AutomationTab() {
  const { show } = useToast();
  const { data, setData, failed, reload } = useLoad(settingsApi.get);
  const [form, setForm] = useState(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    if (data) setForm(toForm(data));
  }, [data]);

  const set = (k) => (v) => setForm((f) => ({ ...f, [k]: v }));
  const dirty = data && form && JSON.stringify(form) !== JSON.stringify(toForm(data));

  const save = async (e) => {
    e.preventDefault();
    setError('');
    const auto = Number(form.autoThreshold) / 100;
    const review = Number(form.reviewThreshold) / 100;
    if (!(auto > review)) return setError('The auto-reply confidence must be higher than the review confidence.');
    setBusy(true);
    try {
      const next = await settingsApi.update({
        autoThreshold: auto,
        reviewThreshold: review,
        spikeThreshold: Number(form.spikeThreshold),
        autoReply: form.autoReply,
        slaHours: Object.fromEntries(Object.entries(form.slaHours).map(([k, v]) => [k, Number(v)])),
      });
      setData(next);
      show({ message: 'Automation settings saved', tone: 'success', duration: 2500 });
    } catch (err) {
      setError(err.details?.length ? `${err.message}: ${err.details.map((d) => d.message || d).join(', ')}` : err.message);
    } finally {
      setBusy(false);
    }
  };

  const reset = async () => {
    if (!window.confirm('Go back to the defaults from the server configuration (.env)?')) return;
    try {
      setData(await settingsApi.reset());
      show({ message: 'Defaults restored', tone: 'success', duration: 2500 });
    } catch (err) {
      setError(err.message);
    }
  };

  if (!data || !form) return failed ? <ErrorBlock failed onRetry={reload} what="automation settings" /> : <Section title="Automation"><Skeleton rows={4} /></Section>;

  return (
    <form onSubmit={save} className="flex flex-col gap-space-xl" noValidate>
      <Section title="Confidence thresholds" hint="What the AI does with a ticket depends on how sure the classifier is.">
        <div className="grid gap-space-lg p-space-lg md:grid-cols-2">
          <Label text="Auto-reply at or above (%)" hint={`Replies are sent without review, only for categories switched on below. Default ${pct(data.defaults.autoThreshold)}.`}>
            <input type="number" min="1" max="100" value={form.autoThreshold} onChange={(e) => set('autoThreshold')(e.target.value)} className="input" />
          </Label>
          <Label text="Send for review at or above (%)" hint={`Below this the ticket is escalated to a person. Default ${pct(data.defaults.reviewThreshold)}.`}>
            <input type="number" min="0" max="99" value={form.reviewThreshold} onChange={(e) => set('reviewThreshold')(e.target.value)} className="input" />
          </Label>
        </div>
      </Section>

      <Section title="Auto-reply by category" hint="When off, a confident draft still waits in the approval queue.">
        <ul className="grid gap-x-space-xl p-space-lg md:grid-cols-2">
          {data.categories.map((c) => (
            <li key={c} className="flex items-center justify-between gap-space-md border-b border-line py-space-sm last:border-0">
              <span className="font-label-sm text-label-sm text-on-surface">{categoryLabel(c)}</span>
              <Toggle checked={Boolean(form.autoReply[c])} label={`Auto-reply for ${categoryLabel(c)}`} onChange={(on) => setForm((f) => ({ ...f, autoReply: { ...f.autoReply, [c]: on } }))} />
            </li>
          ))}
        </ul>
      </Section>

      <Section title="Spike alerts" hint="An alert opens when this many tickets about the same thing arrive within an hour.">
        <div className="max-w-xs p-space-lg">
          <Label text="Tickets in one hour" hint={`Default ${data.defaults.spikeThreshold}.`}>
            <input type="number" min="2" max="1000" value={form.spikeThreshold} onChange={(e) => set('spikeThreshold')(e.target.value)} className="input" />
          </Label>
        </div>
      </Section>

      <Section title="SLA by priority" hint="Hours until a first response is due.">
        <div className="grid gap-space-lg p-space-lg sm:grid-cols-2 lg:grid-cols-4">
          {data.priorities.map((p) => (
            <Label key={p} text={PRIORITY_META[p]?.long || p} hint={`Default ${data.defaults.slaHours[p]} h`}>
              <input type="number" min="0.25" step="0.25" value={form.slaHours[p]} onChange={(e) => setForm((f) => ({ ...f, slaHours: { ...f.slaHours, [p]: e.target.value } }))} className="input" />
            </Label>
          ))}
        </div>
      </Section>

      <FormError message={error} />
      <div className="flex flex-wrap gap-space-sm">
        <button type="submit" className="btn-primary" disabled={busy || !dirty}>
          {busy ? 'Saving…' : 'Save changes'}
        </button>
        <button type="button" className="btn-secondary" disabled={busy || !dirty} onClick={() => setForm(toForm(data))}>
          Discard
        </button>
        <button type="button" className="btn-ghost ml-auto" disabled={busy} onClick={reset}>
          Restore defaults
        </button>
      </div>
    </form>
  );
}
