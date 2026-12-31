// pairing 기능(파트너 합류). 밖으로 내보낼 것만 여기서 export.
export { P01JoinStart } from './pages/p-01-join-start';
export { P01CodeEntry } from './pages/p-01-code-entry';
export { JoinRoute, isJoinScreen } from './join-route';
// O-70(시작한 사람)이 합류 순간에 보여 주는 ‘연결됐어요’ 문구를 P-10과 같은 한 벌에서 쓴다(2026-12-11)
export { copy as pairingCopy } from './copy';
// O-70 ‘초대 미리보기’가 받은 초대(P-01)와 같은 카드를 그린다(2026-12-31)
export { InviteCard } from './invite-card';
