import { avatarInitialCount, avatarInitials, avatarPhotoSrc } from '@sweetwo/core';
import { useState } from 'react';
import blackCat from '../assets/illustrations/avatar-cat-black.webp';
import blackCatPlain from '../assets/illustrations/avatar-cat-black-plain.webp';
import yellowCat from '../assets/illustrations/avatar-cat-yellow.webp';
import yellowCatPlain from '../assets/illustrations/avatar-cat-yellow-plain.webp';
import { cx } from './cx';
import { Icon } from './Icon';

// 앱 사용자 기본 프로필은 공간을 시작한 사람은 노랑, 합류한 사람은 검정. docs/design/components/Avatar.md
export type AvatarSize = 'sm' | 'md' | 'lg' | 'xl';

export interface AvatarProps {
  /** 닉네임(이름이나 애칭). 글자 아바타의 글자 */
  name?: string | null;
  /** 사람 번호: 먼저 시작한 사람 1, 합류한 사람 2(누가 보든 같음) */
  no?: 1 | 2;
  /** sm 24, md 32(기본), lg 40, xl 72. 다른 크기는 소비자 CSS가 정함 */
  size?: AvatarSize;
  /** 직접 올린 프로필 사진 주소(avatars 저장소의 서명 주소만 넘김) */
  src?: string;
  /** 파트너 빈 자리 */
  empty?: boolean;
  /**
   * 바탕 원 없이 캐릭터만(2026-12-18 사용자 결정 “칩에 들어가는 프로필 사진에는 배경색 빼고 캐릭터만”):
   * 기본 고양이 그림을 배경 없는 그림으로 바꾸고 원형 자르기도 하지 않는다(올린 사진에는 쓰지 않음)
   */
  plain?: boolean;
  /** 사진 대체 글(화면 읽기). 없으면 꾸밈이라 숨김 */
  alt?: string;
  className?: string;
}

const SIZE: Record<AvatarSize, string | false> = {
  sm: 'hg-avatar--sm',
  md: false,
  lg: 'hg-avatar--lg',
  xl: 'hg-avatar--xl',
};

const catFor = { 1: yellowCat, 2: blackCat };
const plainCatFor = { 1: yellowCatPlain, 2: blackCatPlain };

export function Avatar({ name, no, size = 'md', src, empty, plain, alt, className }: AvatarProps) {
  const [failed, setFailed] = useState<string | null>(null);
  const base = cx('hg-avatar', SIZE[size], className);
  const photo = avatarPhotoSrc(src, { empty, failed });
  const cat = !empty && no ? (plain ? plainCatFor[no] : catFor[no]) : undefined;
  const image = photo ?? cat;
  if (image)
    return (
      <span
        className={cx(base, 'hg-avatar--photo', plain && !photo && 'hg-avatar--plain')}
        aria-hidden={alt ? undefined : true}
      >
        <img src={image} alt={alt ?? ''} onError={photo ? () => setFailed(photo) : undefined} />
      </span>
    );
  const personColor = `hg-avatar--p${no ?? 1}`;
  const initials = empty ? '' : avatarInitials(name);
  if (!initials)
    return (
      <span
        className={cx(base, empty ? 'hg-avatar--empty' : personColor)}
        aria-hidden="true"
      >
        <Icon name="user" />
      </span>
    );
  return (
    <span
      className={cx(base, personColor, `hg-avatar--n${avatarInitialCount(name)}`)}
      aria-hidden="true"
    >
      {initials}
    </span>
  );
}
