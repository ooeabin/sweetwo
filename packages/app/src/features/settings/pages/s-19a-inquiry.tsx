import { createInquiry, qk, type InquiryCategory } from '@sweetwo/api';
import { isOnline } from '@sweetwo/api';
import { FormScreen, FormSection, Textarea, Toggle } from '@sweetwo/ui';
import { useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useBackOr } from '../../../shared/back-or';
import { useLeaveConfirm } from '../../../shared/confirm';
import { detectPlatform } from '../../../platform';
import { SheetSelect } from '../../../shared/sheet-select';
import { toast } from '../../../shared/toast';
import { copy } from '../copy';
import { useSettingsData } from '../data';

const CATS: InquiryCategory[] = ['account', 'couple', 'calc', 'sync', 'billing', 'privacy', 'etc'];

// S-19a 문의하기: 분류 + 내용 + “앱 정보 함께 보내기”(기본 켜짐). 자동 첨부는 앱 버전·OS·우리 둘 상태·동기화 상태만
// (금액·메모 없음, 서버도 키를 거름). 번호는 서버가 발급 → “문의 #A-10234를 받았어요” → 내 문의.
// help@ 사본 메일은 메일 발송과 함께.
// 2026-12-30 승인 시안: 질문 화면 대신 설정의 다른 입력과 같은 한 화면 입력(FormScreen) — 묶음 ‘분류’(한 줄 + 시트) ‘내용’,
// 아래 스위치 ‘앱 정보 함께 보내기’, 고정 ‘보내기’. 내용 칸 아래 “금액이나 계좌번호는 입력하지 않아도 돼요”는 없앰
export function S19aInquiry() {
  const nav = useNavigate();
  const goBack = useBackOr('/settings/help');
  const qc = useQueryClient();
  const d = useSettingsData();
  const [cat, setCat] = useState<InquiryCategory>('etc');
  const [text, setText] = useState('');
  const [attach, setAttach] = useState(true);
  const [busy, setBusy] = useState(false);
  // 2026-12-04 사용자 결정 ‘확인창 기준’: 입력하다 ‹로 나가면 확인
  const leaveAsk = useLeaveConfirm();
  const ok = text.trim().length > 0 && text.length <= 2000;
  const send = async () => {
    if (!ok || busy) return;
    setBusy(true);
    try {
      const platform = detectPlatform();
      const info = attach
        ? {
            app_version: platform !== 'web' ? (window.sweetwo?.appVersion ?? '') : 'web',
            platform,
            os: /iPhone|iPad/.test(navigator.userAgent)
              ? 'ios'
              : navigator.userAgent.includes('Android')
                ? 'android'
                : navigator.userAgent.includes('Mac')
                  ? 'mac'
                  : navigator.userAgent.includes('Win')
                    ? 'windows'
                    : 'other',
            couple_state: d.space?.couple_state ?? '',
            sync: isOnline() ? 'online' : 'offline',
          }
        : null;
      const no = await createInquiry(cat, text.trim(), info);
      await qc.invalidateQueries({ queryKey: qk.inquiries });
      toast(copy.inquirySent(no));
      nav('/settings/help/inquiries', { replace: true });
    } catch {
      toast(copy.failed);
      setBusy(false);
    }
  };
  return (
    <>
      <FormScreen
        title={copy.contact}
        onBack={() => leaveAsk.tryLeave(text.trim() !== '', goBack)}
        primary={{ label: copy.sendInquiry, disabled: !ok, loading: busy }}
        onSubmit={() => void send()}
      >
        <FormSection title={copy.categoryLabel}>
          <SheetSelect<InquiryCategory>
            line
            label={copy.categoryLabel}
            value={cat}
            options={CATS}
            nameOf={(c) => copy.categories[c] ?? c}
            onChange={setCat}
          />
        </FormSection>
        <FormSection title={copy.bodyLabel}>
          <InquiryText value={text} onChange={setText} labelHidden />
        </FormSection>
        <FormSection title={null}>
          <Toggle
            label={copy.attachApp}
            help={copy.attachAppSub}
            checked={attach}
            onChange={setAttach}
          />
        </FormSection>
      </FormScreen>
      {leaveAsk.modal}
    </>
  );
}

/** 여러 줄 내용 칸(디자인 시스템 Textarea: 손잡이 없이 글에 따라 높이가 늘어남) */
export function InquiryText({
  value,
  onChange,
  label = copy.bodyLabel,
  labelHidden,
}: {
  value: string;
  onChange: (v: string) => void;
  label?: string;
  labelHidden?: boolean;
}) {
  return (
    <Textarea
      label={label}
      labelHidden={labelHidden}
      placeholder={copy.bodyPlaceholder}
      maxLength={2000}
      value={value}
      onChange={(e) => onChange(e.target.value)}
    />
  );
}
