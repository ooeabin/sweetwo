import { endSessions, fetchSessions, qk } from '@sweetwo/api';
import { deviceLabel, formatMonthDay, todayKst } from '@sweetwo/core';
import {
  BottomSheet,
  Button,
  Field,
  ListRow,
  Modal,
  PageHeader,
  SectionHeader,
  Toggle,
} from '@sweetwo/ui';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useBackOr } from '../../../shared/back-or';
import type { LockStatus } from '../../../platform';
import { SheetSelect } from '../../../shared/sheet-select';
import { toast } from '../../../shared/toast';
import { lockedOutState, paths, session, signOut } from '../../auth';
import { LoadingFrame, MainFrame } from '../../frame';
import { copy } from '../copy';

type PinFor = 'off' | 'change';

// S-15 보안(docs/spec/25-settings.md): 앱은 앱 잠금 켜기·끄기, PIN 바꾸기(A-06), 생체 인증(Face ID·Touch ID·지문), 자동 잠금
// 1·5·15분·사용 안 함(기본 5분). 잠금 끄기·PIN 바꾸기 전 현재 PIN 확인. 로그인된 기기 목록(웹도): 기기별 ‘로그아웃’,
// “모든 기기에서 로그아웃”(이 기기도 로그아웃 → A-02). 2026-11-13 PIN은 선택: 꺼져 있으면 맨 위 권장 한 줄 + ‘켜기’.
// 2026-12-30 승인 시안: 잠금 설정은 설정 홈과 같은 흰 목록 한 묶음(스위치 줄은 `hg-listrow--toggle`), ‘지금 PIN’ 확인은
// 화면에 끼어들던 입력 줄 대신 바텀 시트, ‘모든 기기에서 로그아웃’은 기기 목록 맨 끝 줄(다른 줄과 같은 자리).
export function S15Security() {
  const nav = useNavigate();
  const goBack = useBackOr('/settings');
  const qc = useQueryClient();
  const bridge = session.bridge;
  const sessions = useQuery({ queryKey: qk.sessions, queryFn: fetchSessions });
  const [lock, setLock] = useState<LockStatus | null>(null);
  const [pinFor, setPinFor] = useState<PinFor | null>(null);
  const [pin, setPin] = useState('');
  const [pinError, setPinError] = useState(false);
  // 처리 중인 버튼(기기 id 또는 'all'), 2026-11-06 버튼 안 로딩
  const [busy, setBusy] = useState<string | null>(null);
  const [checking, setChecking] = useState(false);
  const [askAll, setAskAll] = useState(false);
  const refreshLock = () => bridge?.lock.status().then(setLock);
  useEffect(() => {
    void refreshLock();
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  const checkPin = async () => {
    if (!bridge || !pinFor || checking) return;
    setChecking(true);
    const r = await bridge.lock.verify(pin).finally(() => setChecking(false));
    if (!r.ok) {
      if (r.signedOut) {
        // 5번 틀림: 이 기기 데이터 비우고 A-02 + 안내(A-06과 같음, 2026-11-12 QA 11구간 S11-07)
        await signOut({ forgetPin: true });
        return void nav(paths.login, { replace: true, state: lockedOutState });
      }
      setPinError(true);
      return;
    }
    const what = pinFor;
    setPinFor(null);
    setPin('');
    if (what === 'off') {
      await bridge.lock.clear();
      await refreshLock();
      toast(copy.saved);
    } else nav(`${paths.pinSetup}?next=/settings/security`);
  };
  const run = async (key: string, f: () => Promise<unknown>, done: string) => {
    if (busy) return;
    setBusy(key);
    try {
      await f();
      await qc.invalidateQueries({ queryKey: qk.sessions });
      toast(done);
    } catch {
      toast(copy.failed);
    } finally {
      setBusy(null);
    }
  };
  const logoutAll = async () => {
    if (busy) return;
    setAskAll(false);
    setBusy('all');
    try {
      await endSessions();
      await signOut();
      nav(paths.login, { replace: true });
    } catch {
      toast(copy.failed);
      setBusy(null);
    }
  };

  if (sessions.isLoading) return <LoadingFrame sub="settings" current={null} />;
  const body = (
    <div className="hg-stack">
      <PageHeader
        title={copy.security}
        backLabel={copy.back}
        backTo={copy.title}
        onBack={goBack}
      />
      {bridge && lock && (
        <div className="hg-list">
          <div className="hg-listrow hg-listrow--toggle">
            <Toggle
              label={copy.appLock}
              // 2026-11-24 구역 5: 꺼져 있을 때 맨 위 권장 줄 + ‘켜기’ 대신 스위치 아래 보조 줄 하나(같은 일을 두 번 하던 것)
              help={lock.hasPin ? undefined : copy.lockRecommend}
              checked={lock.hasPin}
              onChange={(on) => {
                if (on) nav(`${paths.pinSetup}?next=/settings/security`);
                else {
                  setPinError(false);
                  setPinFor('off');
                }
              }}
            />
          </div>
          {lock.hasPin && (
            <>
              <ListRow
                label={copy.changePin}
                nav
                onClick={() => {
                  setPinError(false);
                  setPinFor('change');
                }}
              />
              {lock.touchIdAvailable && (
                <div className="hg-listrow hg-listrow--toggle">
                  <Toggle
                    label={copy.touchId(lock.bioKind ?? 'touch')}
                    checked={lock.touchIdEnabled}
                    onChange={(on) => bridge.lock.setTouchId(on).then(refreshLock)}
                  />
                </div>
              )}
              <SheetSelect<number>
                label={copy.autoLock}
                rowLabel={copy.autoLock}
                value={lock.autoLockMin}
                options={[1, 5, 15, 0]}
                nameOf={(m) => copy.autoLockOptions[m] ?? String(m)}
                onChange={(m) => void bridge.lock.setAutoLock(m).then(refreshLock)}
              />
            </>
          )}
        </div>
      )}
      {bridge && pinFor && (
        <BottomSheet
          title={copy.currentPin}
          closeLabel={copy.cancel}
          onClose={() => {
            setPinFor(null);
            setPin('');
          }}
          actions={
            <Button
              variant="primary"
              block
              disabled={pin.length !== 6}
              loading={checking}
              onClick={() => void checkPin()}
            >
              {copy.confirmMe}
            </Button>
          }
        >
          <Field
            label={copy.pinDigits}
            type="password"
            inputMode="numeric"
            autoComplete="off"
            autoFocus
            value={pin}
            error={pinError ? copy.pinWrong : undefined}
            onChange={(e) => setPin(e.target.value.replace(/\D/g, '').slice(0, 6))}
            onKeyDown={(e) => {
              if (e.key === 'Enter') void checkPin();
            }}
          />
        </BottomSheet>
      )}
      <section className="hg-stack" style={{ gap: 'var(--space-3)' }}>
        <SectionHeader title={copy.devices} />
        <div className="hg-list">
          {(sessions.data ?? []).map((s) => (
            <ListRow
              key={s.id}
              label={deviceLabel(s.userAgent)}
              sub={
                s.current
                  ? copy.thisDevice
                  : copy.lastUsed(formatMonthDay(todayKst(new Date(s.lastUsedAt))))
              }
              value={
                s.current ? undefined : (
                  <Button
                    variant="secondary"
                    size="sm"
                    loading={busy === s.id}
                    onClick={() => void run(s.id, () => endSessions(s.id), copy.loggedOutDevice)}
                  >
                    {copy.logoutDevice}
                  </Button>
                )
              }
              chevron={false}
            />
          ))}
          {/* 2026-11-23: 목록 흰 상자 맨 끝 줄에(회색 바탕 위에서는 빨강 글자 대비가 모자람).
              2026-12-30 승인 시안: 다른 줄과 같은 자리(ListRow 꼴, 글자 시작이 줄 이름과 같은 x) */}
          <div className="hg-listrow">
            <span />
            <span className="hg-listrow__text">
              <Button
                variant="link"
                className="hg-btn--danger-plain"
                // 글자 칸은 세로 flex라 버튼이 가로로 늘어나 글자가 가운데로 가는 것을 막는다
                style={{ alignSelf: 'flex-start' }}
                loading={busy === 'all'}
                onClick={() => setAskAll(true)}
              >
                {copy.logoutAll}
              </Button>
            </span>
          </div>
        </div>
      </section>
      {askAll && (
        <Modal
          title={copy.logoutAllQ}
          confirmLabel={copy.logoutAllOk}
          cancelLabel={copy.cancel}
          onConfirm={() => void logoutAll()}
          onCancel={() => setAskAll(false)}
        />
      )}
    </div>
  );
  return <MainFrame sub="settings" current={null} columns={[body]} />;
}
