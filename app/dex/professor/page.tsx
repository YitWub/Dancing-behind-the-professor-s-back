import { ProfessorDex } from '@/components/dex/professor/ProfessorDex';
import catalog from '@/data/professors.json';

export default async function Page({ searchParams }: { searchParams: Promise<{ professor?: string | string[] }> }) {
  const { professor } = await searchParams;
  const initialProfessor = typeof professor === 'string' ? professor : undefined;
  return <ProfessorDex key={initialProfessor ?? 'list'} catalog={catalog.professors} checkedOn={catalog.checkedOn} initialProfessor={initialProfessor} />;
}
