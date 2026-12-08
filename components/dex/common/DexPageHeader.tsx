'use client';
import Link from 'next/link';
import type { MouseEvent, ReactNode } from 'react';

/** Figma BOKAK v6 도감 화면 헤더(160:727) — 뒤로 + 제목 + 현황 + 우측 동작. */
export function DexPageHeader({ backHref, title, summary, action, onBack }: {
  backHref: string; title: string; summary?: string; action?: ReactNode;
  /** 저장하지 않은 입력이 있을 때 이동을 막는 화면용. event.preventDefault() 로 막는다. */
  onBack?: (event: MouseEvent<HTMLAnchorElement>) => void;
}) {
  return <header className="bk-page-header">
    <Link href={backHref} className="bk-page-back" aria-label="뒤로" onClick={onBack}>‹</Link>
    <span className="bk-page-text">
      <strong>{title}</strong>
      {summary ? <span>{summary}</span> : null}
    </span>
    {action ? <span className="bk-page-action">{action}</span> : null}
  </header>;
}
