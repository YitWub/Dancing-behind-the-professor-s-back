import { ComingSoon, isComingSoonKey } from '@/components/dex/common/ComingSoon';

export default async function Page({ searchParams }: { searchParams: Promise<{ feature?: string | string[]; from?: string | string[] }> }) {
  const { feature, from } = await searchParams;
  const key = typeof feature === 'string' && isComingSoonKey(feature) ? feature : undefined;
  // 돌아갈 곳은 도감 안의 경로만 받는다. 외부 주소로 되돌려 보내지 않기 위해서다.
  const back = typeof from === 'string' && /^\/dex(\/[\w\-/]*)?$/.test(from) ? from : '/dex';
  return <ComingSoon feature={key} backHref={back} />;
}
