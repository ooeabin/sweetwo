import { qk } from '@sweetwo/api';
import { useQueryClient } from '@tanstack/react-query';
import { useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { nextScreen } from '../frame';
import { spaceQuery } from '../../shared/space-query';
import { toast } from '../../shared/toast';
import { copy } from './copy';
import { saveMe, useJoinData } from './data';
import { finishJoin } from './join-split';

export const joinPath = (id: string) => `/join/${id}`;

/** 합류를 마친 다음 화면: P-11 알림 종류(2026-12-17 P-09 모은 금액을 없애 바로 알림 질문) */
export const afterJoinScreen = () => 'p-11';

/**
 * 진행 막대(18): P-03, P-05, P-05b. 월급 계획(P-06)는 안 보여 줌(2026-11-03, 온보딩 ADR 0005처럼).
 * 2026-11-11 P-03a 출생연도를 뺌, 2026-11-30 P-04 형태 확인을 뺌(ADR 0011)
 */
const BAR = ['p-03', 'p-05', 'p-05b'];

/**
 * 합류 화면 순서(18 ‘파트너 합류 v3’): P-03 → P-05 → P-05b → 합류 완료 → P-11
 * (2026-12-11 P-10 축하, 2026-12-17 P-09 모은 금액 없앰).
 * 월급이 없으면 P-05b 없이 끝. 시작한 사람이 아직 온보딩 중이어도 같은 순서(합류만 하고 홈 대기)
 */
export function joinScreens(): string[] {
  return [...BAR];
}
/**
 * 합류 흐름에서 뺀 화면 → 그 화면 바로 앞 화면(이어하기). P-03a 출생연도(2026-11-11 뺌), P-06(2026-11-25),
 * P-04 형태 확인·P-05c 용돈(2026-11-30 ADR 0011)
 */
export const JOIN_REMOVED: Readonly<Record<string, string>> = {
  'p-03a': 'p-03',
  'p-06': 'p-03',
  'p-04': 'p-03',
  'p-05c': 'p-05',
  // 2026-12-11 사용자 결정 “초대 받은 계정은 홈으로 이동 전에 ‘~님과 연결됐어요!’ 화면 제거”:
  // 축하 자리는 초대한 사람(O-70)만 본다. 여기 멈춰 있던 사람은 앞 화면 다음(= 알림 질문 P-11)으로
  'p-10': 'p-05b',
};

/** 뺀 화면에 멈춘 사람이 갈 곳: 앞 화면의 다음 화면. 뺀 화면이 아니면 null */
export function movedJoinScreen(id: string): string | null {
  const after = JOIN_REMOVED[id];
  if (!after) return null;
  const list = joinScreens();
  const i = list.indexOf(after);
  return (i >= 0 ? list[i + 1] : undefined) ?? list[0] ?? 'p-03';
}
/** 온보딩과 같은 얇은 주황 막대(ChapterBar, 2026-11-03). 칸 수는 지금 흐름의 화면 수. 예전 P-06은 끝까지(S3-23) */
export const joinChapter = (id: string, list: readonly string[] = BAR) => {
  const bar = list.includes(id) ? list : BAR;
  const total = Math.max(bar.length, 1);
  const done = Math.max(bar.indexOf(id), 0) + 1;
  return {
    index: 1,
    total: 1,
    name: '',
    label: '합류',
    fill: (done / total) * 100,
    steps: { total, done },
  };
};

/** 합류 화면 하나: 멈춘 화면 기록, 저장 뒤 다음(마지막이면 합류를 마치고 (P-09) → P-10), 뒤로 */
export function useJoinStep(id: string) {
  const nav = useNavigate();
  const qc = useQueryClient();
  const d = useJoinData();
  const [saving, setSaving] = useState(false);
  const list = joinScreens();
  const i = list.indexOf(id);

  const marked = useRef(false);
  useEffect(() => {
    // 합류를 마치기 전에만 멈춘 화면 기록
    if (!d.ready || !d.me || marked.current || d.me.onboarding_done_at) return;
    marked.current = true;
    if (d.me.onboarding_step !== id.toUpperCase())
      void saveMe({ onboarding_step: id.toUpperCase() }).catch(() => undefined);
  }, [d.ready, d.me, id]);

  /** next: 다음 화면(기본 순서대로). null이면 여기서 합류를 마침(월급 없음 → P-05b 건너뜀) */
  const done = async (save?: () => Promise<unknown>, next?: string | null) => {
    if (saving) return;
    setSaving(true);
    try {
      await save?.();
      const to = next === null ? undefined : (next ?? list[i + 1]);
      // 마지막 화면: 추천 월급 계획으로 합류 완료(월급 계획 화면 없이, 첫 확인 목록은 다음 월급날)
      if (!to) {
        const r = await finishJoin(d);
        if (r === 'split_changed') throw new Error('split_changed');
        // 그 사이 시작한 사람이 초대를 취소했거나 잡아 둔 24시간이 지남: 합류가 끝난 초대 안내(JoinRoute)
        if (r === 'ended') {
          setSaving(false);
          return;
        }
      }
      await d.refetch().catch(() => undefined);
      // 합류를 마쳤으면 **우리 둘 공간을 다시 받아 두고** 넘어간다(2026-12-11): 이 값이 낡아 있으면
      // 다음 화면에서 홈으로 갈 때 화면 문이 아직 ‘합류 전’으로 보고 합류 대기(O-70)로 되돌린다.
      // 예전에는 축하 화면(P-10)에서 사람이 버튼을 누르는 동안 저절로 새로 받아져 드러나지 않았다
      if (!to)
        await Promise.all([
          qc.fetchQuery(spaceQuery).catch(() => undefined),
          qc.invalidateQueries({ queryKey: qk.partner }),
        ]);
      setSaving(false);
      // 합류를 마치면 모은 금액(P-09, 더할 공동 저금이 없으면 그 화면이 바로 넘김) → 알림(P-11)
      // → A-06 권장 → 홈(2026-12-11 사용자 결정으로 축하 P-10은 없앰: 축하는 초대한 사람 O-70만)
      if (!to) nav(joinPath(afterJoinScreen()), nextScreen());
      else nav(joinPath(to));
    } catch {
      setSaving(false);
      toast(copy.saveFailed, { label: copy.retry, onClick: () => void done(save, next) });
    }
  };

  return {
    d,
    saving,
    chapter: joinChapter(id, list),
    /** 이 흐름의 마지막 화면(저장 = 합류 완료) */
    last: i === list.length - 1,
    done,
    onBack: i > 0 ? () => nav(joinPath(list[i - 1] ?? 'p-03')) : undefined,
  };
}
