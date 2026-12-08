'use client';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useRef, useState } from 'react';

/** Figma BOKAK v6 (106:2) 의 하단 언더바. 글리프는 전부 사각 기반이고 원형은 쓰지 않는다. */
function Spines() { // 홈 — 책등 세 권
  return <svg viewBox="0 0 24 24" aria-hidden="true"><rect x="3" y="7" width="4" height="12" rx="1"/><rect x="9" y="4" width="4" height="15" rx="1"/><rect x="15" y="8" width="4" height="11" rx="1"/><rect x="2" y="20" width="20" height="2" rx="1"/></svg>;
}
function Binder() { // 도감 — 바인더와 링
  return <svg viewBox="0 0 24 24" aria-hidden="true"><rect x="7" y="3" width="14" height="18" rx="2"/><rect x="2" y="6" width="6" height="3.2" rx="1.6"/><rect x="2" y="13" width="6" height="3.2" rx="1.6"/></svg>;
}
function TrainerCard() { // 나 — 학생증
  return <svg viewBox="0 0 24 24" aria-hidden="true"><rect x="2" y="5" width="20" height="14" rx="2.5"/><circle cx="8.5" cy="12" r="3" fill="var(--bk-surface)"/><rect x="13.5" y="9.5" width="6" height="2" rx="1" fill="var(--bk-surface)"/><rect x="13.5" y="13.5" width="4.5" height="2" rx="1" fill="var(--bk-surface)" opacity=".7"/></svg>;
}
function Pin() { // 보드 — 압정
  return <svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="8" r="5.5"/><rect x="10.8" y="12" width="2.4" height="9" rx="1.2"/></svg>;
}

const menus = {
  collection: {
    title: '도감 선택',
    links: [
      ['/dex/meal', '학식도감'],
      ['/dex/people?view=cards', '인연도감'],
      ['/dex/course', '강의도감'],
      ['/dex/professor', '교수도감'],
      ['/dex/custom', '자유도감'],
    ],
  },
  record: {
    title: '빠른 기록',
    links: [
      ['/dex/meal?view=discover', '먹은 학식 등록'],
      ['/dex/people?add=1#people-registration', '인연 등록'],
      ['/dex/course?add=1#course-registration', '강의 등록'],
    ],
  },
} as const;

export function DexNavigation() {
  const path = usePathname();
  const dialog = useRef<HTMLDialogElement>(null);
  const [menu, setMenu] = useState<keyof typeof menus>('collection');
  const active = menus[menu];
  const collectionPage = ['/dex/meal', '/dex/course', '/dex/professor', '/dex/custom']
    .some(href => path === href || path.startsWith(href + '/'));

  function openMenu(nextMenu: keyof typeof menus) {
    setMenu(nextMenu);
    dialog.current?.showModal();
  }

  return <>
    <nav className="bk-underbar" aria-label="대학도감 메뉴">
      <div className="bk-underbar-inner">
        <Link href="/dex" className="bk-tab" aria-current={path === '/dex' ? 'page' : undefined}>
          <span className="bk-tab-icon"><Spines /></span><span className="bk-tab-label">홈</span>
        </Link>
        <button type="button" className="bk-tab" aria-haspopup="dialog" data-active={collectionPage} onClick={() => openMenu('collection')}>
          <span className="bk-tab-icon"><Binder /></span><span className="bk-tab-label">도감</span>
        </button>
        <button type="button" className="bk-tab bk-record-tab" aria-haspopup="dialog" onClick={() => openMenu('record')}>
          <span className="bk-record-icon" aria-hidden="true">+</span><span className="bk-tab-label">기록</span>
        </button>
        <Link href="/dex/people" className="bk-tab" aria-current={path === '/dex/people' || path.startsWith('/dex/people/') ? 'page' : undefined}>
          <span className="bk-tab-icon"><Pin /></span><span className="bk-tab-label">보드</span>
        </Link>
        <Link href="/dex/me" className="bk-tab" aria-current={path === '/dex/me' ? 'page' : undefined}>
          <span className="bk-tab-icon"><TrainerCard /></span><span className="bk-tab-label">나</span>
        </Link>
      </div>
    </nav>
    <dialog ref={dialog} className="bk-nav-sheet" aria-labelledby="bk-nav-title"
      onClick={event => { if (event.target === event.currentTarget) dialog.current?.close(); }}>
      <div className="bk-nav-sheet-inner">
        <header>
          <h2 id="bk-nav-title">{active.title}</h2>
          <button type="button" aria-label="메뉴 닫기" onClick={() => dialog.current?.close()}>×</button>
        </header>
        <ul>
          {active.links.map(([href, label]) => <li key={href}>
            <Link href={href} onClick={() => dialog.current?.close()}>{label}<span aria-hidden="true">›</span></Link>
          </li>)}
        </ul>
      </div>
    </dialog>
  </>;
}