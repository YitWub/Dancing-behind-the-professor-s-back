'use client';
import Link from 'next/link';
import { MEAL_TIME_NAMES } from '@/lib/dex/meal/catalog';
import type { MealExperience } from '@/lib/dex/meal/collection';

/**
 * Figma BOKAK 카드 상세 (160:698) 카드 뒷면 — 내 기록.
 * 앞면이 메뉴의 공개 정보라면 뒷면은 전부 내가 남긴 기록이다.
 * 사진은 식단 원문 스냅샷만 쓴다. 시안의 '＋ 사진 추가' 칸은 업로드 기능이 없어 준비 중 화면으로 보낸다.
 */
const MAX_VISITS = 3;
const MAX_PHOTOS = 3;

function stars(rating: number | null) {
  return rating === null ? '—' : [1, 2, 3, 4, 5].map(n => (n <= rating ? '★' : '☆')).join('');
}

export function MealCardBack({ experiences, hp }: { experiences: readonly MealExperience[]; hp: number | null }) {
  const recent = [...experiences].sort((a, b) => b.experiencedOn.localeCompare(a.experiencedOn));
  const memo = recent.find(experience => experience.note.trim())?.note.trim();
  const photos = recent
    .map(experience => experience.context.snapshot.imageUrl ?? experience.context.snapshot.imageSourceUrl)
    .filter((url): url is string => !!url)
    .slice(0, MAX_PHOTOS);

  return <span className="bk-card-back">
    <span className="bk-back-inner">
      <span className="bk-back-head">
        <strong>내 기록</strong>
        <span>{experiences.length ? `${experiences.length}번 먹음` : '기록 없음'}</span>
      </span>
      <span className="bk-back-rule" aria-hidden="true"/>

      {recent.length ? <ul className="bk-back-visits">
        {recent.slice(0, MAX_VISITS).map(experience => <li key={experience.id}>
          <time dateTime={experience.experiencedOn}>{experience.experiencedOn.replace(/-/g, '.')}</time>
          <em>{MEAL_TIME_NAMES[experience.context.mealTime]}</em>
          <span className="bk-back-stars" aria-label={experience.rating === null ? '평가 없음' : `별점 ${experience.rating}점`}>
            {stars(experience.rating)}
          </span>
        </li>)}
      </ul> : <p className="bk-back-memo">아직 이 메뉴의 식사 기록이 없어요.</p>}
      {recent.length > MAX_VISITS ? <span className="bk-back-label">외 {recent.length - MAX_VISITS}번</span> : null}

      <span className="bk-back-rule" aria-hidden="true"/>
      <span className="bk-back-label">한 줄 메모</span>
      <p className="bk-back-memo">{memo ? `“${memo}”` : '남긴 메모가 없어요.'}</p>

      <span className="bk-back-label">사진</span>
      <span className="bk-back-photos">
        {photos.map(url => <figure key={url}>
          {/* 원본/로컬 URL 이 섞여 있어 next/image 대신 기본 img 를 쓴다. */}
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={url} alt="" loading="lazy"/>
        </figure>)}
        <Link href="/dex/soon?feature=meal-photo&from=/dex/meal/collection" className="bk-back-photo-add"
          aria-label="사진 추가 — 준비 중">＋</Link>
      </span>

      <p className="bk-back-note">
        맛지수 = 별점 평균 × 20 → HP {hp ?? '—'}<br/>
        재방문 1회당 기술2 +10
      </p>
    </span>
  </span>;
}
