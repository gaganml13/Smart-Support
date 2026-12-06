// Page title row, as in the screens: "Inbox  [34 Total Active]  ...actions"
export default function PageHeader({ title, meta, children }) {
  return (
    <div className="flex flex-wrap items-center justify-between gap-space-md">
      <div className="flex items-center gap-space-md">
        <h1 className="font-headline-lg text-headline-lg tracking-tight text-on-surface">{title}</h1>
        {meta && (
          <span className="rounded-full bg-surface-container-high px-2.5 py-0.5 font-label-sm text-label-sm text-on-surface-variant">
            {meta}
          </span>
        )}
      </div>
      {children && <div className="flex items-center gap-space-sm">{children}</div>}
    </div>
  );
}
