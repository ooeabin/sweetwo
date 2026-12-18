import { fetchAvatars, qk } from '@sweetwo/api';
import { Avatar } from '@sweetwo/ui';
import { useQuery } from '@tanstack/react-query';

/** 같은 공간에 저장된 프로필 사진 주소. 주소가 없으면 Avatar에서 기본 고양이를 표시한다. */
export function usePeopleArt(): (userId: string | null | undefined) => string | undefined {
  const q = useQuery({ queryKey: qk.avatars, queryFn: fetchAvatars, staleTime: 30 * 60_000 });
  return (id) => (id && q.data ? q.data.photos[id] : undefined);
}

// 사람 원(Avatar). 직접 올린 사진이 있으면 사진, 없으면 기본 고양이. 시작한 사람 1, 합류한 사람 2(누가 보든 같음)
export function PersonDot({
  name,
  starter,
  userId,
  className,
  size,
  plain,
}: {
  name: string;
  starter: boolean;
  userId?: string | null;
  className?: string;
  /** Avatar 크기 단계(홈 H-10 머리는 sm 24, 2026-11-26) */
  size?: 'sm' | 'md' | 'lg';
  /** 바탕 원 없이 캐릭터만(2026-12-18, W-02 누구 몫 칩) */
  plain?: boolean;
}) {
  const src = usePeopleArt()(userId);
  return (
    <Avatar
      name={name}
      no={starter ? 1 : 2}
      src={src}
      size={size}
      plain={plain}
      className={className}
    />
  );
}
