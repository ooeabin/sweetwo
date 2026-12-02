# Sentences

문장별 줄바꿈(2026-12-02 사용자 결정). 가운데 정렬된 짧은 안내 문장이 “초대가 만료됐어요. 새 코드를 요청해 / 주세요”처럼 어절·문장 중간에서 끊기던 것을 고친다.

## 규칙

- 한 문장이 끝나면 다음 문장은 새 줄에서 시작: “초대가 만료됐어요.” / “새 코드를 요청해 주세요”.
- 한 문장 안에서는 어절을 깨지 않고(`word-break: keep-all`) 줄 길이를 고르게(`text-wrap: balance`). 너무 긴 낱말(주소·이메일)만 넘치지 않게 `overflow-wrap: break-word`.
- 문구 원문(copy.ts, spec)은 바꾸지 않는다. 그리는 쪽이 나눈다. 문구에 `\n`이나 `<br>`을 넣어 맞추지 않는다.

## 나누는 곳(core `splitSentences`)

- 마침표·물음표·느낌표 바로 뒤 공백이고, 그 뒤가 한글(여는 따옴표·괄호 + 한글 포함)일 때.
- 문장부호 앞이 한글이고(“…했어요.”) 뒤가 숫자일 때(“다 모았어요. 3,000,000원 남았어요”).
- 나누지 않음: 공백 없는 점(소수점 “3.5%”, 금액, 주소 “sweetwo.app”), 문장부호 앞이 숫자(“1. 첫째”, “버전 1.2. 다음”), 뒤가 영문(“끝났어요. A안”).
- 테스트: `packages/core/src/sentences.test.ts`.

## 컴포넌트

`<Sentences>{text}</Sentences>`(`packages/ui/src/components/Sentences.tsx`). 글자(string)만 나누고 다른 ReactNode는 그대로. 문장마다 블록 조각 `hg-sent`(`display: block`), 조각 사이에 공백 글자를 남겨 화면 읽기·복사·접근 이름은 원문 그대로.

## 쓰는 곳

| 어디 | 문장별 줄바꿈 | keep-all | balance |
| --- | --- | --- | --- |
| AuthLayout 제목·도움말·안내(A-01~A-08, CS-19) | 예 | 예 | 예 |
| QuestionLayout 가운데 배치(`center`) 제목·도움말(A-07 합류 불가, S-12h, 상태 화면) | 예 | 예 | 예 |
| QuestionLayout 왼쪽 질문(온보딩·합류 질문) | 아니오 | 예 | 아니오 |
| EmptyState 제목·설명 | 예 | 예 | 예 |
| 처리 중(`ProcessingState`) 제목·보조, 잠금 화면 제목·보조 | 예 | 예 | 예 |
| Toast 글(가운데 알약) | 아니오(한 줄에 들어가면 한 줄로) | 예 | 예 |
| 왼쪽 정렬 설명·본문(`hg-help`, `hg-q__help`, 대화상자·시트 본문, `hg-text`) | 아니오 | 예 | 아니오 |

규칙은 `bundle.css` 맨 아래 ‘문장 줄바꿈’ 한 묶음.
