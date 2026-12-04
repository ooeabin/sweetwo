import { fetchAvatars, qk, removeAvatar, uploadAvatar } from '@sweetwo/api';
import { Button, QuestionLayout, QuestionSkeleton } from '@sweetwo/ui';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { useLocation } from 'react-router-dom';
import { useBackOr } from '../../../shared/back-or';
import { useRemoveConfirm } from '../../../shared/confirm';
import { sharedCopy } from '../../../shared/copy';
import { track } from '../../../shared/analytics';
import { PhotoPick } from '../../../shared/photo-pick';
import { carryToast, toast } from '../../../shared/toast';
import { copy } from '../copy';
import { useSettingsData } from '../data';

// S-11e 프로필 사진(25 S-11e, 디자인 ImageCrop): 올리기(고르기·끌어 놓기, 고지 줄은 2026-12-03 사용자 결정으로 없앰,
// 사진이 있으면 아래 ‘사진 지우기’ 글자 버튼) → 자르기(정사각 틀, 확대,
// 원형 미리보기) → “저장할게요”: 정사각 512px JPEG로 다시 그려(EXIF 위치 정보 없음) 저장 → S-11, “사진을 바꿨어요”.
// 고르기·자르기는 shared/photo-pick. 설정 하위 화면과 같은 QuestionLayout.
// 2026-11-05 지정 아바타 고르기 격자 없앰(사진이 없으면 닉네임 글자. 소셜 계정 사진은 받지도 쓰지도 않음, 2026-11-18)
export function S11ePhoto() {
  const qc = useQueryClient();
  const d = useSettingsData();
  const [saving, setSaving] = useState(false);
  const [clearing, setClearing] = useState(false);
  // 2026-12-04 사용자 결정 ‘확인창 기준’: 지우기는 늘 확인창
  const removeAsk = useRemoveConfirm({ body: sharedCopy.removeForeverBody, busy: clearing });
  // 2026-12-03 사용자 결정으로 ‘사진 지우기’가 S-11 옆 글자 버튼에서 이 화면으로 옮겨 옴(사진이 있을 때만)
  const avatars = useQuery({ queryKey: qk.avatars, queryFn: fetchAvatars });
  // S-11에서 Avatar에 끌어 놓은 사진이면 바로 받음
  const dropped = (useLocation().state as { file?: unknown } | null)?.file;
  const back = useBackOr('/settings/me');
  if (d.loading || !d.me || !d.c) return <QuestionSkeleton title={copy.photo} onBack={back} />;
  const me = d.me;
  const photo = avatars.data?.photos[me.id] ?? null;
  const clear = async () => {
    if (!me.space_id || clearing) return;
    setClearing(true);
    try {
      await removeAvatar(me.space_id, me.id);
      await qc.invalidateQueries({ queryKey: qk.avatars });
      track('profile_photo_changed', { action: 'remove' });
      carryToast(copy.photoRemoved);
      back();
    } catch {
      toast(copy.failed);
    } finally {
      setClearing(false);
    }
  };
  const save = async (jpeg: Blob) => {
    if (saving || !me.space_id) return;
    setSaving(true);
    try {
      await uploadAvatar(me.space_id, me.id, jpeg);
      await qc.invalidateQueries({ queryKey: qk.avatars });
      track('profile_photo_changed', { action: 'set' });
      carryToast(copy.photoSaved);
      back();
    } catch {
      toast(copy.saveFailed);
    } finally {
      setSaving(false);
    }
  };
  return (
    <QuestionLayout title={copy.photo} onBack={back}>
      <PhotoPick
        initial={dropped}
        labels={{
          drop: copy.photoDrop,
          pick: copy.photoPick,
          help: copy.photoHelp,
          tooBig: copy.photoTooBig,
          badType: copy.photoBadType,
          stage: copy.photoStage,
          zoom: copy.photoZoom,
          preview: copy.photoPreview,
          again: copy.photoAgain,
          save: copy.photoSave,
        }}
        onSave={(b) => void save(b)}
      />
      {photo && (
        <Button
          variant="link"
          loading={clearing}
          onClick={() => removeAsk.ask(copy.photoThing, () => void clear())}
        >
          {copy.photoRemove}
        </Button>
      )}
      {removeAsk.modal}
    </QuestionLayout>
  );
}
