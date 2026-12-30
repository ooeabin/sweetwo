import {
  fetchAssets,
  fetchMe,
  fetchRecordCounts,
  joinMovingRecords,
  qk,
  type JoinResult,
} from '@sweetwo/api';
import { formatWon } from '@sweetwo/core';
import {
  BottomSheet,
  ChoiceCards,
  List,
  ListRow,
  QuestionLayout,
  SectionHeader,
  QuestionSkeleton,
} from '@sweetwo/ui';
import { useQuery } from '@tanstack/react-query';
import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { toast } from '../../../shared/toast';
import { copy } from '../copy';

type Vis = 'all' | 'sum' | 'private';

// P-02a 혼자 쓰던 기록 옮기기(18): 월급·월급날, 내 명의 자산·부채(공개 범위 한 번, 기본 총액만 보여 주기)만 옮김.
// 목표·월급 계획·체크리스트는 안 옮김(원래 공간은 30일 보관 후 지움, 합류 전에 ‘사본 내려받기’ → S-18).
// ‘다음’ = 옮기고 합류(서버 join_moving_records). 옮길 내 명의 값이 없으면 “옮길 정보가 없어요”.
export function P02aMoveRecords({
  code,
  onDone,
  onCancel,
}: {
  code: string;
  onDone: (r: JoinResult) => void;
  onCancel: () => void;
}) {
  const nav = useNavigate();
  const me = useQuery({ queryKey: qk.me, queryFn: fetchMe });
  const assets = useQuery({ queryKey: qk.assets, queryFn: fetchAssets });
  const counts = useQuery({ queryKey: ['record-counts'], queryFn: fetchRecordCounts });
  const [vis, setVis] = useState<Record<string, Vis>>({});
  const [busy, setBusy] = useState(false);
  const [open, setOpen] = useState<string | null>(null);
  if (me.isLoading || assets.isLoading || counts.isLoading || !me.data) return <QuestionSkeleton />;
  const m = me.data;
  const mine = (assets.data ?? []).filter(
    (a) => a.owner === 'person' && (a.owner_user_id ?? a.created_by) === m.id && !a.deleted_at,
  );
  const visibilityOf = (a: (typeof mine)[number]) =>
    vis[a.id] ?? (a.visibility === 'private' ? 'private' : 'sum');
  const selected = mine.find((a) => a.id === open);
  const salary = m.monthly_income !== null;
  const day = m.payday_last ? copy.paydayLast : m.payday ? copy.paydayDay(m.payday) : null;
  const c = counts.data ?? { goals: 0, splits: 0, lists: 0 };
  const submit = async () => {
    if (busy) return;
    setBusy(true);
    try {
      const all = Object.fromEntries(mine.map((a) => [a.id, visibilityOf(a)])) as Record<
        string,
        Vis
      >;
      onDone(await joinMovingRecords(code, all));
    } catch {
      toast(copy.saveFailed, { label: copy.retry, onClick: () => void submit() });
    } finally {
      setBusy(false);
    }
  };
  return (
    <QuestionLayout
      title={copy.moveTitle}
      onBack={onCancel}
      primary={{ label: copy.next, loading: busy }}
      onSubmit={() => void submit()}
    >
      {!salary && !mine.length ? (
        <p className="hg-q__help">{copy.moveNone}</p>
      ) : (
        <>
          <SectionHeader title={copy.moveDo} />
          <List label={copy.moveDo}>
            {salary && (
              <ListRow
                label={copy.moveSalaryLabel}
                sub={day ? copy.moveDay(day) : undefined}
                value={formatWon(m.monthly_income ?? 0)}
              />
            )}
            {/* 2026-11-03 휴대폰 기본 드롭다운 대신: 줄 오른쪽에 공개 범위, 누르면 시트에서 고름 */}
            {mine.map((a) => (
              // 2026-11-11 S3-26: 금액은 이름 아래 줄(320px에서 금액이 꺾이지 않게)
              <ListRow
                key={a.id}
                label={a.name}
                sub={formatWon(a.amount)}
                value={copy.moveVis[visibilityOf(a)]}
                onClick={() => setOpen(a.id)}
              />
            ))}
          </List>
        </>
      )}
      <SectionHeader title={copy.moveSkip} />
      <List label={copy.moveSkip}>
        {(['goals', 'splits', 'lists'] as const).map((k) => (
          <ListRow key={k} label={copy.moveSkipItems[k]} value={copy.moveCount(c[k])} />
        ))}
      </List>
      <p className="hg-help" style={{ margin: 0 }}>
        {copy.moveKeep}{' '}
        <button
          type="button"
          className="hg-btn hg-btn--link"
          // 사본을 받고 뒤로 = 이 초대(S3-07). 옮기기 화면은 ‘합류하기’를 다시 눌러 열림
          onClick={() =>
            nav('/settings/data/export', { state: { back: `/i/${code}`, backLabel: copy.join } })
          }
        >
          {copy.moveCopy}
        </button>
      </p>
      {selected && (
        <BottomSheet title={copy.moveVisLabel(selected.name)} onClose={() => setOpen(null)}>
          <ChoiceCards<Vis>
            label={copy.moveVisLabel(selected.name)}
            value={visibilityOf(selected)}
            onChange={(v) => setVis({ ...vis, [selected.id]: v })}
            onPick={() => setOpen(null)}
            options={(['all', 'sum', 'private'] as Vis[]).map((v) => ({
              value: v,
              label: copy.moveVis[v] ?? v,
              icon: (
                {
                  all: 'choice-vis-all',
                  sum: 'choice-vis-sum',
                  private: 'choice-vis-private',
                } as const
              )[v],
            }))}
          />
        </BottomSheet>
      )}
    </QuestionLayout>
  );
}
