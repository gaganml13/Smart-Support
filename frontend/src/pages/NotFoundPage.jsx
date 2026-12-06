import { Link } from 'react-router-dom';
import ComingSoon from './ComingSoon';

export default function NotFoundPage() {
  return (
    <div className="flex flex-col gap-space-lg px-space-xl pb-space-xl pt-space-lg">
      <ComingSoon icon="explore_off" title="Page not found" text="That page doesn’t exist or has moved." />
      <Link to="/inbox" className="btn-secondary self-center">
        Back to Inbox
      </Link>
    </div>
  );
}
