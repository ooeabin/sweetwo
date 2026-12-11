/**
 * 앱이 뜨기 전 첫 자리(`apps/mobile/index.html`의 `.hg-boot`)와 **똑같은 회색 바**.
 *
 * 2026-12-11 사용자 제보 “카카오로 로그인 눌렀는데 스켈레톤 깜빡임 생김”(이미 로그인 정보가 있어
 * 제공자가 바로 돌려보내는 빠른 길): 첫 자리 바 → 질문 화면 뼈대 → 약관처럼 **뼈대가 두 번 바뀌어**
 * 깜빡여 보였다. 앱을 통째로 다시 읽고 들어오는 길에서는 처음 보인 바를 **그대로 두고** 한 번만 바뀌어야 한다.
 *
 * - 스타일은 `index.html`의 `<style>`에 있다(`#root` 밖이라 React가 그려도 남아 있고,
 *   토큰 CSS가 아직 안 읽힌 첫 순간에도 보여야 해서 거기에 둔다). 모양을 고치면 두 곳을 같이 본다.
 * - `--on`은 다시 나타나는 페이드를 끈다(이미 보이고 있던 것이라서).
 * - 화면 밖(`aria-hidden`)이다: 로딩 자리는 제목을 갖지 않는다(제목이 있으면 ‘화면이 준비됐다’로 보인다).
 */
export function BootBars() {
  return (
    <div className="hg-boot hg-boot--on" aria-hidden="true">
      <i className="n" />
      <i className="t" />
      <div className="rows">
        <i className="f" />
        <i className="f" />
        <i className="f" />
        <i className="f" />
        <i className="f" />
      </div>
      <i className="b" />
    </div>
  );
}
