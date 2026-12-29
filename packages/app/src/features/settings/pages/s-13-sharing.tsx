import {
  AssetForbiddenError,
  fetchOpenRankRequest,
  qk,
  rankKeys,
  turnOffRankConsent,
} from '@sweetwo/api';
import { Button, PageHeader, Toggle } from '@sweetwo/ui';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { useBackOr } from '../../../shared/back-or';
import { track } from '../../../shared/analytics';
import { toast } from '../../../shared/toast';
import { LoadingFrame, MainFrame } from '../../frame';
import { copy } from '../copy';
import { useSettingsData } from '../data';


// S-13 공개 범위(25 ‘S-13 공개 범위 (한 목록)’, 08 6장, 2026-11-13 한 곳 한 목록):
// 2026-11-30 v3(ADR 0011): 0번 보이는 모습 보기(S-13p), ① 내 월급 계획 공개, ② 같이 모으기 묶음 공개는 없앰.
// 맨 아래 회색 “월급, 월급 계획, 저축·투자, 경조사, 공동 명의는 늘 같이 봐요”
// ③ 자산·부채 공개 범위는 2026-12-22 사용자 결정 ‘공개 범위 기능 없애자’로 없앰(자산도 늘 둘 다 본다)
// ④ 자산 순위 같이 보기: 켜면 F-08c(/assets/rank/consent, 동의 보내기), 끄면 set_rank_consent(false)
// 저금마다 공개(옛 ‘금액만 보여 주기’ 저금)는 없앰. ?next=로 열면 맨 아래 ‘확인’(합류 뒤 한 번 확인).
export function S13Sharing() {
  const nav = useNavigate();
  const qc = useQueryClient();
  const [params] = useSearchParams();
  const next = params.get('next');
  const goBack = useBackOr(next ?? '/settings');
  const d = useSettingsData();
  const joined = !!d.c?.joined;
  const rankReq = useQuery({
    queryKey: qk.rankRequest,
    queryFn: fetchOpenRankRequest,
    enabled: joined,
  });
  const [busy, setBusy] = useState(false);
  if (d.loading || !d.me || !d.c || !d.space)
    return <LoadingFrame sub="settings" current={null} />;
  const me = d.me;
  const c = d.c;
  const run = async (
    f: () => Promise<unknown>,
    keys: readonly (readonly unknown[])[],
    ok = copy.saved,
  ) => {
    if (busy) return;
    setBusy(true);
    try {
      await f();
      await Promise.all(keys.map((k) => qc.invalidateQueries({ queryKey: k })));
      toast(ok);
    } catch (e) {
      toast(e instanceof AssetForbiddenError ? copy.previewNoPartner : copy.failed);
    } finally {
      setBusy(false);
    }
  };
  const myRankOpen = rankReq.data && rankReq.data.from_user === me.id ? rankReq.data : null;

  const body = (
    <div className="hg-stack">
      <PageHeader
        title={copy.visTitle}
        backLabel={copy.back}
        backTo={next ? undefined : copy.title}
        onBack={goBack}
      />
      {/* 2026-12-22 사용자 결정 ‘공개 범위 기능 없애자’: ③ 자산·부채 공개 범위 묶음은 없앴다(자산은 늘 둘 다 본다) */}
      {/* ④ 자산 순위 같이 보기 */}
      {/* 2026-12-29: 머리 제목이 이미 ‘자산 순위 같이 보기’라 같은 말을 묶음 머리로 또 쓰지 않는다 */}
      {joined && (
        <section className="hg-stack" style={{ gap: 'var(--space-3)' }}>
          <div className="hg-card">
            <Toggle
              label={copy.rankToggle}
              help={myRankOpen ? copy.rankWaiting(c.partnerName) : copy.rankHelp}
              checked={me.rank_consent}
              onChange={(on) =>
                // 켜기는 F-08c(순위 같이 보기 동의 보내기, PR 12)에서, 끄기는 바로
                on
                  ? nav('/assets/rank/consent')
                  : run(turnOffRankConsent, rankKeys).then(() =>
                      track('rank_consent_turned_off', {}),
                    )
              }
            />
          </div>
        </section>
      )}
      <p className="hg-help" style={{ margin: 0 }}>
        {copy.alwaysShared}
      </p>
      {next && (
        <div className="hg-row">
          <Button variant="primary" onClick={() => nav(next, { replace: true })}>
            {copy.ok}
          </Button>
        </div>
      )}
    </div>
  );
  return <MainFrame sub="settings" current={null} columns={[body]} />;
}
