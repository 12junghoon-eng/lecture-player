# 공부방 (lecture-player)

강의 듣기, 문제 풀기, 단어 외우기를 한곳에서 하는 웹페이지입니다.
이 레포에는 **프로그램만** 둡니다. 문제 데이터와 토큰은 올리지 않습니다.

- `index.html`, `style.css`, `app.js` : 웹페이지
- `fonts/` : Pretendard (SIL Open Font License)
- `lecture.js` : 강의 대본(.txt)을 강의 화면 데이터로 바꾸는 부분
- `prompts.js` : 설정에서 복사하는 프롬프트 4종 (문제집, 노트, 단어장, 강의 대본)
- `tools/build_lectures.js` : 대본 폴더를 과목 데이터에 넣는 도구
- `tools/build_adm.py` : ADM 노트를 강의·문제·단어 데이터로 바꾸는 도구

## 데이터 (비공개 레포 lecture-data)
- `courses/과목.json` : 강의, 문제, 단어
- `notes/과목.md` : study-notes. 채점 뒤 끊어 읽기, 이야기, 기본 개념 탭으로 보입니다.
- `progress.json` : 진도, 북마크, 기록, 메모. 웹페이지가 자동으로 저장합니다.

## 데이터 다시 만들기
`courses/FSC.json` 은 예전 `build.js` 로 만든 파일에 아래 두 단계를 더한 것입니다. `build.js` 로 다시 만들면 두 단계도 다시 돌려야 합니다.

    python tools/upgrade_fsc.py 원본FSC.json FSC.json ../lecture-data/notes/FSC.md      (선택지 원문, 영어 -> 해석)
    python tools/build_vocab.py FSC FSC.json 단어장.md                                   (품사, 형태, 원형, 빈도)

    python tools/build_adm.py ../lecture-data/notes/ADM.md ADM.json
    node tools/build_lectures.js ADM.json ../lecture-data/src/ADM      (직접 쓴 강의 대본)
    python tools/build_vocab.py ADM ADM.json ../lecture-data/notes/ADM.md

`build_vocab.py` 는 `pip install spacy` 와 `en_core_web_sm` 모델이 필요합니다.

강의 장면에는 FSC 형식에 더해 `table`(표)과 `box` 의 `mono`(줄 맞춘 그림)를 씁니다.

단축키는 화면에서 `?` 를 누르면 보입니다.
