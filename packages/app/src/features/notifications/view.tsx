import { maskMoney, notiTime } from '@sweetwo/core';
import { useOnline } from '../../shared/online';
import { Button, leadOf, NotificationPanel } from '@sweetwo/ui';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { fetchRevertibleNotifications, qk, revertPartnerChange, RevertGone } from '@sweetwo/api';
import { track } from '../../shared/analytics';
import { toast } from '../../shared/toast';
import { useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useMask } from '../../shared/mask';
import { sharedCopy } from '../../shared/copy';
import { copy } from './copy';
import { markRead, useNotiList, useOpenNotification } from './data';
import { landingName } from './landing';

/** N-01·N-02 공통 내용: 최신순 한 목록(기간 묶음 없음), 줄, 모두 읽음, 더 불러오기, 실패·오프라인 */
export function NotiView({ variant, onClose }: { variant: 'sheet' | 'page'; onClose: () => void }) {
  const qc = useQueryClient();
  const nav = useNavigate();
  const list = useNotiList();
  const open = useOpenNotification();
  const { masked } = useMask();
  // R-08: 같이 쓰는 것을 상대가 바꾼 알림 중 지금 돌릴 수 있는 것(서버가 고름: 그 뒤 안 바뀜, 같이 쓰는 항목만)
  const revertible = useQuery({
    queryKey: qk.revertibleNotis,
    queryFn: fetchRevertibleNotifications,
  });
  const [reverting, setReverting] = useState<string | null>(null);
  const revert = async (id: string, createdAt: string) => {
    if (reverting) return;
    setReverting(id);
    try {
      await revertPartnerChange(id);
      track('partner_change_reverted', {
        hours_since_change: Math.max(
          0,
          Math.floor((Date.now() - Date.parse(createdAt)) / 3_600_000),
        ),
      });
      toast(copy.reverted);
      // 돌린 값이 화면 여기저기(저금, 월급 계획, 캘린더)에 있어 모두 다시 읽음
      await qc.invalidateQueries();
    } catch (e) {
      toast(e instanceof RevertGone ? copy.revertGone : copy.revertFailed);
      void revertible.refetch();
    } finally {
      setReverting(null);
    }
  };
  const online = useOnline();
  // 0.3초 넘게 걸릴 때만 Skeleton
  const [slow, setSlow] = useState(false);
  const timer = useRef<ReturnType<typeof setTimeout>>();
  useEffect(() => {
    if (!list.isLoading) return setSlow(false);
    timer.current = setTimeout(() => setSlow(true), 300);
    return () => clearTimeout(timer.current);
  }, [list.isLoading]);

  const rows = (list.data?.pages ?? []).flat();
  const now = new Date();
  const item = (n: (typeof rows)[number]) => ({
    id: n.id,
    msg: masked ? maskMoney(n.title) : n.title,
    // 시간 옆 이동할 화면 이름(2026-12-31 승인 시안). 모르는 목적지는 시간만
    time: copy.meta(notiTime(n.created_at, now), landingName(n.target)),
    read: !!n.read_at,
    // 알림 아이콘(기획서 14 ‘센터 표시’ Phosphor 이름 → lead-kinds.ts noti 표, 모르는 것은 종)
    ...leadOf('noti', n.icon),
    ...(revertible.data?.includes(n.id)
      ? {
          action: {
            label: copy.revert,
            busy: reverting === n.id,
            onClick: () => void revert(n.id, n.created_at),
          },
        }
      : {}),
  });
  // 기간 묶음(오늘·이번 주·이전) 없이 최신순 한 목록(2026-12-31 승인 시안, 서버가 최신순으로 줌)
  const items = rows.map(item);

  // 알림 화면(page)은 닫지(뒤로 가지) 않고 그대로 두고 앞으로: 닫으면 뒤로 가기가 설정 이동을 이겨 홈에 남았고,
  // 알림 설정 ‹가 알림으로 돌아오게 하려면 알림 화면이 기록에 남아 있어야 함(2026-11-16)
  const goSettings = () => {
    if (variant !== 'page') onClose();
    nav('/settings/notifications');
  };

  // 회색 글자 버튼(2026-12-31 사용자 결정: 보조 작은 버튼이 너무 커서). 누르는 칸 44는 hg-btn--link 공통
  const pickKinds = (
    <Button variant="link" onClick={goSettings}>
      {copy.pickKinds}
    </Button>
  );

  return (
    <NotificationPanel
      variant={variant}
      labels={{
        title: copy.title,
        readAll: copy.readAll,
        settings: copy.settings,
        close: copy.close,
        back: copy.back,
        emptyTitle: copy.empty,
        unread: copy.unread,
      }}
      items={items}
      loading={list.isLoading && slow}
      error={
        list.isError && !rows.length
          ? { text: sharedCopy.errorTitle, retry: copy.retry, onRetry: () => void list.refetch() }
          : undefined
      }
      notice={
        online ? undefined : (
          <p className="hg-help" style={{ margin: 0, padding: 'var(--space-2) var(--space-5)' }}>
            {copy.offline}
          </p>
        )
      }
      after={
        // 알림이 거의 없을 때(3개 이하, 더 불러올 것 없음) 다음 행동 하나(2026-11-25 사용자 확정): 알림 종류 고르기 → S-14 알림 설정
        rows.length > 0 && rows.length <= 3 && !list.hasNextPage ? pickKinds : undefined
      }
      // N-02 화면은 빈 상태에서도 같은 버튼 하나(2026-11-27 ‘버튼·색 정리’ 결정 8, 맨 아래 ‘알림 설정’ 줄 대신). N-01 시트는 머리 설정 아이콘
      emptyAction={variant === 'page' ? pickKinds : undefined}
      onItem={(id) => {
        const n = rows.find((x) => x.id === id);
        if (n) void open(n);
      }}
      onReadAll={() => void markRead(qc)}
      onSettings={goSettings}
      onClose={onClose}
      onEnd={list.hasNextPage ? () => void list.fetchNextPage() : undefined}
      more={list.isFetchingNextPage}
    />
  );
}
