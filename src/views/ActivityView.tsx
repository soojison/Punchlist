import { ActivityList } from '../components/people';

export default function ActivityView() {
  return (
    <section aria-labelledby="activity-h" className="space-y-4">
      <h1 id="activity-h" className="text-xl font-semibold">Activity</h1>
      <ActivityList />
    </section>
  );
}
