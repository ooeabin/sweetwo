import { fetchTrash, qk, updateMe } from '@sweetwo/api';
import { ListRow, PageHeader, Toggle } from '@sweetwo/ui';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useEffect } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { toast } from '../../../shared/toast';
import { LoadingFrame, MainFrame } from '../../frame';
import { copy } from '../copy';
import { useSettingsData } from '../data';

// S-18 데이터(docs/spec/25-settings.md). 2026-12-30 승인 시안: 설정 홈과 같은 목록 —
// 데이터 내보내기 › (S-18a) / 휴지통 n개 › (S-21) / 사용 기록 보내기(스위치) — 띠 — 계정 삭제 › (S-18b).
// 내보내기 설정(범위·형식)과 아래 고정 ‘내보내기’, 본인 확인 입력 줄은 S-18a로 옮겼다(한 화면에 섞여 주 버튼이 화면 전체의 버튼처럼 읽혔음).
// 보조 문구 “사진은 내보내기에 들어가지 않아요”·“앱을 고치는 데만 써요”는 같은 날 사용자 결정으로 없앰.
export function S18Data() {
  const nav = useNavigate();
  const qc = useQueryClient();
  const [params] = useSearchParams();
  const d = useSettingsData();
  const trash = useQuery({ queryKey: qk.trash, queryFn: fetchTrash });
  // 예전 주소(다시 로그인 뒤 ?export=범위&format=형식, S-18b의 ?from=delete)는 내보내기 화면으로 넘긴다
  const legacy = params.has('export') || params.has('from');
  useEffect(() => {
    if (legacy) nav(`/settings/data/export?${params.toString()}`, { replace: true });
  }, [legacy]); // eslint-disable-line react-hooks/exhaustive-deps
  if (legacy || d.loading || !d.me) return <LoadingFrame sub="settings" current={null} />;
  const me = d.me;
  const body = (
    <div className="hg-stack">
      <PageHeader
        title={copy.data}
        backLabel={copy.back}
        backTo={copy.title}
        onBack={() => nav('/settings')}
      />
      <div className="hg-list">
        <ListRow label={copy.exportScreen} nav onClick={() => nav('/settings/data/export')} />
        <ListRow
          label={copy.trash}
          value={copy.trashCount(trash.data?.length ?? 0)}
          soft
          onClick={() => nav('/settings/trash')}
        />
        <div className="hg-listrow hg-listrow--toggle">
          <Toggle
            label={copy.analytics}
            checked={!me.analytics_off}
            onChange={(on) =>
              updateMe({ analytics_off: !on })
                .then(() => qc.invalidateQueries({ queryKey: qk.me }))
                .catch(() => toast(copy.failed))
            }
          />
        </div>
      </div>
      <div className="hg-list">
        <ListRow label={copy.deleteAccount} nav onClick={() => nav('/settings/data/delete')} />
      </div>
    </div>
  );
  return <MainFrame sub="settings" current={null} columns={[body]} />;
}
