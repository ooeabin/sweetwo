import { fetchAvatars, isAvatarPath, qk, removeAvatar, uploadAvatar, type Me } from '@sweetwo/api';
import { Avatar, BottomSheet, Icon, ListRow } from '@sweetwo/ui';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useCallback, useRef, useState } from 'react';
import { track } from '../../shared/analytics';
import { useRemoveConfirm } from '../../shared/confirm';
import { sharedCopy } from '../../shared/copy';
import { checkPhoto, PHOTO_ACCEPT, squarePhoto } from '../../shared/photo';
import { toast } from '../../shared/toast';
import { copy } from './copy';

export function ProfilePhoto({
  me,
  spaceId,
  name,
  starter,
}: {
  me: Pick<Me, 'id' | 'avatar_path'>;
  spaceId: string;
  name: string;
  starter: boolean;
}) {
  const qc = useQueryClient();
  const avatars = useQuery({ queryKey: qk.avatars, queryFn: fetchAvatars });
  const input = useRef<HTMLInputElement>(null);
  const [optionsOpen, setOptionsOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const closeOptions = useCallback(() => setOptionsOpen(false), []);
  const removeAsk = useRemoveConfirm({ body: sharedCopy.removeForeverBody });
  const hasPhoto = isAvatarPath(me.avatar_path);
  const photo = hasPhoto ? avatars.data?.photos[me.id] : undefined;

  const syncPhoto = async (path: string | null) => {
    await qc.cancelQueries({ queryKey: qk.me });
    qc.setQueryData<Me | null>(qk.me, (current) =>
      current?.id === me.id ? { ...current, avatar_path: path } : current,
    );
    await qc.invalidateQueries({ queryKey: qk.avatars });
  };

  const save = async (file: File) => {
    if (busy) return;
    const problem = checkPhoto(file);
    if (problem) {
      setError(problem === 'size' ? copy.photoTooBig : copy.photoBadType);
      return;
    }
    setError(null);
    setBusy(true);
    try {
      const jpeg = await squarePhoto(file).catch(() => null);
      if (!jpeg) {
        setError(copy.photoBadType);
        return;
      }
      const path = await uploadAvatar(spaceId, me.id, jpeg);
      track('profile_photo_changed', { action: 'set' });
      await syncPhoto(path);
    } catch {
      toast(copy.saveFailed);
    } finally {
      setBusy(false);
    }
  };

  const remove = async () => {
    if (busy) return;
    setBusy(true);
    setError(null);
    try {
      await removeAvatar(spaceId, me.id);
      track('profile_photo_changed', { action: 'remove' });
      await syncPhoto(null);
    } catch {
      toast(copy.failed);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div>
      <button
        type="button"
        className="hg-avatar-edit"
        aria-label={hasPhoto ? copy.photo : copy.photoPick}
        aria-haspopup={hasPhoto ? 'dialog' : undefined}
        aria-disabled={busy || undefined}
        aria-busy={busy || undefined}
        onClick={() => {
          if (busy) return;
          if (hasPhoto) setOptionsOpen(true);
          else input.current?.click();
        }}
        onDragOver={(event) => event.preventDefault()}
        onDrop={(event) => {
          event.preventDefault();
          const file = event.dataTransfer.files[0];
          if (file) void save(file);
        }}
      >
        <Avatar
          name={name}
          no={starter ? 1 : 2}
          size="xl"
          src={photo}
          alt={photo ? name : undefined}
        />
        <span className="hg-avatar-edit__btn" aria-hidden="true">
          <Icon name="camera" />
        </span>
      </button>
      <input
        ref={input}
        type="file"
        accept={PHOTO_ACCEPT}
        hidden
        onChange={(event) => {
          const file = event.currentTarget.files?.[0];
          event.currentTarget.value = '';
          if (file) void save(file);
        }}
      />
      {error && (
        <p className="hg-help" role="alert">
          {error}
        </p>
      )}
      {optionsOpen && (
        <BottomSheet title={copy.photo} onClose={closeOptions}>
          <div className="hg-list">
            <ListRow
              label={copy.photoChange}
              chevron={false}
              onClick={() => {
                input.current?.click();
                closeOptions();
              }}
            />
            <ListRow
              label={copy.photoRemove}
              chevron={false}
              onClick={() => {
                closeOptions();
                removeAsk.ask(copy.photoThing, () => void remove());
              }}
            />
          </div>
        </BottomSheet>
      )}
      {removeAsk.modal}
    </div>
  );
}
