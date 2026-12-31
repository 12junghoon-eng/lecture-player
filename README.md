# 공부방 (lecture-player)

🎧 강의 듣기 · ✏️ 문제 풀기 · 🔤 단어 점검을 한 화면에서 하는 웹페이지입니다.
이 레포에는 **프로그램만** 둡니다. 문제 데이터와 토큰은 올리지 않습니다.

## 사용법
1. `index.html` 을 더블클릭해 Chrome 또는 Edge로 엽니다.
2. `lecture-data/courses` 폴더의 `FSC.json`, `ADM.json` 을 고릅니다. 한 번 열면 다음부터 자동으로 열립니다.

다른 PC나 휴대폰에서는 비공개 레포 `12junghoon-eng/lecture-data` 전용 토큰(Contents: Read and write)을 넣어 불러옵니다.
이때 북마크·진도·단어 기록은 `lecture-data/progress.json` 에 동기화됩니다.

## 비밀번호 잠금
기기마다 처음 한 번 토큰과 숫자 4자리를 넣으면, 다음부터 4자리만 입력합니다.
암호화한 토큰은 그 기기의 브라우저에만 저장되고 레포에는 올라가지 않습니다. 5번 틀리면 지워집니다.

## ADM 데이터 다시 만들기
    python tools/build_adm.py ADM_study-notes.md ADM.json

ADM은 강의 대본이 없어서 문제와 단어만 있습니다.
