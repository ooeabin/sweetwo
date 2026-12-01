import { ListRow, PageHeader } from '@sweetwo/ui';
import { useNavigate } from 'react-router-dom';
import { useBackOr } from '../../../shared/back-or';
import { detectPlatform, isApp } from '../../../platform';
import { MainFrame } from '../../frame';
import { copy } from '../copy';

/** 웹사이트 페이지를 새 창으로 */
export const openSite = (path: string) =>
  window.open(`${copy.siteUrl}${path}`, '_blank', 'noopener');

// S-19 앱 정보(docs/spec/25-settings.md): 버전 + ‘새 기능 보기’(L-03), 이용약관·개인정보 처리방침(L-05),
// 문의하기(S-19a). 업데이트는 스토어가 함(2026-11-10 데스크톱 자동 업데이트 없앰, ADR 0008).
export function S19About() {
  const nav = useNavigate();
  const goBack = useBackOr('/settings');
  const bridge = typeof window !== 'undefined' ? window.sweetwo : undefined;
  const version = isApp(detectPlatform()) ? (bridge?.appVersion ?? '') : 'web';
  const body = (
    <div className="hg-stack">
      <PageHeader
        title={copy.about}
        backLabel={copy.back}
        backTo={copy.title}
        onBack={goBack}
      />
      <div className="hg-list">
        <ListRow label={copy.version} value={version} soft chevron={false} />
        <ListRow label={copy.whatsNew} nav onClick={() => openSite('/releases')} />
      </div>
      <div className="hg-list">
        <ListRow label={copy.terms} nav onClick={() => openSite('/terms')} />
        <ListRow label={copy.privacy} nav onClick={() => openSite('/privacy')} />
      </div>
      <div className="hg-list">
        <ListRow label={copy.contact} nav onClick={() => nav('/settings/help/inquiry')} />
        <ListRow label={copy.myInquiries} nav onClick={() => nav('/settings/help/inquiries')} />
      </div>
    </div>
  );
  return <MainFrame sub="settings" current={null} columns={[body]} />;
}
