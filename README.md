# 공부방 (lecture-player)

강의 듣기, 문제 풀기, 단어 외우기를 한곳에서 하는 웹페이지입니다.
이 레포에는 **프로그램만** 둡니다. 문제 데이터와 토큰은 올리지 않습니다.

- `index.html`, `style.css`, `app.js` : 웹페이지
- `fonts/` : Pretendard (SIL Open Font License)
- `tools/build_adm.py` : ADM 노트를 강의·문제·단어 데이터로 바꾸는 도구

## 데이터 (비공개 레포 lecture-data)
- `courses/과목.json` : 강의, 문제, 단어
- `notes/과목.md` : study-notes. 채점 뒤 끊어 읽기, 이야기, 기본 개념 탭으로 보입니다.
- `progress.json` : 진도, 북마크, 기록, 메모. 웹페이지가 자동으로 저장합니다.

## ADM 데이터 다시 만들기
    python tools/build_adm.py ../lecture-data/notes/ADM.md ../lecture-data/courses/ADM.json

강의 장면에는 FSC 형식에 더해 `table`(표)과 `box` 의 `mono`(줄 맞춘 그림)를 씁니다.

단축키는 화면에서 `?` 를 누르면 보입니다.
