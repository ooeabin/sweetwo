import { useCallback, useEffect, useState } from 'react';
import type { AssetSide } from '@sweetwo/core';

/**
 * 빈 폴더(2026-12-22 사용자 결정 “자산 추가·부채 추가를 누르면 바텀 시트로 어떤 폴더를 추가할지만 묻고
 * 바로 폴더만 추가되게 하자, 폴더 내에 들어가서 파일만 따로 추가”).
 *
 * 폴더는 묶음(`grp`)이라 서버에 제 행이 없다 — 파일(자산)이 하나라도 있으면 그 묶음이 폴더로 보인다.
 * 그래서 **아직 파일이 없는 폴더**만 이 기기에 적어 둔다(공간마다 따로). 파일이 들어오면 진짜 폴더가 되어
 * 여기서 빠지고, 폴더를 지우면 파일과 함께 여기서도 지운다.
 * 기기에만 남는 기록이라 파트너 화면에는 파일이 하나라도 생겨야 폴더가 보인다(빈 폴더는 보여 줄 게 없다).
 */
export type EmptyFolder = { side: AssetSide; grp: string };

const keyOf = (spaceId: string) => `sweetwo.assets.empty-folders.${spaceId}`;
const idOf = (f: EmptyFolder) => `${f.side}:${f.grp}`;

function read(spaceId: string): EmptyFolder[] {
  try {
    const raw = localStorage.getItem(keyOf(spaceId));
    if (!raw) return [];
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.flatMap((x) => {
      if (typeof x !== 'string') return [];
      const [side, grp] = x.split(':');
      return side === 'asset' || side === 'debt' ? [{ side, grp: grp ?? '' }] : [];
    });
  } catch {
    return [];
  }
}

function write(spaceId: string, list: EmptyFolder[]) {
  try {
    localStorage.setItem(keyOf(spaceId), JSON.stringify(list.map(idOf)));
  } catch {
    // 저장할 수 없는 브라우저(사생활 보호 모드)에서는 이번 화면에서만 기억한다
  }
}

/** 빈 폴더 목록과 더하기·빼기. `filled`는 이미 파일이 있는 폴더 키(`side:grp`)라 목록에서 빠진다 */
export function useEmptyFolders(spaceId: string | undefined, filled: readonly string[]) {
  const [list, setList] = useState<EmptyFolder[]>(() => (spaceId ? read(spaceId) : []));

  useEffect(() => {
    setList(spaceId ? read(spaceId) : []);
  }, [spaceId]);

  // 파일이 생긴 폴더는 진짜 폴더가 되어 이 목록에서 빠진다(쌓이지 않게 저장본도 정리)
  useEffect(() => {
    if (!spaceId) return;
    setList((prev) => {
      const next = prev.filter((f) => !filled.includes(idOf(f)));
      if (next.length === prev.length) return prev;
      write(spaceId, next);
      return next;
    });
  }, [spaceId, filled]);

  const add = useCallback(
    (f: EmptyFolder) => {
      if (!spaceId) return;
      setList((prev) => {
        if (prev.some((x) => idOf(x) === idOf(f))) return prev;
        const next = [...prev, f];
        write(spaceId, next);
        return next;
      });
    },
    [spaceId],
  );

  const remove = useCallback(
    (f: EmptyFolder) => {
      if (!spaceId) return;
      setList((prev) => {
        const next = prev.filter((x) => idOf(x) !== idOf(f));
        if (next.length === prev.length) return prev;
        write(spaceId, next);
        return next;
      });
    },
    [spaceId],
  );

  return { list, add, remove };
}

/**
 * 폴더는 남기고 파일만 지웠을 때(2026-12-23 사용자 결정 “하나 남은 파일을 지웠는데 폴더도 같이 지워지네”):
 * 마지막 파일이 빠지면 그 묶음은 서버에서 사라지므로, 빈 폴더로 이 기기에 적어 둔다
 */
export function addEmptyFolder(spaceId: string | undefined, f: EmptyFolder) {
  if (!spaceId) return;
  const list = read(spaceId);
  if (list.some((x) => idOf(x) === idOf(f))) return;
  write(spaceId, [...list, f]);
}

/** 화면 밖(F-02 폴더 지우기)에서도 한 줄로 지울 수 있게 */
export function dropEmptyFolder(spaceId: string | undefined, f: EmptyFolder) {
  if (!spaceId) return;
  write(
    spaceId,
    read(spaceId).filter((x) => idOf(x) !== idOf(f)),
  );
}
