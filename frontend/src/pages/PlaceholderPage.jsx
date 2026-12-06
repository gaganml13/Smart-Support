import PageHeader from '../components/ui/PageHeader';
import ComingSoon from './ComingSoon';

// Shell page for sections built in later phases
export default function PlaceholderPage({ title, icon, description }) {
  return (
    <div className="flex flex-col gap-space-xl px-space-xl pb-space-xl pt-space-lg">
      <PageHeader title={title} />
      <ComingSoon icon={icon} title={`${title} is on its way`} text={description} />
    </div>
  );
}
