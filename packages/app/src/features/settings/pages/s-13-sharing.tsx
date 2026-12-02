import {
  AssetForbiddenError,
  fetchAssets,
  fetchOpenRankRequest,
  qk,
  rankKeys,
  setAssetShareDefault,
  turnOffRankConsent,
  updateAsset,
  type Asset,
} from '@sweetwo/api';
import { Button, ListRow, PageHeader, SectionHeader, Toggle } from '@sweetwo/ui';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { useBackOr } from '../../../shared/back-or';
import { track } from '../../../shared/analytics';
import { SheetSelect } from '../../../shared/sheet-select';
import { toast } from '../../../shared/toast';
import { LoadingFrame, MainFrame } from '../../frame';
import { copy } from '../copy';
import { useSettingsData } from '../data';

type Vis = 'all' | 'sum' | 'private';
const VIS: Vis[] = ['all', 'sum', 'private'];

// S-13 공개 범위(25 ‘S-13 공개 범위 (한 목록)’, 08 6장, 2026-11-13 한 곳 한 목록):
// 2026-11-30 v3(ADR 0011): 0번 보이는 모습 보기(S-13p), ① 내 월급 계획 공개, ② 같이 모으기 묶음 공개는 없앰.
// 맨 아래 회색 “월급, 월급 계획, 저축·투자, 경조사, 공동 명의는 늘 같이 봐요”
// ③ 자산·부채: 새 항목 기본값(처음 자산을 입력할 때 고른 값, 그 전엔 비어 있음) + 내 명의 항목마다(모두 / 총액만 / 숨기기)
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
  const assets = useQuery({ queryKey: qk.assets, queryFn: fetchAssets });
  const rankReq = useQuery({
    queryKey: qk.rankRequest,
    queryFn: fetchOpenRankRequest,
    enabled: joined,
  });
  const [ask, setAsk] = useState<Vis | null>(null);
  const [busy, setBusy] = useState(false);
  if (d.loading || !d.me || !d.c || !d.space || assets.isLoading)
    return <LoadingFrame sub="settings" current={null} />;
  const me = d.me;
  const c = d.c;
  const mine = (assets.data ?? []).filter((a) => a.owner === 'person' && a.owner_user_id === me.id);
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
  const setDefault = (v: Vis, all: boolean) =>
    run(async () => {
      await setAssetShareDefault(v);
      if (all)
        await Promise.all(
          mine.filter((a) => a.visibility !== v).map((a) => updateAsset(a.id, { visibility: v })),
        );
    }, [qk.me, qk.assets]);
  const differ = (v: Vis) => mine.filter((a) => a.visibility !== v).length;
  const label = (a: Asset) => (a.side === 'debt' ? `${a.name} ${copy.visDebt}` : a.name);
  const visName = (v: Vis) => copy.assetVis[v] ?? v;
  const myRankOpen = rankReq.data && rankReq.data.from_user === me.id ? rankReq.data : null;

  const body = (
    <div className="hg-stack">
      <PageHeader
        title={copy.visTitle}
        backLabel={copy.back}
        backTo={next ? undefined : copy.title}
        onBack={goBack}
      />
      {/* ③ 자산·부채 */}
      <section className="hg-stack" style={{ gap: 'var(--space-3)' }}>
        <SectionHeader title={copy.assetsTitle} />
        <div className="hg-list">
          {me.asset_share_default ? (
            <SheetSelect<Vis>
              label={copy.visDefault}
              rowLabel={copy.visDefault}
              value={me.asset_share_default}
              options={VIS}
              nameOf={visName}
              subOf={(v) => copy.assetVisHelp[v]}
              onChange={(v) => {
                if (differ(v) > 0) setAsk(v);
                else void setDefault(v, false);
              }}
            />
          ) : (
            <ListRow label={copy.visDefault} value={copy.assetDefaultNone} soft chevron={false} />
          )}
        </div>
        {me.asset_share_default && copy.assetVisHelp[me.asset_share_default] && (
          <p className="hg-help" style={{ margin: 0 }}>
            {copy.assetVisHelp[me.asset_share_default]}
          </p>
        )}
        {ask && (
          <div className="hg-stack" role="alertdialog" aria-label={copy.visApplyAll(differ(ask))}>
            <p className="hg-text hg-text--strong">{copy.visApplyAll(differ(ask))}</p>
            <div className="hg-row" style={{ gap: 'var(--space-2)' }}>
              <Button
                variant="primary"
                size="sm"
                onClick={() => {
                  const v = ask;
                  setAsk(null);
                  void setDefault(v, true);
                }}
              >
                {copy.visAll}
              </Button>
              <Button
                variant="secondary"
                size="sm"
                onClick={() => {
                  const v = ask;
                  setAsk(null);
                  void setDefault(v, false);
                }}
              >
                {copy.visNewOnly}
              </Button>
            </div>
          </div>
        )}
        {mine.length === 0 ? (
          <p className="hg-help" style={{ margin: 0 }}>
            {copy.visNone}
          </p>
        ) : (
          <div className="hg-list">
            {mine.map((a) => (
              <SheetSelect<Vis>
                key={a.id}
                label={copy.visLabel(a.name)}
                rowLabel={label(a)}
                value={a.visibility}
                options={VIS}
                nameOf={visName}
                subOf={(v) => copy.assetVisHelp[v]}
                onChange={(v) => void run(() => updateAsset(a.id, { visibility: v }), [qk.assets])}
              />
            ))}
          </div>
        )}
      </section>
      {/* ④ 자산 순위 같이 보기 */}
      {joined && (
        <section className="hg-stack" style={{ gap: 'var(--space-3)' }}>
          <SectionHeader title={copy.rankTitle} />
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
