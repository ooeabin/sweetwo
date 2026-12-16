// 월급 탭 문구(docs/spec/20-salary-plan.md 체크리스트·저금 항목 W-10~W-12, 홈 19-this-month.md H-03). 기획서 “ ” 안 문장 그대로.
// [확인 필요] 표시는 기획서에 문구가 없어 임시로 둔 것.
import { formatMonthDay, object, spendArtKey, toward, type SpendCategory } from '@sweetwo/core';
import type { MoneyInKind } from '@sweetwo/api';

export const copy = {
  // W-01 월급 계획
  splitTitle: '월 수입 계획',
  save: '저장하기', // 2026-11-29 맨 아래 저장 주 버튼은 ‘저장하기’ 하나
  saved: '월 수입 계획을 바꿨어요',
  splitPending: '연결 해제를 기다리는 동안에는 월 수입 계획을 고칠 수 없어요',
  // ‘추천값으로 다시 채우기’ 문구는 2026-12-14 사용자 결정 ‘추천 템플릿 개념 없앰’으로 지웠다
  // (⋯ 메뉴에서는 2026-12-03에 이미 뺐다)
  cancel: '취소',
  // W-01 영수증(2026-11-09) [확인 필요]
  // 2026-11-18 화면 이름 = 서랍 줄 이름(구간 탭 ‘이번 달 / 계획’ 없앰) [확인 필요]
  monthTitle: '이번 달 수입 체크',
  planTitle: '월 수입 계획 템플릿', // 2026-12-03 ADR 0012: 뼈대·오류 화면 머리(영수증 제목은 그 템플릿 이름, 목록은 아래 templatesTitle과 같은 말)
  /**
   * 월급 템플릿(W-01t, 2026-12-03 ADR 0012 + 같은 날 사용자 결정 “템플릿 목록 화면은 템플릿 보관함으로 이름 짓자” → 같은 날 “월급 템플릿”으로 늘림).
   * 화면 이름 = 서랍 줄 이름이라 서랍 월급 층·홈 월급 상자 줄도 이 이름
   */
  templatesTitle: '월 수입 계획 템플릿',
  // 2026-12-03 사용자 결정: 이름 옆 ‘이번 달’ 글자 꼬리표는 없앰(맨 앞 체크 원 + 카드 테두리로 보임).
  // 화면 읽기만 어느 것이 이번 달인지 알 수 있게 여는 버튼 이름으로 전함
  templateOpen: (name: string) => `${name} 열기`,
  templateOpenCurrent: (name: string) => `이번 달 ${name} 열기`,
  // 보조 줄(2026-12-03 사용자 결정 “계획을 몇 퍼 세웠는지 보여주자”): 월급의 몇 %를 이 템플릿에 담았는지.
  // 처음에는 ‘줄 5개’였고(“뭘 의미하는지 모르겠음”) 그다음 저축·투자 비율이었음
  templatePlanned: (n: number) => `계획 ${n}%`,
  templateMore: (name: string) => `${name} 더 보기`,
  templateUse: '이번 달 이 템플릿 쓰기',
  templatePickLabel: (name: string) => `이번 달은 ${name} 쓰기`, // 줄 맨 앞 고르기 원 화면 읽기 이름
  templateRename: '이름 바꾸기',
  templateCopy: '복사해서 새 템플릿',
  templateDelete: '템플릿 지우기',
  templateAdd: '+ 템플릿 추가',
  templateAddTitle: '새 템플릿',
  templateNamePlaceholder: '예: 보너스 달',
  templateNewName: '새 템플릿', // 새 템플릿 이름 칸 기본값(2026-12-03 사용자 결정 “기본 이름은 들어가 있게”)
  templateNameLabel: '템플릿 이름',
  templateAddOk: '만들기',
  // 2026-12-15 사용자 결정 “새로 시작하기·복사하기 없애도 될 듯, 어차피 복사는 ⋯ 눌러서 할 수 있으니까”:
  // ‘+ 템플릿 추가’ 시트는 이름만 받고 빈 템플릿을 만든다. 복사는 줄 ⋯ ‘복사해서 새 템플릿’ 한 길뿐
  // (없앤 문구: templateStartEmpty ‘새로 시작하기’, templateStartCopy ‘{이름} 복사하기’, templateCopySource)
  // 새 템플릿을 만든 직후 묻는다(2026-12-15 사용자 결정 “저장하는 시점에 이번 달 템플릿으로 지정할지
  // 물어봐야 할 듯” + “‘쓸까요?’는 너무 격의없음, ‘지정할까요?’”). 첫 한 벌은 서버가 이미 지정해 묻지 않는다
  templateUseQ: '이번 달 템플릿으로 지정할까요?',
  templateUseBody: '이번 달 체크 목록이 이 템플릿으로 바뀌어요.',
  templateUseOk: '지정할게요',
  templateUseNo: '나중에 할게요',
  templateUsed: (name: string) => `이번 달은 ${toward(name)} 해요`,
  templateAdded: (name: string) => `${object(name)} 만들었어요`,
  templateDeleted: '템플릿을 지웠어요',
  templateFull: '템플릿은 5개까지 만들 수 있어요',
  templateDeleteQ: (name: string) => `${object(name)} 지울까요?`,
  // 2026-12-14 사용자 결정 “지우는 게 이번 달 쓰는 템플릿이면 컨펌창에서 좀 더 경고를 해 줘”:
  // 제목이 **이번 달 쓰는 것**임을 먼저 못 박는다(본문은 무엇이 달라지는지)
  templateDeleteActiveQ: (name: string) => `이번 달 쓰는 ${object(name)} 지울까요?`,
  templateDeleteBody: '이 템플릿의 줄만 지워요. 모은 금액과 확인한 기록은 그대로예요',
  // 2026-12-14 사용자 결정 ‘다 지울 수 있게’: 이번 달 쓰는 템플릿을 지우면 무엇이 달라지는지 본문에 적는다
  templateDeleteActiveBody:
    '이번 달 쓰는 템플릿이라 다른 템플릿으로 바뀌어요. 이미 확인한 줄과 모은 금액은 그대로예요',
  // 2026-12-14 사용자 결정 “템플릿 자체가 없어지는 건데 이번 달 수입 체크 자체가 초기화되는 거지”
  templateDeleteLastBody: '이번 달 수입 체크가 처음으로 돌아가요',
  templateDeleteOk: '지우기',
  templateUseNote: '이미 확인한 줄은 그대로 두고, 아직 확인 안 한 줄만 바뀌어요',
  everyMonth: (day: string) => `매달 ${day}`,
  jointPaydays: (parts: string[]) => parts.join(', '),
  personPayday: (name: string, day: string) => `${name} ${day}`,
  incomeLabel: (amount: string) => `월 수입 ${amount}, 내 월 수입 고치기`,
  ratioLabel: (saving: number, spend: number, free: string) =>
    `저축·투자 ${saving}%, 지출 ${spend}%, ${free}`,
  legendSaving: (n: number) => `저축·투자 ${n}%`,
  legendSpend: (n: number) => `지출 ${n}%`,
  legendFree: (n: number) => `미계획 ${n}%`,
  legendShort: (amount: string) => `미계획 ${amount}`,
  legendFreeName: '미계획', // 2026-11-19 요약 카드 ● 범례 셋째 줄 이름(범례 줄 이름은 짧게, 금액은 오른쪽). 2026-11-26 도넛 오른쪽 범례, 이름 뒤 회색 퍼센트
  /** W-01 요약 카드(2026-11-19 사용자 결정) [모두 확인 필요]: 굵은 한 문장 “월급의 40%를 모으고 있어요”(숫자만 accent-app-text) */
  summarySaving: ['월 수입의 ', '를 모으고 있어요'] as const,
  summaryPct: (n: number) => `${n}%`,
  // 2026-11-27 사용자 결정 ‘저축·투자 0원 요약 ①’: 저축·투자 합이 0원이면 도넛·범례 대신 행동 줄(두 줄, 줄 전체 버튼 → W-11) + 지출 / 미계획 표.
  // 예전 공유 이미지 문장 “월급을 어떻게 나눌지 정해 보세요”(summaryNoSaving)는 없앰(이미지도 문장 없이 표만)
  // 계획이 월급보다 큼(미계획 < 0)이면 굵은 문장은 overPlan “계획이 월급보다 250,000원 많아요”(2026-11-26 금액만 빨강) [확인 필요]
  summaryEmpty: ['월 수입을 입력하면', '나눌 수 있어요'] as const, // 월급 0원 상태 굵은 문장(두 줄)
  summaryEmptyAction: '월 수입 입력하기',
  /**
   * 미리보기(2026-12-03 사용자 결정 “계획이 하나도 없을 때도 있을 때와 같은 모습으로, 그래프와 비어 있는 값은 임의 값으로 블러”):
   * 요약 도넛·범례에 깔 임의 비율. 흐려서 읽을 수 없고 화면 읽기에서도 숨기지만(aria-hidden)
   * ‘여기에 무엇이 보일지’를 알린다. 월급 금액과 ‘월급 입력하기’ 버튼은 그대로 선명하다.
   * 빈 묶음(저축·투자·지출)은 2026-12-03 사용자 결정으로 임의 값 대신 `groupEmpty` 한 줄
   */
  // 2026-12-03 사용자 결정 “저축·투자, 지출 영역은 비어 있으면 블러 말고 비어 있다고 표시해 주자”:
  // 빈 묶음은 임의 값 대신 한 줄(13/20 stone) + ‘+ … 추가’ 줄
  groupEmpty: '아직 없어요',
  allocated: '계획 금액',
  leftoverLabel: '미계획 금액',
  addSpend: '+ 지출 추가',
  /**
   * W-01e 지출 이름 칩(2026-11-27 사용자 결정 “이 정도로 상세하게”, 통장 쪼개기·고정지출 안내 글 조사): 한 벌로 합침(예전 spendChips·spendEmpty.chips 둘).
   * 맨 위 ‘자주 쓰는 것’ 6개, 나머지는 ‘더 보기’로 펼치는 주제 묶음(묶음 제목 13/400 slate). 용돈은 기본 줄이라 칩 없음. ‘생활비’는 묶음(식비, 외식 …, 2026-11-27)이고 칩마다 일반 지출 줄.
   * 칩 이름은 한 가지만(‘A·B’ 묶음 이름 금지, 2026-11-27). code: 예전 것은 그대로(rent, maintenance, phone, insurance, transport, parents, subscription, loan), 새 칩은 새 code
   */
  spendChipTop: ['food', 'rent', 'maintenance', 'utility', 'phone', 'insurance'] as const,
  spendChipTopTitle: '자주 쓰는 것', // [확인 필요]
  /**
   * 2026-12-02 사용자 결정 ‘주제 먼저’(W-11·W-01e 스테퍼 1단계): 항목을 한 번에 다 펼치면 스크롤이 너무 길어
   * 주제 타일을 먼저 보여 주고 고른 주제 안 항목만 격자로 보여 준다. 머리 = 주제 타일 묶음, 라벨 = 주제 안에서 쌓이는 줄
   */
  chipTopicTitle: '주제별로 고르기', // [확인 필요]
  chipTopicLabel: '주제', // [확인 필요]
  /** W-01 지출 카드 묶음 소제목(spendChipGroups 제목과 같음, core SPEND_CATEGORIES 순서) */
  spendCategoryNames: {
    living: '생활비',
    housing: '주거',
    transport: '교통',
    family: '가족',
    finance: '금융',
    // 2026-12-02 ‘대분류 한 줄’로 합치기 전 묶음(새 줄은 안 쓰지만 이미 만든 줄이 그대로 보여야 함)
    telecom: '통신',
    subscription: '구독',
    car: '차',
    insurance: '보험',
    loan: '대출',
    relation: '관계',
  } satisfies Record<SpendCategory, string>,
  /** 예전 지출 칩 이름 → 칩 code(2026-11-29 이름 바꿈: 이미 그 이름으로 만든 줄이 있으면 새 이름 칩도 뺌) */
  spendChipAliases: { '차량 할부': 'car_loan', '전세대출 이자': 'jeonse_interest' } as Readonly<
    Record<string, string>
  >,
  // 2026-12-02 사용자 결정 ‘대분류 한 줄’: 주제 탭이 한 줄에 들어가게 비슷한 개념을 합쳐 다섯으로 줄임
  // (통신·구독 → 생활비, 차 → 교통, 보험·대출 → 금융, 경조사비 → 가족, 데이트 비용 → 생활비).
  // 저장하는 묶음(split_line.category)도 같이 합쳐 W-01 묶음 소제목과 고른 자리가 어긋나지 않게 함.
  // 옛 묶음 값(telecom·subscription·car·insurance·loan·relation)은 이미 만든 줄이 쓰니 code·이름을 지우지 않음
  spendChipGroups: [
    {
      title: '생활비',
      category: 'living',
      chips: [
        { name: '식비', code: 'food' },
        { name: '외식', code: 'eat_out' },
        { name: '카페', code: 'cafe' },
        { name: '생활용품', code: 'household' },
        { name: '의류', code: 'clothes' },
        { name: '화장품', code: 'cosmetics' },
        { name: '미용', code: 'beauty' },
        { name: '병원비', code: 'hospital' },
        { name: '자기계발', code: 'self_dev' },
        { name: '운동', code: 'exercise' },
        { name: '데이트 비용', code: 'date' },
        // 2026-12-02 사용자 결정 ‘구체적인 항목’
        { name: '배달', code: 'delivery' },
        { name: '간식', code: 'snack' },
        { name: '술', code: 'drink' },
        { name: '약국', code: 'pharmacy' },
        { name: '세탁', code: 'laundry' },
        { name: '휴대폰 요금', code: 'phone' },
        { name: '인터넷', code: 'internet' },
        { name: 'TV', code: 'tv' },
        { name: 'OTT 구독', code: 'subscription' },
        { name: '앱 구독', code: 'app_sub' },
        { name: '렌탈', code: 'rental' },
      ],
    },
    {
      title: '주거',
      category: 'housing',
      chips: [
        { name: '월세', code: 'rent' },
        { name: '관리비', code: 'maintenance' },
        { name: '공과금', code: 'utility' },
        { name: '전세 대출 이자', code: 'jeonse_interest' }, // 2026-11-29 띄어 씀(부채 칩 ‘전세 대출’과 같게)
        { name: '주택담보대출 상환', code: 'loan' },
        // 2026-12-02: 뭉쳐 내는 사람은 ‘공과금’, 따로 챙기는 사람은 아래 셋
        { name: '전기요금', code: 'electric' },
        { name: '가스비', code: 'gas' },
        { name: '수도요금', code: 'water' },
      ],
    },
    {
      title: '교통',
      category: 'transport',
      chips: [
        { name: '대중교통비', code: 'transport' },
        { name: '주유비', code: 'fuel' },
        { name: '주차비', code: 'parking' },
        { name: '자동차 보험', code: 'car_insurance' },
        { name: '자동차 할부', code: 'car_loan' }, // 2026-11-29 ‘차량 할부’에서(부채 칩·종류 ‘자동차 할부’와 같게)
        // 2026-12-02 사용자 결정 ‘구체적인 항목’
        { name: '택시', code: 'taxi' },
        { name: '통행료', code: 'toll' },
        { name: '자동차세', code: 'car_tax' },
        { name: '정비', code: 'car_fix' },
      ],
    },
    {
      title: '가족',
      category: 'family',
      chips: [
        { name: '부모님 용돈', code: 'parents' },
        { name: '자녀 교육비', code: 'child_edu' },
        { name: '육아용품', code: 'baby_goods' },
        { name: '반려동물', code: 'pet' },
        { name: '경조사비', code: 'family_event' },
        // 2026-12-02 사용자 결정 ‘구체적인 항목’
        { name: '학원비', code: 'academy' },
        { name: '돌봄', code: 'care' },
        { name: '산후조리', code: 'postpartum' },
      ],
    },
    {
      title: '금융',
      category: 'finance',
      chips: [
        { name: '보험료', code: 'insurance' },
        { name: '신용대출 상환', code: 'credit_loan' },
        { name: '학자금 상환', code: 'student_loan' },
        // 2026-12-02 사용자 결정 ‘구체적인 항목’
        { name: '세금', code: 'tax' },
        { name: '카드 할부', code: 'card_installment' },
        { name: '이자', code: 'interest' },
      ],
    },
  ] as const,
  spendChipsLabel: '지출 이름',
  /** W-01e 칩 끝 ‘직접 정하기’(이름 칸). 2026-11-27 칩 한 벌로 합치며 예전 첫 달 칩 목록(chips)은 없앰 */
  spendEmpty: {
    other: '직접 정하기',
  },
  // 2026-12-02 사용자 결정: 이름 시트 자리표시를 보기로(예전 ‘직접 입력’) — 화면마다 다른 보기
  nameExampleSaving: '예: 여행 자금', // [확인 필요]
  nameExampleSpend: '예: 헬스장', // [확인 필요]
  /** W-11 이름 시트: 종류 칩 이름과 완전히 같은 이름(2026-12-09 사용자 결정) */
  nameIsKindChip: '이미 있는 항목이에요',
  reorder: '순서 바꾸기', // [확인 필요] 2026-11-26 사용자 결정: W-01 머리 ⋯ 메뉴 항목(예전 ‘편집’ 모드를 없애고 순서만 바꿈, 지우기는 줄 금액 시트에서만)
  share: '공유하기',
  headMore: '더 보기', // 2026-11-26 ‘W-01 정리 A안’: W-01 머리 오른쪽 ⋯ 화면 읽기 이름(편집, 통장 잔액과 맞추기, 수입 기록, 공유하기, 추천값으로 다시 채우기)
  editDone: '완료',
  // 2026-12-16 사용자 결정 “주거 생활비 등 대분류끼리도 순서 바꿀 수 있으면 좋을 듯”: 묶음 위아래 버튼 화면 읽기 이름
  groupMoveUp: (name: string) => `${name} 묶음 위로`,
  groupMoveDown: (name: string) => `${name} 묶음 아래로`,
  // 2026-12-16 사용자 결정 ‘템플릿 저장 로직’: W-01 영수증은 줄을 고쳐도 바로 저장하지 않고 머리 ‘저장하기’ 한 번에 저장한다
  // (버튼 말투 11 공통: 저장 주 버튼은 ‘저장하기’ 하나). 변경사항이 없으면 비활성
  templateSave: '저장하기',
  templateSaved: '저장했어요',
  // ⋯ 메뉴에 있던 기능들은 화면 맨 아래 작은 글자 버튼으로 내렸다(같은 사용자 결정)
  // 상대가 먼저 바꿨을 때(서버 stale_template, 2026-12-16 사용자 결정 ‘저장할 때 알려주고 덮어쓸지 물어보기’)
  staleTitle: (name: string) => `${name}님이 먼저 바꿨어요`,
  staleBody: '지금 화면을 새로 받아올까요? 고치던 내용은 사라져요.',
  staleOk: '새로 받아올게요',
  staleNo: '그대로 둘게요',
  rowLabel: (name: string, amount: string) => `${name} ${amount}`,
  handle: (name: string) => `${name} 끌어서 순서 바꾸기`,
  moveUp: (name: string) => `${name} 위로`,
  moveDown: (name: string) => `${name} 아래로`,
  moved: (name: string, pos: number) => `${name}, ${pos}번째`,
  removeLabel: (name: string) => `${name} 지우기`,
  /** 금액 시트의 줄 지우기 화면 읽기 이름(키패드 ‘한 글자 지우기’와 구분, 2026-11-13 UX B M8) */
  removeLineLabel: (name: string) => `${name} 항목 지우기`,
  locked: '보기만 할 수 있어요',
  // 줄 주인 ‘누구 몫’(2026-11-30 ADR 0011, 20 ‘월급 탭 v3’ 줄 주인 1~7번) [확인 필요]
  // 2026-12-01 사용자 결정: 고르기·꼬리표 ‘같이’ → ‘반반’, ‘나’ → 내 닉네임(상대는 상대 닉네임, 없으면 ‘파트너’)
  // 2026-12-07 ADR 0013: ‘반반’을 ‘같이’로 되돌림 — ‘같이’ 줄이 사람별 금액을 갖게 되어
  // 금액이 반반이 아닐 수 있다(3 : 2도 ‘같이 내는 줄’이라는 뜻은 그대로 맞다)
  /** 2026-12-07 사용자 결정: 월급 계획 줄 금액 0원 불가. 터치 화면은 칸이 시트 버튼이라 칸 아래로 같은 말을 보임 */
  zeroAmount: '0원보다 큰 금액을 넣어 주세요',
  ownerQ: '누구 몫이에요?',
  ownerTogether: '같이',
  /** ‘같이’ 줄 오른쪽 금액 아래 사람별 금액 한 줄(2026-12-07 ADR 0013, 시작한 사람 먼저, 원 단위 전체) */
  lineShareSub: (a: string, aAmt: string, b: string, bAmt: string) => `${a} ${aAmt} / ${b} ${bAmt}`,
  /** 내 닉네임이 없을 때 내 몫 이름(예전 ‘나’) */
  ownerMeFallback: '나',
  /** 줄 화면 읽기 이름 앞(“예빈 몫, 공과금 880,000원”, 내 몫도 “찬우 몫, …”) */
  ownerSpoken: (owner: string | null, rest: string) => (owner ? `${owner} 몫, ${rest}` : rest),
  notOwner: (name: string) => `${name}님 몫이라 ${name}님만 고칠 수 있어요`,
  ownerChanged: (name: string) => `${name} 몫을 바꿨어요`,
  lineChanged: (name: string, amount: string) => `${object(name)} ${amount}으로 바꿨어요`,
  lineAdded: (name: string) => `${object(name)} 추가했어요`,
  lineDeleted: (name: string) => `${object(name)} 지웠어요`,
  stopQ: (name: string) => `${object(name)} 그만 모을까요?`,
  orderChanged: '순서를 바꿨어요',
  duplicateName: '이미 있는 이름이에요',
  tooManyLines: '직접 추가한 지출은 20개까지예요', // 2026-11-29 한도 20줄(20 W-01 5i, 서버 too_many_custom)과 맞춤
  imageSaved: '이미지를 저장했어요',
  imageName: (date: string) => `sweetwo-plan-${date}.png`,
  // W-02 이번 달 월급
  cycleTitle: (label: string) => label,
  period: (start: string, end: string) => `${start} ~ ${end}`,
  progress: (total: number, done: number) => `${total}개 중 ${done}개 완료`,
  close: '닫기',
  prevMonth: '지난 달 보기', // [확인 필요]
  nextMonth: '다음 달 보기', // [확인 필요]
  partnerChangedSplit: (name: string) =>
    `${name}님이 월 수입 계획을 바꿔서 확인 안 한 항목을 다시 계산했어요`, // 2026-11-13 UX B ‘체크’ → ‘확인’
  allDone: '모두 확인했어요',
  savingLine: (goal: string, amount: string) => `${goal}에 ${amount}`,
  spendLine: (name: string, amount: string) => `${name} ${amount}`,
  checkLabel: (name: string) => `${name} 확인`,
  viewLabel: (name: string, amount: string, state: string) =>
    `${name} ${amount}, ${state === 'checked' ? '확인했어요' : state === 'skipped' ? '건너뜀' : '아직 확인 안 했어요'}`, // [확인 필요] 화면 읽기용(파트너 줄), 2026-11-13 ‘못 함’ → ‘건너뜀’
  // ‘못 함’ 줄 체크 칸 화면 읽기(2026-11-12 D2: 빈 원 + “이번 달은 못 했어요”) [확인 필요]
  skippedLabel: (name: string) => `${name} 건너뜀`, // 2026-11-13 ‘못 함’ → ‘건너뜀’
  otherAmount: '다른 금액으로 했어요', // 2026-11-13 W-02 5번
  // 줄을 누르면 여는 시트(2026-11-03) [확인 필요]
  lineSheet: (name: string, amount: string) => `${name} ${amount}`,
  sent: '계획대로 했어요', // 2026-11-13 W-02 5번(줄 시트 주 버튼)
  // 체크한 사람·때(2026-11-03): 파트너가 체크했으면 이름 칩 + “08.26 체크”, 내가 체크했으면 날짜만
  checkedAt: (date: string) => `${date} 확인`, // [확인 필요] 2026-11-13 UX B ‘체크’ → ‘확인’
  // W-05 ‘이번 달은 못 했어요’ 뒤 Toast(2026-11-03)
  skippedDone: (name: string) => `${name}, 이번 달은 건너뛰었어요`, // [확인 필요] 2026-11-13
  skipped: '이번 달은 건너뛰었어요', // [확인 필요] 2026-11-13 W-02 6번 건너뛴 줄 보조 줄
  skipThis: '이번 달은 건너뛸게요', // [확인 필요] 2026-11-13 W-02 5번 줄 시트
  // 2026-12-14 ADR 0014(사용자 결정 “가장 마지막 체크를 할 때는 이번 달 결산이 완료된다 안내”)
  lastCheckNote: '이 줄을 확인하면 이번 달 결산이 끝나요',
  closeTitle: '이번 달 결산을 마쳤어요',
  closeBody: '결산표에서 이번 달에 모은 금액과 확인한 줄을 한눈에 볼 수 있어요',
  closeSee: '결산표 보기',
  closeLater: '나중에 볼게요',
  closeAdFailed: '광고를 불러오지 못해 결산표로 바로 갈게요',
  // W-01 ↔ W-02 잇기(2026-11-09) [확인 필요]
  sentOfPlan: (sent: string, planned: string) => `계획한 ${planned} 중 ${sent} 확인했어요`, // 2026-11-16 문구 리뷰(예전 “확인한 금액 … / …”)
  monthLineToo: '이번 달 아직 확인하지 않은 것도 바꿨어요',
  madeFromPlan: (month: number) => `${month}월 계획대로 월 수입날 확인 목록을 만들었어요`,
  // 다 끝난 달(2026-11-12 W-02 끝 화면 대신 W-02 막대 아래 한 줄 + Toast, D4: ‘못 함’이 섞이면 ‘마쳤어요’) [확인 필요]
  // 2026-11-13 W-02 7번: “11월 25일 월급, 계획대로 됐어요” / 건너뜀이 섞이면 “…확인을 마쳤어요” [확인 필요]
  monthFinished: (start: string, kind: 'all' | 'mixed') =>
    `${formatMonthDay(start)} 월 수입, ${kind === 'all' ? '계획대로 됐어요' : '확인을 마쳤어요'}`,
  // 공유 이미지(달 결과, W-01과 같은 canvas) [확인 필요]
  received: (date: string) => `${date} 받음`,
  sentTotal: '확인한 금액',
  skippedShort: '건너뜀',
  monthImageName: (ym: string) => `sweetwo-${ym}.png`,
  // W-02 묶음 ‘모두 계획대로 했어요’(2026-11-09 round 3, 2026-11-16 문구 리뷰에서 ‘모두 보냈어요’를 바꿈)
  groupAllSent: '모두 계획대로 했어요',
  groupAllSentLabel: (group: string) => `${group} 모두 계획대로 했어요`,
  groupSavingDone: (n: number, amount: string) => `저축·투자 ${n}개에 ${amount} 더했어요`,
  groupSpendDone: (n: number) => `지출 ${n}개를 확인했어요`,
  // 토스트는 한 줄(Toast.md): 저금 항목 이름이 길면 8자 + … 로 줄여 금액이 잘리지 않게
  addedToGoal: (goal: string, amount: string) =>
    `${[...goal].length > 8 ? `${[...goal].slice(0, 8).join('')}…` : goal}에 ${amount} 더했어요`,
  checked: '확인했어요', // [확인 필요] 지출 줄 확인 토스트(2026-11-13 UX B)
  alreadyChecked: (who: string) => `${who}님이 먼저 확인했어요`,
  closed: '지난 달 수입날 확인 목록은 고칠 수 없어요', // [확인 필요]
  failed: '잠시 문제가 생겼어요. 다시 시도해 주세요',
  retry: '다시 시도',
  emptyPlan: '확인할 항목이 없어요', // [확인 필요] 2026-11-19 W-02 줄이 하나도 없을 때(월급 0원 포함), 2026-11-26 제목 한 줄
  // W-02a 다른 금액
  howMuch: '얼마를 보냈어요?',
  howMuchFor: (line: string) => `${line}, 이번 달은 얼마였어요?`, // [확인 필요] 2026-11-13 W-02a
  planned: (amount: string) => `계획 ${amount}`, // [확인 필요] 2026-11-09
  lessThanPlan: (amount: string) => `계획보다 ${amount} 적어요`,
  moreThanPlan: (amount: string) => `계획보다 ${amount} 많아요`, // [확인 필요]
  next: '다음',
  ok: '확인',
  // W-05 월급 전 확인
  reviewTitle: (start: string) => `${formatMonthDay(start)} 월 수입, 확인할 게 남았어요`, // [확인 필요] 2026-11-13 W-05
  reviewNone: '빠진 게 없어요', // [확인 필요]
  // 월급 계획 목록(O-50, W-01 같은 틀), W-02 묶음 이름도 같이 씀
  splitIncome: (amount: string) => `월 수입 ${amount}`,
  splitIncomeJoint: (amount: string) => `둘이 합친 월 수입 ${amount}`, // P-06 합쳐서(두 사람 합)
  paydayLast: '말일',
  payday: (d: number) => `${d}일`,
  savingGroup: '저축·투자',
  spendGroup: '지출',
  lineNames: { fixed: '고정지출', living: '생활비' },
  fixedSub: '월세·관리비·보험·통신·대출 상환처럼 매달 정해진 지출',
  livingSub: '식비·장보기처럼 그때그때 쓰는 지출', // [확인 필요]
  /**
   * 기한까지 월 필요액(06 5-3). now = 지금 매달 넣는 금액(다르면 덧붙임). 2026-11-16 4차 검토 R4-2: “매달 24만 원이 필요해요”가
   * 내가 정한 30만 원과 달라 틀린 줄 알았음 → 기한 기준임을 말하고 지금 금액을 나란히 [확인 필요]
   */
  needPerMonth: (amount: string, now?: string) =>
    `기한까지 매달 ${amount}이면 돼요${now && now !== amount ? `. 지금은 ${now}씩 모아요` : ''}`,
  // 월 필요액 > 매달 금액(2026-11-09, W-10 3번, W-11d 보조) [확인 필요]
  lateBy: (n: number) => `지금대로면 기한보다 ${n}개월 늦어요`,
  changeMonthly: '매달 금액 바꾸기', // [확인 필요]
  setMonthly: '매달 모을 금액 정하기', // [확인 필요] 2026-11-16 r6 W-10 매달 0원이면 안내 줄 → W-01 금액 시트
  changeDeadline: '기한 바꾸기', // [확인 필요]
  addLine: '+ 항목 추가',
  addLineTitle: '항목 추가',
  newLineName: '항목 이름', // [확인 필요]
  newLinePlaceholder: '예: 부모님 용돈',
  removeLine: '항목 지우기', // [확인 필요]
  lineAmount: (name: string) => `${name} 금액`,
  // W-01 월급 줄(2026-11-19 사용자 결정, 영수증 맨 위): 각자 “월급”, 합쳐서 “찬우 월급” / “예빈 월급”
  incomeRow: '월 수입',
  incomeRowOf: (name: string) => `${name} 월 수입`,
  incomeRowLabel: (name: string, amount: string) => `${name} ${amount}, 금액 고치기`, // 머리 금액 “내 월급 고치기”(S-11)와 구분
  // 2026-12-03 사용자 결정: 요약 맨 위 ‘월급 ›’은 수입 기록(W-20b)으로 감(금액 고치기도 그 화면 안)
  incomeOpenLabel: (name: string, amount: string) => `${name} ${amount}, 입금 기록 열기`,
  incomeByPartner: (name: string) => `${name}님이 입력해요`, // [확인 필요] 상대 월급이 0원일 때 보기만 줄 아래
  incomeDay: '월 수입날은 며칠이에요?',
  paydayCustom: '다른 날 직접 입력하기', // 2026-11-25 A안(O-32와 같음)
  paydayRange: '1~31 사이로 입력해 주세요',
  paydayShortMonth: '그날이 없는 달은 말일로 계산해요',
  incomeSaved: '월 수입을 바꿨어요', // 설정 S-11c와 같은 말
  tenThousandUnit: '1만 원 단위로 넣어 주세요', // [확인 필요]
  leftover: (amount: string) => `미계획 금액 ${amount}`,
  // 2026-11-26 사용자 결정(06 3-3): 줄 금액 입력이 월급을 넘으면 주 버튼을 막고 보조 글 “월급보다 300,000원 많아요”(금액만 빨강)
  // + 회색 글자 버튼 ‘월급 고치기’. 예전 “n이 모자라요” + “지출이나 저축·투자를 줄여 주세요”는 없앰
  overIncome: ['월 수입보다 ', ' 많아요'] as const,
  overIncomeSpoken: (amount: string) => `월 수입보다 ${amount} 많아요`,
  fixIncome: '월 수입 고치기',
  short: (amount: string) => `${amount}이 모자라요`, // W-02 공유 이미지 합계(실제로 보낸 금액이 월급보다 많을 때)만
  // W-01 요약 굵은 문장(입력 없이 넘은 상태, 금액만 빨강) = core planOverText와 같은 글
  overPlan: ['계획이 월 수입보다 ', ' 많아요'] as const,
  // 월급 탭(2026-11-08 ADR 0007)
  tabTitle: '월 수입',
  monthlyShort: (amount: string) => `매달 ${amount}`, // [확인 필요] 2026-11-18 W-01 저축·투자 줄 큰 금액
  targetPct: (pct: number) => `목표 금액의 ${pct}%`, // [확인 필요] 2026-11-18 W-01 저축·투자 줄 진행 글자
  savingRowLabel: (name: string, monthly: string, saved: string, pct: number | null) =>
    `${name} 매달 ${monthly}, 모은 금액 ${saved}${pct === null ? '' : `, 목표 금액의 ${pct}%`}`, // 화면 읽기 이름
  addItemInReceipt: '+ 저축·투자 추가', // [확인 필요] 2026-11-18 W-01 영수증 구획 끝(묶음이 여럿이라 무엇을 더하는지 보이게, ‘+ 지출 추가’와 같은 꼴)
  addItemIn: '+ 추가', // [확인 필요] 2026-11-17 ‘저축·투자’ 구획·묶음 안(분할 편집기)
  // 첫 저금 빈 줄(2026-11-09, 내 저금이 없을 때) [확인 필요]. ListRow + 아이콘이 글자 앞 ‘+’를 대신
  firstSaving: (left: string) => `저축·투자 추가 (미계획 금액 ${left})`, // 묶음 밖(홈 H-01)
  firstSavingIn: (left: string) => `추가 (미계획 금액 ${left})`, // [확인 필요] 2026-11-17 묶음 안(W-02)
  // 2026-12-16 초안 저장: 아직 저장하지 않은 새 줄은 상세 화면이 없어 금액 시트에서 뺀다
  removeNewLine: '이 줄 빼기',
  seeItem: '상세 보기', // 2026-12-04 사용자 결정(예전 ‘저축·투자 보기’): 줄 금액 시트에서 그 저축·투자 상세(W-10)로
  itemProgress: (saved: string, target: string) => `${saved} / ${target}`,
  closedFold: (n: number) => `그만 모은 것 ${n}개`, // [확인 필요]
  // W-10 저금 카드 접기 줄(2026-11-15 3차 검토) [확인 필요]
  foldOpen: '자세히 보기',
  foldClose: '접기',
  // W-13 저금 목록(2026-11-09 round 3) [확인 필요]
  listTitle: '저축·투자',
  listOpen: '저축·투자 목록 보기', // 저금 묶음 머리(누르는 제목) 화면 읽기 이름
  listSaved: (amount: string) => `모은 금액 ${amount}`,
  listEmpty: '아직 저축·투자가 없어요',
  listAddOut: '저축·투자 추가', // [확인 필요] 2026-11-17 묶음 밖(W-10c 맞출 게 없을 때 버튼)
  // W-10 저금 항목 상세
  back: '뒤로',
  thisMonth: '이번 달', // [확인 필요] 매달 카드의 이번 달 줄
  savedLabel: '모은 금액',
  targetOf: (target: string, pct: number) => `목표 금액 ${target}의 ${pct}%`, // [확인 필요]
  edit: '고치기',
  until: (ym: string) => `${ym}까지`,
  setDeadline: '기한 정하기', // [확인 필요]
  noTarget: '아직 목표 금액이 없어요', // [확인 필요] 2026-11-26 제목 한 줄(행동은 아래 ‘목표 금액 · 정하기’ 줄)
  setTarget: '금액 정하기', // [확인 필요]
  reachedAll: (target: string) => `${target}을 다 모았어요`, // [확인 필요]
  achieved: '달성',
  monthlyOf: (amount: string) => `매달 ${amount}씩`,
  change: '바꾸기',
  history: '모은 내역', // [확인 필요]
  // 모은 내역 줄(2026-11-23 바탕 기준): 이름(+ 날짜 보조 줄) + 오른쪽 “+30만 원”. 예전 한 문장 “… 30만 원”을 이름과 금액으로 나눔 [확인 필요]
  historyOtherName: (label: string) => `${label} 다른 금액`,
  historySkipped: (label: string) => `${label} 건너뜀`,
  historyStartName: '이미 모은 금액', // 2026-11-09(2026-11-16 ‘시작할 때 모은 금액’에서)
  noHistory: '아직 기록이 없어요', // [확인 필요]
  more: '더보기',
  info: '정보',
  createdOnLabel: '만든 날', // [확인 필요] 2026-11-23 정보 라벨-값(값은 날짜)
  createdByLabel: '만든 사람', // [확인 필요]
  createdByMe: '나', // [확인 필요] 만든 사람이 본인이고 닉네임이 없을 때(2026-11-23, 2026-12-01부터 내 닉네임)
  rowDeadline: '기한', // [확인 필요] 2026-11-23 W-10 항목 줄
  rowMonthly: '매달 모으는 금액', // [확인 필요]
  rowTarget: '목표 금액', // [확인 필요]
  rowSet: '정하기', // [확인 필요] 값 자리(아직 정하지 않음)
  remainMore: (amount: string) => `${amount} 더 필요해요`, // [확인 필요] 기한 줄 보조(날짜는 값 자리에 있음)
  closedNote: '그만 모으기로 했어요', // [확인 필요]
  partnerItem: (name: string) => `${name}님 몫이에요. 보기만 할 수 있어요`, // [확인 필요] 2026-11-30 20 ‘월급 탭 v3’ 줄 주인 5번(예전 “…님이 모으고 있어요”)
  itemPending: '연결 해제를 기다리는 동안에는 저축·투자를 고칠 수 없어요', // 2026-11-12 S7-09 W-10 맨 위 회색 한 줄
  menu: '더보기',
  rename: '이름 바꾸기',
  remove: '지우기',
  removed: '휴지통으로 옮겼어요',
  loadFailed: '잠시 문제가 생겼어요. 다시 시도해 주세요',
  // W-10a 고치기
  saveEdit: '저장하기', // 2026-11-29 맨 아래 저장 주 버튼은 ‘저장하기’ 하나
  amountChanged: '목표 금액을 바꿨어요', // [확인 필요]
  deadlineChanged: '기한을 바꿨어요',
  nameChanged: '이름을 바꿨어요', // [확인 필요]
  targetCleared: '목표 금액을 지웠어요', // [확인 필요]
  deadlineCleared: '기한을 지웠어요', // [확인 필요]
  clearTarget: '목표 금액 지우기', // [확인 필요]
  clearDeadline: '기한 지우기', // [확인 필요]
  // W-10a 매달 금액·새 목표 금액(2026-11-09 round 3) [확인 필요]
  monthlyChanged: '매달 금액을 바꿨어요',
  retargetQ: '새 목표 금액은 얼마예요?',
  retargetHelp: (saved: string) => `지금 모은 금액 ${saved}`,
  retargetLow: '지금 모은 금액보다 크게 넣어 주세요',
  notBeforeThisMonth: '이번 달부터 고를 수 있어요', // [확인 필요]
  nameRequired: '이름을 넣어 주세요',
  saveFailed: '저장하지 못했어요',
  conflictQ: '어느 쪽으로 할까요?',
  conflictBody: (partner: string) => `${partner}님이 방금 이 값을 바꿨어요`,
  conflictMine: '내 값',
  conflictTheirs: (partner: string) => `${partner}님 값`,
  // W-11 저금 항목 추가
  addNameQ: '무엇을 위해 모을까요?', // [확인 필요]
  addNamePlaceholder: '예: 여행, 적금', // [확인 필요]
  addMonthlyQ: '매달 얼마씩 모을까요?', // [확인 필요]
  // 2026-11-23: 미계획 금액이 있으면 “미계획 금액 550,000원 안에서 정해 보세요” [확인 필요], 0원 이하면 예전 문구(2026-12-01 ‘용돈 빼고’ 없앰)
  addMonthlyHelp: (left: string, positive = false) =>
    positive ? `미계획 금액 ${left} 안에서 정해 보세요` : `미계획 금액 ${left}`,
  addTargetQ: '모으고 싶은 목표 금액이 있나요?', // [확인 필요]
  addTargetHelp: '정하면 얼마나 모았는지 보여 드려요', // [확인 필요]
  addNoTarget: '목표 금액 없이 모을게요', // [확인 필요]
  // W-11c 선택 칸(2026-11-09, 만들 때만) [확인 필요]
  addHasStart: '이미 모은 금액이 있어요',
  addStart: '이미 모은 금액',
  addStartOver: '목표 금액보다 적게 넣어 주세요',
  addDeadlineQ: '언제까지 모을까요?',
  addNoDeadline: '기한 없이 모을게요', // [확인 필요]
  addDone: '추가하기', // [확인 필요]
  // 한 화면 입력(FormScreen, 2026-11-23): W-11 저축·투자 추가, W-01 지출 추가, W-01 줄 시트가 같이 씀 [확인 필요]
  // 머리 ✕·‹로 나갈 때 묻는 문구는 2026-12-04부터 공통(shared/copy.ts leaveTitle 묶음, shared/confirm.tsx)
  formTitle: '저축·투자 추가',
  formSpendTitle: '지출 추가',
  formNameQ: '어떤 저축·투자예요?', // [확인 필요] 2026-12-02 사용자 결정(예전 ‘무엇을 모아요?’): 1단계가 종류를 고르는 자리라 지출 “어떤 지출이에요?”와 같은 꼴
  formSpendNameQ: '어떤 지출이에요?',
  formNameLabel: '이름',
  formMonthlyQ: '매달 얼마씩?',
  formMonthlyKeypad: '매달 금액',
  formWhat: '무엇',
  formVerbSave: '모을까요?',
  formVerbSpend: '쓸까요?',
  modeAuto: '자동으로 나가요',
  // 2026-12-03 사용자 결정: 지출 줄·저축·투자 항목마다 메모 한 줄
  foldMemo: '메모', // [확인 필요]
  memoLabel: '메모', // [확인 필요] 글자 칸 화면 읽기
  memoPlaceholder: '예: 관리비 포함', // [확인 필요]
  memoClear: '메모 지우기', // [확인 필요]
  memoChanged: '메모를 바꿨어요', // [확인 필요]
  memoQ: '메모를 남길까요?', // [확인 필요] W-10a 메모 고치기 제목
  foldTarget: '목표 금액',
  // 2026-12-03 사용자 결정 ‘기능 설명 간단하게’: 이름만으로는 무엇인지 모르는 두 칸만 시트 안 한 줄
  foldTargetHelp: '목표 금액을 정해 두면 진행률이 표시돼요', // [확인 필요]
  foldStartHelp: '이미 모아 둔 돈이 있으면 그만큼부터 시작해요', // [확인 필요]
  foldDeadline: '기한',
  foldStart: '이미 모은 금액',
  foldPick: '정하기',
  // 2026-12-04 사용자 결정 “메모 칸은 정하기가 아니라 입력하기로(전체 공통)”: 고르는 게 아니라 쓰는 칸은 ‘입력하기’
  foldWrite: '입력하기',
  foldClear: (what: string) => `${what} 지우기`,
  added: '월 수입 계획에 넣었어요', // [확인 필요] 2026-11-18 W-11 끝 W-01로(예전 ‘저축·투자를 추가했어요’). 2026-12-03 ADR 0012로 ‘월급 계획 템플릿’은 화면 이름이 아니라 템플릿 하나라 문구를 줄임
  addBlocked: '연결 해제를 기다리는 동안에는 저축·투자를 추가할 수 없어요',
  // W-12 달성 축하, W-12a
  storyAll: (n: number) => `${n}개월 동안 매달 둘이 같이 모았어요`,
  storySome: (n: number, m: number) => `${n}개월 중 ${m}번은 둘이 같이 모았어요`,
  storySolo: (n: number) => `${n}개월 만에 모았어요`,
  afterQ: (name: string) => `${object(name)} 어떻게 할까요?`, // [확인 필요] 2026-11-17 이름을 넣음(J-6)
  afterQLoading: '어떻게 할까요?', // [확인 필요] 이름을 읽기 전 뼈대
  afterKeep: '계속 모을게요', // [확인 필요]
  afterStop: '그만할게요', // [확인 필요]
  // 2026-12-16 사용자 결정 “템플릿별로 다르게 지정할 수 있게”: 저축·투자 줄은 템플릿마다 따로라
  // 항목을 닫지 않고 이 템플릿에서만 뺄 수 있다(다른 템플릿 줄·모은 금액은 그대로)
  menuOffTemplate: '이 템플릿에서 빼기',
  menuStop: '그만 모으기', // 2026-12-04 사용자 결정으로 W-01 줄 시트 ‘항목 지우기’를 없애며 W-10 ⋯로 옮긴 자리
  // W-12a 선택지 보조 한 줄, 셋째 선택지(2026-11-09 round 3) [확인 필요]
  afterKeepSub: '목표 금액만 지우고 지금처럼 모아요',
  afterStopSub: '월 수입 계획에서는 빠지지만 모은 내역은 남아요',
  afterRetarget: '목표 금액을 새로 정할게요',
  afterRetargetSub: '모은 금액은 그대로 두고 더 큰 금액으로 이어서 모아요',
  keptToast: '목표 금액을 지우고 계속 모을게요',
  stoppedToast: '그만 모으기로 했어요', // [확인 필요]

  // ── v2.2 확인 루프(20 ‘월급 탭 v2.2’, 2026-11-13) [모두 확인 필요] ──
  cycleOf: (start: string) => `${formatMonthDay(start)} 월 수입`, // 07 1장 확인 목록 이름
  autoPayday: '월 수입날',
  autoNote: '월 수입날 자동', // [확인 필요] 2026-11-19 W-01 줄 보조 줄(2026-11-19 짧게: 예전 “자동으로 나가요”)
  autoNoteOn: (day: string) => `${day} 자동`, // [확인 필요] 2026-11-19 W-01 줄 보조 줄(“25일 자동”, 예전 “25일에 자동으로 나가요”)
  autoWait: (day: string) => `자동 ${day}`, // W-02 2번 “자동 26일”(W-01과 같은 순서, 2026-11-16)
  autoDone: '자동 확인',
  autoLabel: (name: string, day: string) => `${name}, 자동, ${day}에 나가요`, // 화면 읽기
  autoDoneLabel: (name: string) => `${name}, 자동으로 확인했어요`,
  autoGroupHelp: '안 나간 게 있으면 눌러서 바꿔 주세요',
  lateHelp: '다음 월 수입날 전까지 언제든 확인할 수 있어요', // W-02 8번
  lateTitle: (start: string) => `${formatMonthDay(start)} 월 수입`,
  firstWait: (start: string) => `${formatMonthDay(start)} 첫 월 수입날에 확인해요`, // W-02 첫 확인 목록 전
  firstWaitNoDate: '첫 월 수입날에 확인해요',
  // W-02 0a 첫 월급날 전 미리 보기(2026-11-15 3차 검토) [확인 필요]
  previewTitle: '월 수입날에 확인할 것',
  previewAuto: '자동으로 나가요',
  previewWhen: '월 수입날에 확인해요', // 미리 보기 줄 화면 읽기 이름 끝(금액 뒤)
  previewCheck: (name: string) => `${name}, 월 수입날에 확인해요`, // 미리 보기 줄 체크 원의 화면 읽기 이름(누를 수 없음)
  moneyInGo: '입금 입력하기',
  // W-02 새 구조(2026-11-19) [모두 확인 필요]
  // W-02 수입 카드(2026-11-19 사용자 결정, 20 W-02 6번) [확인 필요]
  incomeCardLabel: '이번 달 입금',
  incomePeriodLabel: '이번 기간 입금', // 날짜 없는 사람
  incomeCardLabelOf: (month: number) => `${month}월 입금`, // [확인 필요] 2026-11-23 지난 달을 볼 때 수입 카드 이름표(“이번 달 수입” 대신)
  incomeDefaultOf: (name: string) => `${name}님 월 수입`, // 합쳐서에서 상대의 기본값 줄 이름(2026-11-20) [확인 필요]
  incomeEditLabel: '월 수입 금액 고치기', // 큰 금액·연필 버튼 이름(2026-11-20) [확인 필요]
  incomeEditTitle: '월 수입 금액', // 금액 시트 제목(2026-11-20) [확인 필요]
  incomeAuto: '자동', // 월급날 확인으로 자동 기록한 수입 줄(W-02 수입 카드, W-20b) [확인 필요] 2026-11-20
  periodRange: (start: string, end: string) => `${formatMonthDay(start)} ~ ${formatMonthDay(end)}`, // [확인 필요] 날짜 없는 사람 W-02 날짜 알약(30일 기간)
  planOf: (amount: string) => `월 수입 계획 ${amount} 중`, // [확인 필요] 날짜 없는 사람 W-02 보조 줄
  // W-02 줄 화면 읽기 이름(2026-11-23 C안: 상태 버튼 없이 줄 전체가 버튼, 점은 그래픽이라 뜻을 글자로) [확인 필요]
  goLabel: (name: string, amount: string) => `${name} ${amount}, 확인할 것`,
  doneLabel: (name: string, amount: string, fix: boolean) =>
    `${name} ${amount}, 완료${fix ? ', 고치기' : ''}`,
  skippedRowLabel: (name: string, amount: string, fix: boolean) =>
    `${name} ${amount}, 건너뜀${fix ? ', 고치기' : ''}`,
  waitLabel: (name: string, amount: string, note: string) => `${name} ${amount}, ${note}`,
  autoSent: '자동으로 나갔어요', // 자동 줄이 나가는 날 자동 확인된 보조 줄 [확인 필요]
  waitManual: (day: string) => `${day}에 확인해요`, // 월급날 전 미리 보기 손 줄 보조 줄 [확인 필요]
  waitAuto: (day: string) => `${day} 자동으로 나가요`, // 나가는 날 전 자동 줄 보조 줄 [확인 필요]
  skippedMeta: '건너뜀', // 건너뜀 줄 보조 줄 [확인 필요]
  uncheck: '체크 풀기',
  dayTag: (day: number) => `${day}일`, // 월급날 전 비활성 버튼
  cyclePick: '월 수입날 고르기',
  heroTitleAll: '이번 달도 계획대로!',
  heroTitleMixed: '이번 달 확인 끝',
  // 지난 달 보기(W-21에서 연 W-02 등)는 그 달 이름(2026-11-23) [확인 필요]
  heroTitleAllOf: (month: number) => `${month}월도 계획대로!`,
  heroTitleMixedOf: (month: number) => `${month}월 확인 끝`,
  // 보기만 줄의 상태 글자(파트너 탭, 관리하는 사람 줄, 2026-11-23) [확인 필요]
  waitText: '대기', // 보기만 대기 줄 보조 줄
  viewDoneText: '완료', // 보기만 끝난 줄 보조 줄(남의 몫 손 줄, 20 ‘월급 탭 v3’ 줄 주인 4번)
  savedBefore: '저축·투자', // 흰 알약 “저축·투자 139만 원 모았어요”(금액만 brand-ink)
  savedAfter: '모았어요',
  manualGroupLabel: '보기 고르기', // 칩 묶음 화면 읽기 이름
  chipAll: '전체',
  chipLeft: '남음',
  chipDone: '완료',
  dayLabel: (n: string) => `월 수입날까지 ${n}`,
  // W-01 줄 설정(7a), 보내기(5e), 관리하는 사람의 상대 용돈(5f), 같이 쓰는 통장(5d)
  autoPay: '은행에서 자동으로 보내요',
  autoDay: '나가는 날',
  chipPayday: '월 수입날',
  chipNextDay: '다음 날',
  autoDayChips: '나가는 날 고르기',
  // 애칭이 없을 때 상대 이름(CLAUDE.md 문구 ‘없으면 파트너’)
  partnerFallback: '파트너',
  noPaydayHead: '입금이 들어올 때', // W-01 머리 ‘매달 25일’ 자리(날짜 없음)
  // W-01d 자동으로 나가는 것 고르기
  autoPickTitle: '자동으로 나가는 걸 골라 주세요',
  autoPickSave: '저장하기',
  autoPickNone: '자동으로 나가는 게 없어요',
  autoPickSaved: '자동으로 나가는 걸 정했어요',
  autoPickEmpty: '고를 지출이나 저축·투자가 없어요',
  autoPickLine: (name: string) => `${name} 자동으로 나가요`,
  // H-13 기간 한 줄(07 6장, 홈 H-11 자리와 월급 탭 ‘이번 달’ 자리가 같이 씀) [모두 확인 필요]
  periodNone: '아직 입력한 입금이 없어요', // 2026-11-26 제목 한 줄(행동은 오른쪽 “수입 입력하기 ›”)
  periodEarly: (amount: string) => `이번 기간 입금 ${amount}`,
  periodIn: (amount: string) => `입금 ${amount}`,
  periodNeed: (amount: string) => `월 수입 계획 ${amount}`,
  periodSince: (date: string) => `${formatMonthDay(date)}부터`,
  periodFull: '더 들어온 입금은 저축·투자에 넣을 수 있어요',
  periodGap: (n: number) => `마지막으로 입금이 들어온 지 ${n}일 됐어요`,
  periodBarLabel: (inn: string, need: string, since: string) =>
    `이번 기간 입금 ${inn}, 월 수입 계획 ${need}, ${since}`,
  // ───────── v2.2 같이 모으기와 수입 기록(20 ‘월급 탭 v2.2’, ADR 0009, PR 10) ─────────
  // W-10 고친 점
  etaAt: (ym: string) => `지금 속도면 ${ym}에 다 모아요`, // [확인 필요] 3a(‘기한보다 n개월 늦어요’ 대신)
  remainUntil: (ym: string, amount: string) => `${ym}까지 ${amount} 더 필요해요`, // [확인 필요] 3b G5
  remainUntilPct: (ym: string) => `${ym}까지`, // [확인 필요] 퍼센트만(SaveTogether.md)
  historyMoneyInName: '입금에서 넣었어요', // 2026-11-23 이름과 금액을 나눔
  historyAutoName: '자동으로 넣었어요', // [확인 필요] 날짜 없는 사람 자동 넣기
  historyAdjustName: '바로잡기', // [확인 필요]
  historyReconcileName: '잔액 맞추기', // [확인 필요]
  historyNotePaidName: '쓸 곳 메모', // [확인 필요]
  moneyIn: '입금 입력하기', // AddRow 글자(+ 아이콘이 ‘+’를 대신)
  menuAdjust: '모은 금액 바로잡기', // [확인 필요]
  menuNotes: '쓸 곳 메모', // [확인 필요]
  menuReconcile: '통장 잔액과 맞추기', // W-13 ⋯
  // 묶음 카드(W-10 0번, W-13 묶음 줄, SaveTogether.md)
  together: '같이 모으기',
  // W-10b 모은 금액 바로잡기
  adjustSignQ: '더할까요, 뺄까요?', // [확인 필요] 한 화면 첫 섹션 제목
  adjustQ: '모은 금액 바로잡기', // [확인 필요]
  adjustAdd: '더할게요', // [확인 필요]
  adjustSub: '뺄게요', // [확인 필요]
  adjustAmountQ: (sign: 'add' | 'sub') => (sign === 'add' ? '얼마를 더할까요?' : '얼마를 뺄까요?'), // [확인 필요]
  adjustNow: (amount: string) => `지금 모은 금액 ${amount}`, // [확인 필요]
  adjustOver: '모은 금액보다 많이 뺄 수 없어요', // [확인 필요]
  adjustReasonQ: '왜 바꾸나요?', // [확인 필요]
  adjustReasonHelp: '이 내용은 나만 봐요', // [확인 필요]
  adjustReasons: {
    used: '꺼내 썼어요',
    interest: '이자가 붙었어요',
    fix: '숫자를 맞춰요',
    custom: '직접 정하기', // 2026-11-29 글을 입력하는 끝 칩은 ‘직접 정하기’ 하나(예전 ‘직접 쓰기’)
  }, // [확인 필요]
  adjustReasonLabel: '바꾸는 까닭', // 화면 읽기
  adjustCustomPlaceholder: '예: 여행 경비', // [확인 필요]
  adjustHide: '주간 요약에 넣지 않기', // [확인 필요] G11
  adjustSave: '바로잡기', // [확인 필요] 주 버튼
  adjusted: '모은 금액을 바로잡았어요', // [확인 필요]
  // W-10c 실제 잔액 맞추기
  reconcileQ: '통장 잔액과 모은 금액을 맞춰 볼까요?',
  reconcileHelp: '통장에 실제로 모인 금액을 입력해 주세요', // [확인 필요] 2026-11-16 “비우면 그대로 둬요” 뺌
  reconcileNow: (amount: string) => `지금 모은 금액 ${amount}`, // [확인 필요]
  reconcileActual: '실제로 모인 금액', // [확인 필요]
  reconcileSave: '맞추기', // [확인 필요]
  reconciled: (n: number) => (n ? `저축·투자 ${n}개를 실제 잔액과 맞췄어요` : '실제 잔액과 같아요'), // [확인 필요]
  reconcileEmpty: '맞출 저축·투자가 없어요', // [확인 필요]
  // W-11e 은행에서 자동으로 나가요?
  autoQ: '은행에서 자동으로 보내요?', // [확인 필요]
  autoYes: '네, 자동이에요', // [확인 필요]
  autoNo: '아니요, 직접 보내요', // [확인 필요]
  autoDayQ: '언제 나가요?', // [확인 필요]
  autoDayPayday: '월 수입날', // [확인 필요] 칩
  autoDayNext: '다음 날', // [확인 필요] 칩
  autoDayLabel: '나가는 날', // [확인 필요]
  autoDayOf: (d: number) => (d === 31 ? '말일' : `${d}일`),
  inviteAskQ: '같이 모을 사람을 초대할까요?', // [확인 필요]
  inviteAskYes: '초대할게요', // [확인 필요]
  laterAnswer: '나중에 할게요',
  // W-12b 다음엔 뭘 같이 모을까요
  nextQ: '다음엔 뭘 같이 모을까요?', // [확인 필요]
  nextRedeadline: (name: string) => `‘${name}’ 기한을 새로 정할게요`, // [확인 필요]
  nextCustom: '직접 정할게요', // [확인 필요]
  savingEmptyCustom: '직접 정하기', // [확인 필요] W-11a 이름 칩 끝(누르면 이름 칸). 2026-11-27 ‘W-01 빈 묶음 A안’: W-01 빈 묶음 칩은 없앰, W-11 안에만
  addNameChips: '이름 고르기', // [확인 필요] W-11a 칩 묶음 화면 읽기 이름
  // 19 ‘이름 칩 표’ [확인 필요]. 2026-12-09 사용자 결정: 저축·투자 종류 6개만(예전 생활·집·가족·취미·결혼 묶음 칩과 묶음 이름은 없앰)
  chipNames: {
    lump: '목돈',
    installment: '적금',
    invest: '투자',
    stock: '주식',
    gold: '금',
    pension: '연금',
  },
  // W-14 쓸 곳 메모, W-14a
  notesTitle: (name: string) => `쓸 곳 메모 ${name}`, // [확인 필요] 제목 “쓸 곳 메모” + 저금 이름
  notesEmpty: '아직 메모가 없어요', // [확인 필요]
  noteAdd: '메모 추가', // [확인 필요] AddRow(+ 아이콘)
  notePaid: '냈어요', // [확인 필요]
  notePaidDone: '냈어요', // 줄 표시 [확인 필요]
  notePaidLabel: (name: string) => `${name} 냈어요`, // 화면 읽기
  notePayQ: (amount: string) => `모은 금액에서 ${amount} 뺄까요?`, // [확인 필요] F3
  notePayAmountQ: '얼마를 냈어요?', // [확인 필요] 금액이 없는 메모
  notePaySub: '뺄게요', // [확인 필요]
  notePayKeep: '그대로 둘게요', // [확인 필요]
  notePaidToast: (name: string) => `${name}, 냈어요`, // [확인 필요]
  notePaidSubToast: (amount: string) => `모은 금액에서 ${amount} 뺐어요`, // [확인 필요]
  noteNameQ: '모은 금액을 어디에 쓸 거예요?', // W-14a 이름
  noteNamePlaceholder: '예: 예식장 잔금', // [확인 필요]
  noteAmountQ: '얼마쯤 들어요?', // [확인 필요] 예상 금액(선택)
  noteNoAmount: '금액 없이 입력할게요', // [확인 필요]
  noteTitleNew: '쓸 곳 메모 추가', // [확인 필요] 한 화면 머리 제목
  noteTitleEdit: '쓸 곳 메모 고치기', // [확인 필요]
  noteOptional: '입력하지 않아도 돼요', // [확인 필요]
  noteDateQ: '언제 내요?', // [확인 필요]
  noteNoDate: '날짜 없이 입력할게요', // [확인 필요]
  noteSave: '저장하기', // 2026-11-29 맨 아래 저장 주 버튼은 ‘저장하기’ 하나
  noteSaved: '메모를 저장했어요', // [확인 필요]
  noteDeleted: '메모를 지웠어요', // [확인 필요]
  noteDelete: '메모 지우기', // [확인 필요]
  noteDue: (date: string) => date,
  notBeforeToday: '오늘부터 고를 수 있어요', // [확인 필요]
  // W-20 수입 입력하기, W-20a
  moneyInQ: '얼마를 받았어요?',
  moneyInDate: '받은 날', // [확인 필요]
  moneyInFuture: '오늘이나 지난 날만 고를 수 있어요',
  /** 수입 종류 이름(W-20b 목록 줄 등 기록을 보일 때). 칩이 아니라 종류 이름이라 ‘work’는 두 칩을 아우르는 이름 그대로 [확인 필요] */
  moneyInKinds: {
    salary: '월 수입',
    bonus: '상여',
    family: '가족이 보태 줬어요',
    work: '프리랜스·부업',
    refund: '환급',
    etc: '그 밖',
  }, // [확인 필요]
  /**
   * W-20 칩(2026-11-29 사용자 결정 ‘칩 이름 한 가지만’): 예전 ‘프리랜스·부업’ 칩을 ‘프리랜스’ ‘부업’ 둘로, 둘 다 종류 work로 저장.
   * 고칠 때 work 기록은 ‘프리랜스’가 골라진 채로(어느 칩이었는지는 저장하지 않음) [확인 필요]
   */
  moneyInChips: [
    { key: 'salary', kind: 'salary', name: '월 수입' },
    { key: 'bonus', kind: 'bonus', name: '상여' },
    { key: 'family', kind: 'family', name: '가족이 보태 줬어요' },
    { key: 'freelance', kind: 'work', name: '프리랜스' },
    { key: 'side_job', kind: 'work', name: '부업' },
    { key: 'refund', kind: 'refund', name: '환급' },
    { key: 'etc', kind: 'etc', name: '그 밖' },
  ] as const satisfies readonly { key: string; kind: MoneyInKind; name: string }[],
  moneyInKindLabel: '어떤 입금이에요?', // 칩 묶음 이름
  moneyInDistributeQ: '저축·투자에 얼마씩 넣을까요?', // [확인 필요]
  moneyInLeft: (total: string, left: string) => `입금 ${total} 중 아직 안 넣은 ${left}`, // 2026-11-16 r6 (예전 “…중 남은 …”)
  moneyInOver: '입금보다 많이 넣을 수 없어요',
  moneyInPut: '넣기', // [확인 필요]
  /** W-20a 입력하기만(2026-11-16 R4-7: 수입 입력하기가 저금 나누기로만 끝났음) [확인 필요] */
  moneyInSkip: '저축·투자에 안 넣을게요',
  /** W-02 ‘수입’ 묶음(이번 달에 입력한 기록, 2026-11-16 R4-7) */
  moneyInRow: (date: string, kind: string) => `${date}, ${kind}`,
  moneyInNoSaving: '넣을 저축·투자가 없어요', // 2026-11-26 제목 한 줄
  moneyInLogged: '입금을 입력했어요',
  moneyInPutDone: (n: number, amount: string) => `저축·투자 ${n}개에 ${amount} 넣었어요`, // [확인 필요]
  amountOf: (name: string) => `${name} 금액`, // 화면 읽기
  wonUnit: '원',
  moneyInAll: '나머지 모두 넣기', // W-20a
  moneyInAllLabel: (name: string) => `${name}에 나머지 모두 넣기`, // 화면 읽기
  moneyInList: '입금 기록', // W-20b
  moneyInListEmpty: '아직 입력한 입금이 없어요',
  moneyInPutOf: (amount: string) => `저축·투자에 ${amount} 넣었어요`, // [확인 필요] W-20b 줄 보조
  moneyInRowMenu: (amount: string) => `${amount} 기록 메뉴`, // 화면 읽기
  moneyInEdit: '고치기',
  moneyInDelete: '지우기',
  moneyInDeleted: '입금 기록을 지웠어요',
  moneyInDeletedPut: '입금 기록과 저축·투자에 넣은 금액을 지웠어요', // 나눠 넣은 게 있을 때
  moneyInEdited: '입금 기록을 고쳤어요',
  moneyInEditBelow: '저축·투자에 넣은 금액보다 적게 고칠 수 없어요', // [확인 필요]
  moneyInEditSave: '저장하기', // 2026-11-29 맨 아래 저장 주 버튼은 ‘저장하기’ 하나
  noteOverdue: (date: string) => `${date}이 지났어요`, // W-14 안 낸 메모(날짜는 ‘…일’로 끝남)
  needPerMonthTogether: (amount: string, now?: string) =>
    `기한까지 둘이 매달 ${amount}이면 돼요${now && now !== amount ? `. 지금은 ${now}씩 모아요` : ''}`, // [확인 필요] 같이 계열 W-11d·W-10, 2026-11-16 R4-2
  // ── W-21 지난 달 모아보기(20 W-21, 2026-11-17) [모두 확인 필요] ──
  archiveTitle: '지난 달 모아보기',
  archiveResult: {
    all: '계획대로 됐어요',
    mixed: '확인을 마쳤어요',
    late: (n: number) => `확인할 항목 ${n}건`, // 2026-12-16 사용자 결정(홈 띠와 같은 말, 예전 ‘확인할 것 n개’)
  },
  archivePlanned: (amount: string) => `계획한 월 수입 ${amount}`, // 오른쪽 큰 숫자가 모은 금액이라 보조 줄에 계획 합
  archiveEmpty: '아직 지난 달 기록이 없어요',
  archiveEmptyPlan: '월 수입 계획 세우기', // [확인 필요] 2026-11-25 월급 계획이 없을 때 → W-01, 2026-11-26 아래 고정 주 버튼(‘빈 상태 A안’, W-02와 같은 말)
  /** 날짜 없는 사람: 줄 이름 “10월 3일 ~ 11월 1일”, 보조 “수입 2번” */
  archivePeriod: (start: string, end: string) => `${start} ~ ${end}`,
  archivePeriodCount: (n: number) => `입금 ${n}번`,
};

/** W-01e 이름 칩 code → 그 칩이 든 지출 묶음(2026-11-27). 칩이 아니면 null */
export function spendChipCategory(code: string): SpendCategory | null {
  for (const g of copy.spendChipGroups) if (g.chips.some((c) => c.code === code)) return g.category;
  return null;
}

/** W-01 지출 줄에는 추가 화면의 같은 이름 칩 그림을 쓴다. */
export function spendLineArt(name: string) {
  const trimmed = name.trim();
  for (const group of copy.spendChipGroups) {
    const chip = group.chips.find((item) => item.name === trimmed);
    if (chip) return spendArtKey(chip.code);
  }
  return undefined;
}
