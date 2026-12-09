import { AuthCallError } from './auth';
import { supabase } from './client';

// 프로필 사진(25 S-11). 저장소 avatars/{space_id}/{user_id}.jpg, 같은 공간 두 사람만 읽음. 보여 줄 때는 1시간짜리 서명 주소.
const fail = (e: { message?: string } | null) => {
  if (e) throw new AuthCallError(e.message?.includes('fetch') ? 'network' : 'unknown');
};
const BUCKET = 'avatars';

// 사진으로 인정하는 경로는 우리 저장소의 avatars/{space_id}/{user_id}.jpg 하나뿐(2026-11-18). 소셜 계정(구글, 카카오) 사진 주소나 다른 값은 무시
const AVATAR_PATH = /^[\w-]+\/[\w-]+\.jpg$/;
export const isAvatarPath = (path: unknown): path is string =>
  typeof path === 'string' && AVATAR_PATH.test(path);

/** 같은 공간에 저장된 프로필 사진의 사람 ID와 서명 주소. 저장된 사진이 없으면 기본 고양이를 표시한다. */
export async function fetchAvatars(): Promise<{ photos: Record<string, string> }> {
  const { data, error } = await supabase().rpc('space_avatars');
  fail(error);
  const rows = (data ?? []).filter((r): r is typeof r & { path: string } => isAvatarPath(r.path));
  const photos: Record<string, string> = {};
  if (!rows.length) return { photos };
  const signed = await supabase()
    .storage.from(BUCKET)
    .createSignedUrls(
      rows.map((r) => r.path),
      3600,
    );
  fail(signed.error);
  rows.forEach((r, i) => {
    const url = signed.data?.[i]?.signedUrl;
    // 바뀐 사진을 바로 보이게 시각을 붙임
    if (url) photos[r.user_id] = `${url}&v=${encodeURIComponent(r.updated_at ?? '')}`;
  });
  return { photos };
}

/** 정사각 512px JPEG 올리기 → 경로 저장 */
export async function uploadAvatar(spaceId: string, userId: string, jpeg: Blob) {
  const path = `${spaceId}/${userId}.jpg`;
  const up = await supabase()
    .storage.from(BUCKET)
    .upload(path, jpeg, { upsert: true, contentType: 'image/jpeg', cacheControl: '0' });
  fail(up.error);
  const { error } = await supabase().rpc('set_avatar', { p_path: path });
  fail(error);
  return path;
}

/** 사진 지우기 → 기본 고양이 아바타 */
export async function removeAvatar(spaceId: string, userId: string) {
  const { error } = await supabase().rpc('set_avatar', {});
  fail(error);
  await supabase()
    .storage.from(BUCKET)
    .remove([`${spaceId}/${userId}.jpg`]);
}

/** S-11 ‘로그인’ 줄: 가입한 소셜 계정 이메일(없으면 null, 25 S-11 3번, 2026-11-12 QA 11구간 S11-11) */
export async function fetchLoginEmail(): Promise<string | null> {
  const { data, error } = await supabase().rpc('my_login_email');
  fail(error);
  return typeof data === 'string' && data ? data : null;
}
