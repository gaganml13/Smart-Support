import { useMemo, useState } from 'react';
import { useToast } from '../../components/ui/Toaster';
import { FormError } from '../../components/auth/fields';
import { categoryLabel } from '../../lib/tickets';
import { kbApi } from '../../lib/api';
import { Badge, ErrorBlock, Label, Section, Skeleton, Toggle, useLoad, WARN_TONE } from './ui';

const listAll = () => kbApi.list();

function EntryForm({ entry, categories, defaultCategory, onSaved, onCancel }) {
  const { show } = useToast();
  const [form, setForm] = useState({
    category: entry?.category || defaultCategory,
    question: entry?.question || '',
    answer: entry?.answer || '',
    keywords: (entry?.keywords || []).join(', '),
    isActive: entry?.isActive ?? true,
  });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const set = (k) => (v) => setForm((f) => ({ ...f, [k]: v }));

  const submit = async (e) => {
    e.preventDefault();
    setBusy(true);
    setError('');
    const body = { ...form, question: form.question.trim(), answer: form.answer.trim(), keywords: form.keywords.split(',').map((k) => k.trim()).filter(Boolean) };
    try {
      if (entry) await kbApi.update(entry._id, body);
      else await kbApi.create(body);
      show({ message: entry ? 'Answer saved' : 'Answer added', tone: 'success', duration: 2500 });
      await onSaved();
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <form onSubmit={submit} className="flex flex-col gap-space-md bg-surface-container-low p-space-lg" noValidate>
      <div className="grid gap-space-md md:grid-cols-3">
        <Label text="Category">
          <select value={form.category} onChange={(e) => set('category')(e.target.value)} className="input">
            {categories.map((c) => (
              <option key={c} value={c}>
                {categoryLabel(c)}
              </option>
            ))}
          </select>
        </Label>
        <div className="md:col-span-2">
          <Label text="Question">
            <input value={form.question} onChange={(e) => set('question')(e.target.value)} maxLength={300} className="input" autoFocus />
          </Label>
        </div>
      </div>
      <Label text="Answer" hint="The body of the reply draft. The greeting, thanks and sign-off are added around it.">
        <textarea value={form.answer} onChange={(e) => set('answer')(e.target.value)} rows={5} maxLength={5000} className="input h-auto py-space-sm" />
      </Label>
      <Label text="Keywords" hint="Comma separated phrases a customer might use, such as “download invoice, receipt”.">
        <input value={form.keywords} onChange={(e) => set('keywords')(e.target.value)} className="input" />
      </Label>
      <div className="flex items-center gap-space-sm">
        <Toggle checked={form.isActive} onChange={set('isActive')} label="Entry is active" />
        <span className="font-body-sm text-body-sm text-secondary">{form.isActive ? 'Active' : 'Hidden from the AI'}</span>
      </div>
      <FormError message={error} />
      <div className="flex gap-space-sm">
        <button type="submit" className="btn-primary" disabled={busy || !form.question.trim() || !form.answer.trim()}>
          {entry ? 'Save answer' : 'Add answer'}
        </button>
        <button type="button" className="btn-secondary" onClick={onCancel}>
          Cancel
        </button>
      </div>
    </form>
  );
}

export default function KnowledgeTab() {
  const { show } = useToast();
  const { data, failed, reload } = useLoad(listAll);
  const [category, setCategory] = useState('all');
  const [editing, setEditing] = useState(null); // entry _id | 'new' | null

  const shown = useMemo(() => (data ? data.entries.filter((e) => category === 'all' || e.category === category) : []), [data, category]);
  const saved = async () => {
    setEditing(null);
    await reload();
  };
  const remove = async (entry) => {
    if (!window.confirm('Delete this answer?')) return;
    try {
      await kbApi.remove(entry._id);
      show({ message: 'Answer deleted', tone: 'success', duration: 2500 });
      await reload();
    } catch (err) {
      show({ message: err.message, tone: 'error', duration: 5000 });
    }
  };

  return (
    <div className="flex flex-col gap-space-xl">
      <ErrorBlock failed={failed} onRetry={reload} what="the knowledge base" />
      <Section
        title="Knowledge base"
        count={data ? shown.length : undefined}
        hint="Answers the AI drafts from when a ticket matches a question."
        actions={
          <div className="flex gap-space-sm">
            <select aria-label="Category" value={category} onChange={(e) => setCategory(e.target.value)} className="input w-44" disabled={!data}>
              <option value="all">All categories</option>
              {data?.categories.map((c) => (
                <option key={c} value={c}>
                  {categoryLabel(c)}
                </option>
              ))}
            </select>
            <button type="button" className="btn-primary" disabled={!data || editing === 'new'} onClick={() => setEditing('new')}>
              Add answer
            </button>
          </div>
        }
      >
        {!data ? (
          !failed && <Skeleton />
        ) : (
          <ul className="mt-space-md divide-y divide-line border-t border-line">
            {editing === 'new' && (
              <li>
                <EntryForm categories={data.categories} defaultCategory={category === 'all' ? data.categories[0] : category} onSaved={saved} onCancel={() => setEditing(null)} />
              </li>
            )}
            {shown.length === 0 && editing !== 'new' && <li className="p-space-lg font-body-sm text-body-sm text-secondary">No answers yet.</li>}
            {shown.map((e) => (
              <li key={e._id}>
                <div className="flex flex-wrap items-start gap-space-md px-space-lg py-space-md">
                  <div className="min-w-0 flex-1">
                    <p className="flex flex-wrap items-center gap-space-sm font-label-md text-label-md text-on-surface">
                      {e.question}
                      <Badge>{categoryLabel(e.category)}</Badge>
                      {!e.isActive && <Badge tone={WARN_TONE}>Hidden</Badge>}
                    </p>
                    <p className="mt-0.5 line-clamp-2 font-body-sm text-body-sm text-secondary">{e.answer}</p>
                  </div>
                  <button type="button" className="btn-secondary h-8" onClick={() => setEditing(editing === e._id ? null : e._id)}>
                    {editing === e._id ? 'Close' : 'Edit'}
                  </button>
                  <button type="button" className="btn-ghost h-8" onClick={() => remove(e)}>
                    Delete
                  </button>
                </div>
                {editing === e._id && <EntryForm entry={e} categories={data.categories} defaultCategory={e.category} onSaved={saved} onCancel={() => setEditing(null)} />}
              </li>
            ))}
          </ul>
        )}
      </Section>
    </div>
  );
}
