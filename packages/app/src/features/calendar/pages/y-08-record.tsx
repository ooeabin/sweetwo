import {
  addCarePhoto,
  agreePhotoConsent,
  fetchPhotoConsent,
  qk,
  recordCare,
  updateCareRecord,
  uploadPhoto,
} from '@sweetwo/api';
import { amountBand, formatMonthDay, giftRepeated, quickChips, TERMS_VERSION } from '@sweetwo/core';
import {
  Chip,
  ConsentCard,
  FileAttach,
  FormAmount,
  FormHero,
  FormScreen,
  FormSection,
  ShortText,
  QuestionSkeleton,
} from '@sweetwo/ui';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useEffect, useState } from 'react';
import { Navigate, useParams, useSearchParams } from 'react-router-dom';
import { create } from 'zustand';
import { checkPhoto, shrinkPhoto } from '../../../shared/photo';
import { useLeaveConfirm } from '../../../shared/confirm';
import { carryToast, toast } from '../../../shared/toast';
import { useFlowExit } from '../../../shared/flow-exit';
import { useBackOr } from '../../../shared/back-or';
import { copy } from '../copy';
import { track } from '../../../shared/analytics';
import { careEventType, useCalendarData, vsBudget } from '../data';
import { onSessionReset } from '../../../shared/session-reset';

// Y-08 다녀온 뒤 기록(24 Y-08, 재기획). 2026-11-24 한 화면 입력(FormScreen): 아래 a·b·c는 한 화면 안 세 질문 섹션이 됨. a 쓴 돈(금액 메모 채움, 건너뛰기) (2026-11-08 ‘목표에서 꺼내 쓰기’ 없앰, ADR 0007)
// → b 무엇을 드렸어요(현금 / 선물 / 식사, 같은 경조사에 2년 안 같은 선물이면 “작년에도 드렸어요”) → c 기억(메모) → 저장.
// → c 기억(메모 + 사진, JPG·PNG·HEIC·WebP, 장당 10MB 이하, 10장까지, 긴 변 1600px로 줄여 저장. 처음 사진을 넣을 때 사진 동의) → 저장.
// 기록만, 저금 항목·월급 계획·자산 변화 없음. 낸 곳은 묻지 않음.
// 저장 = 기록 → 사진 하나씩 올려 붙임. 사진이 실패하면 기록은 그대로 두고 그 사진만 ‘다시 시도’.

type Gift = 'cash' | 'gift' | 'meal';
interface Photo {
  key: string;
  file: File;
  url: string;
  state: 'wait' | 'up' | 'done' | 'error';
}
interface Draft {
  key: string; // 경조사 + 회차
  amount: number | null;
  gifts: Gift[];
  giftName: string;
  memo: string;
  photos: Photo[];
  /** 저장한 기록(사진만 남았을 때 다시 저장하지 않게) */
  recordId: string | null;
  /** 고치는 기록 id(Y-05 ‘기록 고치기’, 2026-11-24 구역 4). 첫 저장은 새 기록이 아니라 고치기 */
  editOf: string | null;
}
const MAX_PHOTOS = 10;
const blank = (key: string, amount: number | null): Draft => ({
  key,
  amount,
  gifts: [],
  giftName: '',
  memo: '',
  photos: [],
  recordId: null,
  editOf: null,
});
const useDraft = create<{ d: Draft; set: (p: Partial<Draft>) => void }>((set, get) => ({
  d: blank('', null),
  set: (p) => set({ d: { ...get().d, ...p } }),
}));
// 로그아웃하면 입력 중이던 기록(금액·선물·메모·사진)을 비움(2026-11-12 QA 11구간 S11-08)
onSessionReset(() => useDraft.setState({ d: blank('', null) }));

