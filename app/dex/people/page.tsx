import { PeopleDex } from '@/components/dex/people/PeopleDex';
export default async function Page({ searchParams }: { searchParams: Promise<{ add?: string; view?: string }> }) {
  const { add, view } = await searchParams;
  const initialView = view === 'cards' ? 'cards' : 'board';
  return <PeopleDex key={initialView + ':' + (add === '1')} initialView={initialView} initiallyAdding={add === '1'} />;
}