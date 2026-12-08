import Link from 'next/link';

/**
 * Figma BOKAK v6 (160:1530) 준비 중 화면.
 * 시안에는 있지만 받쳐 줄 기능·데이터가 아직 없는 자리를 여기로 보낸다.
 * 없는 것을 있는 척 그리지 않기 위한 화면이라, 무엇이 없는지 그대로 적는다.
 */
export const COMING_SOON = {
  'meal-photo': {
    title: '사진 추가',
    reason: '내가 찍은 사진을 카드에 붙이는 기능이 아직 없어요.',
    detail: '지금 카드 뒷면에 보이는 사진은 학교가 올린 식단 원문 사진이에요. 직접 찍은 사진을 저장하려면 이 브라우저에 사진을 보관하는 기능이 먼저 필요해요.',
  },
  attendance: {
    title: '출석 기록',
    reason: '결석·지각을 세는 기능이 아직 없어요.',
    detail: '지금은 ‘출석’을 평가항목 중 하나로만 적을 수 있어요. 결석 1회·지각 3회 같은 환산 규칙을 쓰려면 출석 기록을 따로 저장해야 해요.',
  },
  'goal-plan': {
    title: '목표 플랜',
    reason: '목표 플랜만 따로 보는 화면이 아직 없어요.',
    detail: '목표 학점과 남은 점수는 과목 요약의 ‘나의 목표 학점’ 칸에서 볼 수 있어요. 시안의 전용 화면은 아직 만들지 않았어요.',
  },
} as const;

export type ComingSoonKey = keyof typeof COMING_SOON;

export function isComingSoonKey(value: string | undefined): value is ComingSoonKey {
  return !!value && Object.hasOwn(COMING_SOON, value);
}

export function ComingSoon({ feature, backHref = '/dex' }: { feature?: ComingSoonKey; backHref?: string }) {
  const item = feature ? COMING_SOON[feature] : undefined;
  return <div className="bk-screen bk-soon">
    <header className="bk-page-header">
      <Link href={backHref} className="bk-page-back" aria-label="뒤로">‹</Link>
      <span className="bk-page-text">
        <strong>준비 중</strong>
        <span>{item ? item.title : '아직 만들지 않은 화면'}</span>
      </span>
    </header>

    <section className="bk-soon-card">
      <p className="bk-soon-mark" aria-hidden="true">?</p>
      <h2>{item ? item.reason : '이 화면은 아직 시안이 없어요'}</h2>
      <p>{item ? item.detail : '아래 탭으로 돌아갈 수 있습니다.'}</p>
    </section>

    <Link href={backHref} className="bk-link bk-soon-back">돌아가기</Link>
  </div>;
}