export function Y08Record() {
  const qc = useQueryClient();
  const { id = '' } = useParams();
  // ‹는 온 곳으로. 바로 열렸으면(알림·딥링크) 아래 자리로(shared/back-or.ts)
  const goBack = useBackOr(`/calendar/day/${id}`);
  // 그 날 상세(Y-05)에서 들어왔으면 저장하고 되돌아간다(흐름을 기록에 남기지 않음).
  // 홈 띠·달력에서 바로 열면 전처럼 그 날 상세로 바꿔치기(shared/flow-exit.ts `marked`)
  const exit = useFlowExit(`/calendar/day/${id}`, { marked: true });
  const [params] = useSearchParams();
  const c = useCalendarData();
  const { d, set } = useDraft();
  const [saving, setSaving] = useState(false);
  const [photoError, setPhotoError] = useState<string | null>(null);
  const [pending, setPending] = useState<File[] | null>(null);
  const [agreeing, setAgreeing] = useState(false);
  // 2026-12-04 사용자 결정 ‘확인창 기준’: 입력하다 ‹로 나가면 확인
  const leaveAsk = useLeaveConfirm();
  const consent = useQuery({ queryKey: qk.photoConsent, queryFn: fetchPhotoConsent });
  const care = c.cares.find((x) => x.id === id);
  const on = params.get('on') ?? (care ? c.recordOn(care) : null);
  const existing =
    params.get('edit') === '1' && on
      ? c.records.find((r) => r.care_day_id === id && r.occurs_on === on)
      : undefined;
  const key = `${id}:${on ?? ''}${existing ? ':edit' : ''}`;
  // 다른 날을 열면 새로(금액 메모 채움). 고치는 중이면 쓴 기록을 채움
  useEffect(() => {
    if (!care || d.key === key) return;
    if (existing)
      set({
        ...blank(key, existing.amount),
        gifts: existing.gifts.filter(
          (g): g is Gift => g === 'cash' || g === 'gift' || g === 'meal',
        ),
        giftName: existing.gift_name ?? '',
        memo: existing.memo ?? '',
        editOf: existing.id,
      });
    else set(blank(key, care.budget || null));
  }, [care, d.key, key, existing, set]);

  if (c.loading) return <QuestionSkeleton />;
  if (!care || !on) return <Navigate to="/calendar" replace />;
  if (d.key !== key) return null;

  const help = `${care.name}, ${formatMonthDay(on)}`;
  // 입력한 게 있는지(‹로 나갈 때 묻는 기준): 처음 채운 값(금액 메모·고치는 기록)과 달라졌는지
  const base = existing
    ? {
        amount: existing.amount,
        gifts: existing.gifts.join(),
        giftName: existing.gift_name ?? '',
        memo: existing.memo ?? '',
      }
    : { amount: care.budget || null, gifts: '', giftName: '', memo: '' };
  const dirty =
    d.amount !== base.amount ||
    d.gifts.join() !== base.gifts ||
    d.giftName !== base.giftName ||
    d.memo !== base.memo ||
    d.photos.length > 0;

  const setPhoto = (k: string, state: Photo['state']) =>
    set({ photos: useDraft.getState().d.photos.map((p) => (p.key === k ? { ...p, state } : p)) });
  const save = async (o: Partial<Draft> = {}) => {
    if (o.photos) set({ photos: o.photos });
    const x = { ...useDraft.getState().d, ...o };
    if (saving) return;
    setSaving(true);
    try {
      let recordId = x.recordId;
      if (!recordId && x.editOf) {
        // 고치기(Y-05 ‘기록 고치기’): 쓴 돈·드린 것·메모만 바꿈
        recordId = (
          await updateCareRecord({
            recordId: x.editOf,
            amount: x.amount ?? 0,
            gifts: x.gifts,
            giftName: x.gifts.includes('gift') ? x.giftName.trim() || null : null,
            memo: x.memo.trim() || null,
          })
        ).record;
        set({ recordId });
        await qc.invalidateQueries({ queryKey: qk.careRecords });
      } else if (!recordId) {
        recordId = (
          await recordCare({
            careId: care.id,
            on,
            amount: x.amount ?? 0,
            gifts: x.gifts,
            giftName: x.gifts.includes('gift') ? x.giftName.trim() || null : null,
            memo: x.memo.trim() || null,
          })
        ).record;
        set({ recordId });
        // 32 4-5 event_recorded(2026-11-12 S9-05). 서프라이즈(옛 행)는 종류를 보내지 않음
        const spent = x.amount ?? 0;
        track('event_recorded', {
          ...(care.secret ? {} : { event_type: careEventType(care.kind) }),
          amount_band: amountBand(spent),
          vs_budget: vsBudget(spent, care.budget),
          is_secret: care.secret,
        });
        await Promise.all(
          [qk.careDays, qk.careRecords].map((k) => qc.invalidateQueries({ queryKey: k })),
        );
      }
      // 사진: 하나씩 줄여 올리고 붙임. 실패한 것만 남김
      let failed = false;
      for (const p of x.photos.filter((y) => y.state !== 'done')) {
        setPhoto(p.key, 'up');
        try {
          await addCarePhoto(recordId, await uploadPhoto('r', await shrinkPhoto(p.file, 1600)));
          setPhoto(p.key, 'done');
        } catch {
          setPhoto(p.key, 'error');
          failed = true;
        }
      }
      if (x.photos.length) await qc.invalidateQueries({ queryKey: qk.carePhotos });
      if (failed) return;
      x.photos.forEach((p) => URL.revokeObjectURL(p.url));
      set(blank('', null));
      carryToast(x.editOf ? copy.edited : copy.recorded);
      exit();
    } catch {
      toast(copy.loadFailed);
    } finally {
      setSaving(false);
    }
  };

  /** 고른 사진 넣기: 형식·크기·10장 검사 */
  const addFiles = (files: File[]) => {
    const cur = useDraft.getState().d.photos;
    const bad = files.map(checkPhoto).find(Boolean);
    const ok = files.filter((f) => !checkPhoto(f));
    const room = MAX_PHOTOS - cur.length;
    setPhotoError(
      bad === 'type'
        ? copy.photoBadType
        : bad === 'size'
          ? copy.photoTooBig
          : ok.length > room
            ? copy.photoTooMany
            : null,
    );
    const take = ok.slice(0, Math.max(room, 0));
    if (!take.length) return;
    set({
      photos: [
        ...cur,
        ...take.map((file) => ({
          key: `${file.name}-${file.size}-${Math.random().toString(36).slice(2, 8)}`,
          file,
          url: URL.createObjectURL(file),
          state: 'wait' as const,
        })),
      ],
    });
  };
  const pickFiles = (files: File[]) => {
    // 처음 사진을 넣을 때 사진(경조사) 동의
    if (!consent.data) setPending(files);
    else addFiles(files);
  };
  const agree = async () => {
    if (!c.me || !pending) return;
    setAgreeing(true);
    try {
      await agreePhotoConsent(c.me.id, TERMS_VERSION);
      qc.setQueryData(qk.photoConsent, true);
      addFiles(pending);
      setPending(null);
    } catch {
      toast(copy.loadFailed);
    } finally {
      setAgreeing(false);
    }
  };
  const removePhoto = (k: string) => {
    const p = d.photos.find((y) => y.key === k);
    if (p) URL.revokeObjectURL(p.url);
    setPhotoError(null);
    set({ photos: d.photos.filter((y) => y.key !== k) });
  };

  const name = d.giftName.trim();
  // 같은 경조사에 2년 안 같은 선물
  const again = giftRepeated(c.records, {
    care_day_id: care.id,
    gift_name: name,
    occurs_on: on,
  });
  const toggle = (g: Gift) =>
    set({ gifts: d.gifts.includes(g) ? d.gifts.filter((x) => x !== g) : [...d.gifts, g] });
  const partner = c.couple?.joined || c.space?.couple_state === 'not_joined';
  const notice = partner ? copy.photoNotice(c.couple?.partnerName ?? '') : copy.photoNoticeSolo;
  return (
    <FormScreen
      title={d.editOf ? copy.formTitleRecordEdit : copy.formTitleRecord}
      onBack={() => leaveAsk.tryLeave(dirty, goBack)}
      hero={<FormHero lines={[[{ text: help }]]} />}
      primary={{ label: copy.save, loading: saving }}
      onSubmit={() => void save()}
    >
      <FormSection title={copy.spentQ}>
        <FormAmount
          label={copy.spentQ}
          sheetTitle={copy.spentQ}
          value={d.amount}
          onChange={(amount) => set({ amount })}
          quick={quickChips.small}
        />
      </FormSection>
      <FormSection title={copy.giftQ}>
        <div className="hg-form__chips" role="group" aria-label={copy.giftQ}>
          {(['cash', 'gift', 'meal'] as const).map((g) => (
            <Chip key={g} small selected={d.gifts.includes(g)} onClick={() => toggle(g)}>
              {copy.gifts[g]}
            </Chip>
          ))}
        </div>
        {d.gifts.includes('gift') && (
          <ShortText
            label={copy.giftName}
            value={d.giftName}
            onChange={(giftName) => set({ giftName })}
            max={30}
            placeholder={copy.giftNamePlaceholder}
            autoFocus={false}
          />
        )}
        {again && (
          <p className="hg-help" role="status">
            {copy.giftAgain}
          </p>
        )}
      </FormSection>
      <FormSection title={copy.rememberQ}>
        <ShortText
          label={copy.memo}
          value={d.memo}
          onChange={(memo) => set({ memo })}
          max={200}
          placeholder={copy.memoPlaceholder}
          autoFocus={false}
        />
        {pending ? (
          <ConsentCard
            icon="image"
            title={copy.photoConsentTitle}
            body={copy.photoConsentBody}
            items={[notice, copy.photoGoesWith]}
            laterLabel={copy.photoConsentLater}
            okLabel={copy.photoConsentOk}
            busy={agreeing}
            onLater={() => setPending(null)}
            onOk={() => void agree()}
          />
        ) : (
          <FileAttach
            label={copy.photos}
            drop={copy.photoDrop}
            pick={copy.photoPick}
            help={copy.photoHelp}
            accept=".jpg,.jpeg,.png,.heic,.heif,.webp,image/jpeg,image/png,image/heic,image/heif,image/webp"
            multiple
            full={d.photos.length >= MAX_PHOTOS}
            fullText={copy.photoTooMany}
            error={photoError}
            files={d.photos.map((p, n) => ({
              key: p.key,
              name: p.file.name || copy.photoAlt(n + 1),
              sub: `${(Math.max(p.file.size, 1) / 1048576).toFixed(1)}MB`,
              thumb: p.url,
              ...(p.state === 'up' ? { progress: 0.5 } : {}),
              ...(p.state === 'error'
                ? { error: copy.photoFailed, onRetry: () => void save() }
                : {}),
            }))}
            onFiles={pickFiles}
            onRemove={removePhoto}
            removeLabel={copy.photoRemove}
            retryLabel={copy.photoRetry}
            uploadingLabel={copy.photoUploading}
            grid
            addLabel={copy.photoAdd}
            count={`${d.photos.length}/${MAX_PHOTOS}`}
          />
        )}
      </FormSection>
      {leaveAsk.modal}
    </FormScreen>
  );
}
