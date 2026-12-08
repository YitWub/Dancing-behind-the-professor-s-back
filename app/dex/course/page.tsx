import { CourseDex } from '@/components/dex/course/CourseDex';
import catalog from '@/data/professors.json';

export default async function Page({ searchParams }: { searchParams: Promise<{ entry?: string | string[]; add?: string }> }) {
  const { entry, add } = await searchParams;
  return <CourseDex key={add === '1' ? 'create' : typeof entry === 'string' ? entry : 'list'} initiallyAdding={add === '1'} initialEntryId={typeof entry === 'string' ? entry : undefined} catalog={catalog.professors} />;
}
