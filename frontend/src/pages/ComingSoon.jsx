import Icon from '../components/ui/Icon';

export default function ComingSoon({ icon = 'construction', title, text }) {
  return (
    <div className="card flex flex-col items-center justify-center gap-space-md px-space-xl py-16 text-center">
      <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-ai-container text-on-ai-container">
        <Icon name={icon} size={24} />
      </div>
      <div>
        <h2 className="font-headline-md text-headline-md text-on-surface">{title}</h2>
        <p className="mt-1 max-w-md font-body-md text-body-md text-secondary">{text}</p>
      </div>
    </div>
  );
}
