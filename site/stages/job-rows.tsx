import { useState } from 'react';
import { JobRows, type Job } from '@mikepro4/pop-ui/draft';
import { useKnobs, type StageOf } from '../src/knob.ts';

export default function Renders() {
  const knobs = useKnobs();
  const [jobs, setJobs] = useState<readonly Job[]>([
    {
      id: 'square',
      title: 'Square cut',
      state: 'making',
      line: 'Half a minute left',
      progress: 0.6,
    },
    {
      id: 'tall',
      title: 'Tall cut',
      state: 'failed',
      why: 'A font is missing.',
      action: 'Try again',
    },
    { id: 'wide', title: 'Wide cut', state: 'done', action: 'Open' },
  ]);
  const put = (id: string, change: Partial<Job>) =>
    setJobs((now) => now.map((job) => (job.id === id ? { ...job, ...change } : job)));
  return (
    <JobRows
      {...knobs}
      jobs={jobs}
      onStop={(id) => put(id, { state: 'stopped', action: 'Try again' })}
      onAction={(id) => put(id, { state: 'making', progress: 0 })}
    />
  );
}

export const stage: StageOf = {
  start: { label: 'Renders' },
  first: ['label'],
  inCode: { jobs: 'What is being made, and how it goes.', loading: 'How many are still coming.' },
  width: 360,
};
