/* 말로 쓰는 보고서 v3 — 앱 로직
 *   · 처음부터 진짜 표 서식(문서 종이)을 띄우고, 칸을 눌러 직접 수정 / 라벨 🎤로 칸별 음성 입력
 *   · 자유 발화(아무렇게나 말해도) 규칙 기반 분석·분류·문장 정리 (AI API 없음 · 0원)
 *   · v3: 녹음 중에는 표 셀을 건드리지 않고 미리보기만 → ‘말하기 끝 · 정리하기’를 누르면 딱 한 번 분석·반영
 *         Android Chrome의 누적 접두사·중복 finalized 문장은 겹침 제거·연속 중복 정리로 차단
 *   · 소속/성명 미리 세팅, 지난 기록(localStorage · 최대 50건)
 * 서버 없음 · 외부 요청 없음 · 외부 라이브러리 없음
 */
(function () {
  'use strict';

  var APP_NAME = '말로 쓰는 보고서';
  var STORE_URL = 'https://m.smartstore.naver.com/songstaystudio/products/13973444088';
  var STORAGE_KEY = 'malro-report.v1';
  var HISTORY_KEY = 'malro-report.history.v1';
  var HISTORY_MAX = 50;
  var COLS = [9000, 12500, 7500, 13233];

  /* =========================================================================
     양식 정의 (3종)
     ========================================================================= */
  var FORMS = [
    {
      id: 'meeting', tab: '회의록', title: '회 의 록', titlePlain: '회의록', fileBase: '회의록',
      sections: { 0: '회의 개요', 4: '논의 및 결정 사항' },
      speechHint: '이렇게 말해 보세요 — “오늘 오후 3시에 본관 3층 회의실에서 김민수 위원장, 박지영 부위원장, 이철호 총무랑 모여서 내년 사업 계획을 논의했어요. 예산 증액 건은 자료를 보완한 뒤 서면 결의로 확정하기로 결정했습니다.”',
      pastePlaceholder: '아무렇게나 받아쓴 글을 그대로 붙여넣으세요. 예) 오늘 오후 3시에 본관 3층 회의실에서 김민수 위원장, 박지영 부위원장, 이철호 총무랑 모여서 내년 사업 계획을 논의했어요. 예산 증액 건은 자료를 보완한 뒤 서면 결의로 확정하기로 결정했습니다.',
      fields: [
        { key: 'name', label: '회의명', long: false, ph: '예) 12월 정기 운영위원회의', keys: ['회의명', '회의 이름', '회의 제목'] },
        { key: 'datetime', label: '일시', long: false, type: 'date', ph: '예) 2026년 12월 26일(토) 15:00', keys: ['일시', '회의 일시', '날짜와 시간', '날짜 및 시간'] },
        { key: 'place', label: '장소', long: false, ph: '예) 본관 3층 회의실', keys: ['장소', '회의 장소'] },
        { key: 'attendees', label: '참석자', long: false, ph: '예) 김민수 위원장, 박지영 부위원장', keys: ['참석자', '참석 인원', '참석자 명단'] },
        { key: 'agenda', label: '안건', long: true, ph: '예) 1. 2026년 사업 결산(안)\n2. 2027년 사업 계획(안)', keys: ['안건', '회의 안건', '안건명'] },
        { key: 'discussion', label: '논의 내용', long: true, ph: '예) 결산안을 항목별로 검토하였으며 …', keys: ['논의 내용', '논의 사항', '논의한 내용', '토의 내용', '토론 내용'] },
        { key: 'decisions', label: '결정 사항', long: true, ph: '예) 1. 결산안은 서면 결의로 확정한다.', keys: ['결정 사항', '결정사항', '결정한 사항', '의결 사항', '결정 내용', '결정된 내용'] },
        { key: 'actions', label: '향후 조치/담당', long: true, ph: '예) 이철호 총무: 증빙 자료 보완 제출(~2027. 1. 9.)', keys: ['향후 조치', '향후조치', '향후 조치 사항', '후속 조치', '후속조치', '조치 사항', '담당자'] }
      ],
      layout: [
        [{ label: '회의명', key: 'name', span: 3 }],
        [{ label: '일시', key: 'datetime' }, { label: '장소', key: 'place' }],
        [{ label: '참석자', key: 'attendees', span: 3 }],
        [{ label: '안건', key: 'agenda', span: 3 }],
        [{ label: '논의 내용', key: 'discussion', span: 3 }],
        [{ label: '결정 사항', key: 'decisions', span: 3 }],
        [{ label: '향후 조치/담당', key: 'actions', span: 3 }]
      ],
      sample: {
        name: '12월 정기 운영위원회의',
        datetime: '2026년 12월 26일(토) 15:00~16:20',
        place: '본관 3층 회의실',
        attendees: '김민수 위원장, 박지영 부위원장, 이철호 총무, 최수진 위원 (4명)',
        agenda: '1. 2026년 사업 결산(안)\n2. 2027년 사업 계획(안)\n3. 기타 안건',
        discussion: '2026년 사업 결산안에 대해 수입·지출 내역을 항목별로 검토하였으며, 예비비 집행 내역에 대한 증빙 자료를 보완하기로 하였다. 2027년 사업 계획안은 상반기 프로그램을 축소하고 하반기에 집중 운영하는 방향으로 수정·보완하기로 하였다.',
        decisions: '1. 2026년 사업 결산(안)은 증빙 보완 후 서면 결의로 확정한다.\n2. 2027년 사업 계획(안)은 수정안을 다음 회의에 다시 상정한다.',
        actions: '총무(이철호): 결산 증빙 자료 보완 제출(~2027.1.9.)\n부위원장(박지영): 2027년 사업 계획 수정안 작성(~2027.1.16.)'
      }
    },
    {
      id: 'trip', tab: '출장보고서', title: '출 장 보 고 서', titlePlain: '출장보고서', fileBase: '출장보고서',
      sections: { 0: '출장 개요', 3: '활동 및 결과' },
      speechHint: '이렇게 말해 보세요 — “어제 서울 강남구 코엑스로 AI 교육 박람회 참관 출장 다녀왔습니다. 교육팀 홍길동입니다. 오전 10시부터 오후 4시까지 부스 둘러보고 담당자들과 상담했어요. 도입 후보 도구 3종을 비교해 왔고, 다음 주에 내부 시연회를 열 예정입니다.”',
      pastePlaceholder: '아무렇게나 받아쓴 글을 그대로 붙여넣으세요. 예) 어제 서울 강남구 코엑스로 AI 교육 박람회 참관 출장 다녀왔습니다. 오전 10시부터 오후 4시까지 부스 둘러보고 담당자들과 상담했어요. 도입 후보 도구 3종을 비교해 왔고, 다음 주에 내부 시연회를 열 예정입니다.',
      fields: [
        { key: 'who', label: '소속/성명', long: false, ph: '예) 교육지원팀 홍길동', keys: ['소속과 성명', '소속 및 성명', '소속/성명', '소속·성명', '소속과 이름', '소속', '성명', '이름', '작성자'] },
        { key: 'period', label: '출장 기간', long: false, type: 'date', ph: '예) 2026년 12월 17일(목) ~ 12월 18일(금) (1박 2일)', keys: ['출장 기간', '출장기간', '출장 일정', '출장 날짜'] },
        { key: 'place', label: '출장지', long: false, ph: '예) 서울 강남구 코엑스', keys: ['출장지', '출장 장소', '방문지', '방문한 곳', '출장 지역'] },
        { key: 'purpose', label: '출장 목적', long: true, ph: '예) AI 교육 박람회 참관', keys: ['출장 목적', '출장목적'] },
        { key: 'activities', label: '주요 활동 내용', long: true, ph: '예) 1. 부스 견학 및 담당자 상담\n2. 도입 후보 도구 비교', keys: ['주요 활동 내용', '주요 활동', '활동 내용', '활동 사항', '수행 내용', '주요 내용'] },
        { key: 'results', label: '결과 및 성과', long: true, ph: '예) 도입 후보 도구 3종 비교, 시연 후보 선정', keys: ['결과 및 성과', '결과와 성과', '결과·성과', '얻은 점', '배운 점'] },
        { key: 'follow', label: '후속 조치', long: true, ph: '예) 다음 주 내부 시연회 개최 예정', keys: ['후속 조치', '후속조치', '후속 계획', '향후 조치', '향후 계획', '조치 사항'] }
      ],
      layout: [
        [{ label: '소속/성명', key: 'who', span: 3 }],
        [{ label: '출장 기간', key: 'period' }, { label: '출장지', key: 'place' }],
        [{ label: '출장 목적', key: 'purpose', span: 3 }],
        [{ label: '주요 활동 내용', key: 'activities', span: 3 }],
        [{ label: '결과 및 성과', key: 'results', span: 3 }],
        [{ label: '후속 조치', key: 'follow', span: 3 }]
      ],
      sample: {
        who: '교육지원팀 홍길동',
        period: '2026년 12월 17일(목) ~ 2026년 12월 18일(금) (1박 2일)',
        place: '서울특별시 중구 한국교원단체총연합회 연수원',
        purpose: '2026년 하반기 교육정보화 담당자 직무연수 참석 및 우수 사례 벤치마킹',
        activities: '12월 17일(목): AI 기반 교수학습 자료 제작 실습 6시간\n12월 18일(금): 디지털 시민성 교육 운영 사례 발표 및 분임 토의 참석',
        results: '우리 기관에 적용 가능한 AI 활용 수업 자료 제작 절차를 익혔으며, 타 기관의 우수 운영 사례 3건을 확보하여 내년도 연수 계획 수립에 활용할 수 있게 되었다.',
        follow: '2027년 1월 중 전 직원 대상 연수 결과 보고회 개최(교육지원팀 주관) 및 AI 활용 자료 제작 매뉴얼 배포'
      }
    },
    {
      id: 'daily', tab: '업무일지', title: '업 무 일 지', titlePlain: '업무일지', fileBase: '업무일지',
      sections: { 0: '업무 개요', 1: '금일 업무 내용', 4: '향후 계획 및 특이 사항' },
      speechHint: '이렇게 말해 보세요 — “오늘 교수학습지원팀 김철수입니다. 오전에는 기안문 작성을 끝냈고, 오후에 예산안 검토는 아직 진행 중이라 자료 부족 이슈가 있어요. 내일은 최종 보고서를 제출할 계획이고, 복합기 토너 교체가 필요합니다.”',
      pastePlaceholder: '아무렇게나 받아쓴 글을 그대로 붙여넣으세요. 예) 오늘 교수학습지원팀 김철수입니다. 오전에는 기안문 작성을 끝냈고, 오후에 예산안 검토는 아직 진행 중이라 자료 부족 이슈가 있어요. 내일은 최종 보고서를 제출할 계획이고, 복합기 토너 교체가 필요합니다.',
      fields: [
        { key: 'date', label: '작성일', long: false, type: 'date', ph: '예) 2026년 12월 26일(토)', keys: ['작성일', '작성 날짜', '작성일자', '오늘 날짜', '일자'] },
        { key: 'who', label: '소속/성명', long: false, ph: '예) 교수학습지원팀 김철수', keys: ['소속과 성명', '소속 및 성명', '소속/성명', '소속·성명', '소속과 이름', '소속', '성명', '이름', '작성자'] },
        { key: 'today', label: '금일 주요 업무', long: true, ph: '예) 1. 2026년 교육사업 결산 자료 정리\n2. 2027년 사업계획(안) 초안 작성', keys: ['금일 주요 업무', '금일 주요업무', '오늘 주요 업무', '오늘 주요업무', '오늘 한 업무', '오늘 업무', '금일 업무', '주요 업무', '한 일'] },
        { key: 'done', label: '완료 사항', long: true, ph: '예) 결산 자료 정리 완료(증빙 12건 확인)', keys: ['완료 사항', '완료사항', '완료한 사항', '완료한 일', '마친 일'] },
        { key: 'issue', label: '진행 중/이슈', long: true, ph: '예) 사업계획(안) 초안 작성 중(70%), 예산 미확정으로 일정 조정 어려움', keys: ['진행 중인 일', '진행 중 사항', '진행 중인 사항', '진행 상황', '진행 중', '이슈', '문제점', '진행중'] },
        { key: 'tomorrow', label: '내일 계획', long: true, ph: '예) 사업계획(안) 초안 마무리 및 팀장 검토 요청', keys: ['내일 계획', '내일 할 일', '내일 일정', '내일 업무', '향후 계획'] },
        { key: 'notes', label: '특이/건의 사항', long: true, ph: '예) 부서 간 공유 자료는 공동 폴더에 통일해 올려 주시기를 건의함', keys: ['특이 사항 및 건의 사항', '특이 및 건의 사항', '특이·건의 사항', '특이 사항', '특이사항', '건의 사항', '건의사항', '비고', '메모'] }
      ],
      layout: [
        [{ label: '작성일', key: 'date' }, { label: '소속/성명', key: 'who' }],
        [{ label: '금일 주요 업무', key: 'today', span: 3 }],
        [{ label: '완료 사항', key: 'done', span: 3 }],
        [{ label: '진행 중/이슈', key: 'issue', span: 3 }],
        [{ label: '내일 계획', key: 'tomorrow', span: 3 }],
        [{ label: '특이/건의 사항', key: 'notes', span: 3 }]
      ],
      sample: {
        date: '2026년 12월 26일(토)',
        who: '교육지원팀 홍길동',
        today: '1. 2026년 교육사업 결산 자료 정리\n2. 2027년 연간 사업계획(안) 초안 작성\n3. 민원 접수 5건 처리',
        done: '2026년 교육사업 결산 자료 정리 완료(증빙 12건 확인), 민원 5건 중 4건 처리 완료',
        issue: '2027년 연간 사업계획(안) 초안 작성 중(약 70% 진행). 예산 배정 규모가 확정되지 않아 세부 일정 조정이 어려운 상황임.',
        tomorrow: '사업계획(안) 초안 마무리 및 팀장 검토 요청, 미처리 민원 1건 추가 확인',
        notes: '부서 간 공유가 필요한 자료는 클라우드 공동 폴더에 통일하여 올려 주시기를 건의함.'
      }
    }
  ];

  var SPEECH_ERRORS = {
    'not-allowed': '마이크 사용이 허락되지 않았어요. 주소창 옆의 마이크 권한을 ‘허용’으로 바꿔 주세요.',
    'service-not-allowed': '이 브라우저에서 음성 인식 서비스가 막혀 있어요. 받아쓰기 붙여넣기를 이용해 주세요.',
    'no-speech': '소리가 잘 들리지 않았어요. 마이크 가까이에서 다시 말씀해 주세요.',
    'audio-capture': '마이크를 찾지 못했어요. 마이크가 연결돼 있는지 확인해 주세요.',
    'network': '음성 인식 서버에 연결하지 못했어요. 인터넷 연결을 확인하거나 받아쓰기 붙여넣기를 이용해 주세요.',
    'language-not-supported': '이 기기에서는 한국어 음성 인식을 지원하지 않아요. 받아쓰기 붙여넣기를 이용해 주세요.',
    'aborted': '음성 인식을 멈췄어요.',
    'start-failed': '음성 인식을 시작하지 못했어요. 잠시 뒤 다시 눌러 주세요.'
  };

  /* =========================================================================
     상태
     ========================================================================= */
  var SR = window.SpeechRecognition || window.webkitSpeechRecognition;
  var speechSupported = !!SR;

  var state = { tab: 'meeting', formId: FORMS[0].id, values: {}, settings: { org: '', name: '' } };
  FORMS.forEach(function (f) { state.values[f.id] = {}; });

  var voice = { mode: null, fieldKey: null, rec: null, want: false, stopPending: false, restarts: 0, transcript: '', interim: '', fieldFirst: false, filledAll: [], stopTimer: null, error: null };
  var saveTimer = null;
  var history = [];
  var historyFilter = 'all';

  /* =========================================================================
     DOM
     ========================================================================= */
  var $ = function (id) { return document.getElementById(id); };
  var voiceCard, bigMic, bigMicText, voiceStatus, voiceHint, liveText, resultBar, resultChips, resultRaw, unsupportedNotice, pasteBox, pasteText, distributeBtn;
  var downloadBtn, openPreviewBtn, previewModal, previewSheet, printArea, modalBody, printBtn;
  var historyModal, historyList, historyEmpty, historyCountPill;
  var toast;

  /* =========================================================================
     공통 유틸
     ========================================================================= */
  function getForm(id) {
    for (var i = 0; i < FORMS.length; i++) if (FORMS[i].id === id) return FORMS[i];
    return null;
  }
  function currentForm() { return getForm(state.formId) || FORMS[0]; }
  function fieldByKey(form, key) {
    for (var i = 0; i < form.fields.length; i++) if (form.fields[i].key === key) return form.fields[i];
    return null;
  }
  function inputEl(formId, key) { return document.getElementById('f-' + formId + '-' + key); }
  function escHtml(s) {
    return String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  }
  function dateStamp(d) {
    var m = d.getMonth() + 1, day = d.getDate();
    return d.getFullYear() + '-' + (m < 10 ? '0' + m : m) + '-' + (day < 10 ? '0' + day : day);
  }
  var toastTimer = null;
  function showToast(msg) {
    toast.textContent = msg;
    toast.hidden = false;
    clearTimeout(toastTimer);
    toastTimer = setTimeout(function () { toast.hidden = true; }, 2800);
  }

  /* =========================================================================
     한국어 날짜 · 보고서 문체 도구 (규칙 기반 · AI 없음)
     ========================================================================= */
  var WEEK_KO = ['일', '월', '화', '수', '목', '금', '토'];
  var REL_OFF = { '오늘': 0, '금일': 0, '어제': -1, '작일': -1, '그제': -2, '그저께': -2, '내일': 1, '명일': 1, '모레': 2 };
  var WEEK_IDX = { '월': 0, '화': 1, '수': 2, '목': 3, '금': 4, '토': 5, '일': 6 };

  function pad2(n) { return (n < 10 ? '0' : '') + n; }
  function kStamp(d) { return d.getFullYear() + '년 ' + (d.getMonth() + 1) + '월 ' + d.getDate() + '일(' + WEEK_KO[d.getDay()] + ')'; }
  function addDays(now, n) { return new Date(now.getFullYear(), now.getMonth(), now.getDate() + n); }
  function dateOfWeek(now, weekWord, wd) {
    var cur = now.getDay();
    var curMon = (cur === 0 ? 6 : cur - 1);
    var base = addDays(now, -curMon + WEEK_IDX[wd]);
    var shift = weekWord === '지난' ? -7 : weekWord === '다음' ? 7 : 0;
    return addDays(base, shift);
  }

  // 문장 안의 모든 날짜 표현(절대·요일·상대)을 찾는다
  function scanDates(str, now) {
    var s = String(str || ''); now = now || new Date();
    var found = [];
    function overlap(a, b) { return a.start < b.end && b.start < a.end; }
    function addIfFree(t) { for (var i = 0; i < found.length; i++) if (overlap(found[i], t)) return; found.push(t); }
    var m, re;
    re = /(\d{4})\s*년\s*(\d{1,2})\s*월\s*(\d{1,2})\s*일/g;
    while ((m = re.exec(s))) addIfFree({ start: m.index, end: m.index + m[0].length, date: new Date(+m[1], +m[2] - 1, +m[3]) });
    re = /(\d{1,2})\s*월\s*(\d{1,2})\s*일/g;
    while ((m = re.exec(s))) addIfFree({ start: m.index, end: m.index + m[0].length, date: new Date(now.getFullYear(), +m[1] - 1, +m[2]) });
    re = /(?:(다음|이번|지난|차주|금주)\s*주\s*)?(월|화|수|목|금|토|일)\s*요일/g;
    while ((m = re.exec(s))) {
      var wk = m[1] === '차주' ? '다음' : m[1] === '금주' ? '이번' : (m[1] || '이번');
      addIfFree({ start: m.index, end: m.index + m[0].length, date: dateOfWeek(now, wk, m[2]) });
    }
    re = /(오늘|금일|어제|작일|그제|그저께|내일|명일|모레)/g;
    while ((m = re.exec(s))) addIfFree({ start: m.index, end: m.index + m[0].length, date: addDays(now, REL_OFF[m[1]]) });
    found.sort(function (a, b) { return a.start - b.start; });
    return found;
  }

  // 한 문장에 날짜 표현이 두 개 이상(어제 가서 오늘 왔어 / 월요일에 가서 수요일에 왔어 / 어제부터 오늘까지 …)이면 기간으로 계산
  function findDateSpan(sentence, now) {
    var toks = scanDates(sentence, now);
    if (toks.length < 2) return null;
    var a = toks[0].date, b = toks[toks.length - 1].date;
    var A = new Date(a.getFullYear(), a.getMonth(), a.getDate());
    var B = new Date(b.getFullYear(), b.getMonth(), b.getDate());
    var days = Math.round((B - A) / 86400000);
    if (days < 0) return null;
    if (days === 0) return { display: kStamp(A) + ' (당일)', days: 0, start: A, end: B };
    return { display: kStamp(A) + ' ~ ' + kStamp(B) + ' (' + days + '박 ' + (days + 1) + '일)', days: days, start: A, end: B };
  }

  function normAp(ap) {
    if (!ap) return null;
    if (/오전|아침/.test(ap)) return 'am';
    if (/오후|점심|저녁|밤|낮/.test(ap)) return 'pm';
    return null;
  }
  function to24(ap, h, mi) {
    h = parseInt(h, 10); mi = mi ? parseInt(mi, 10) : 0;
    var a = normAp(ap);
    if (isNaN(h) || h > 24) return null;
    if (a === 'am' && h === 12) h = 0;
    else if (a === 'pm' && h < 12) h += 12;
    return pad2(h) + ':' + pad2(isNaN(mi) ? 0 : mi);
  }

  // 한 조각에서 날짜·시간·시간대를 뽑고, 그 표현은 글에서 지운다.
  function extractTemporal(clause, now, opts) {
    now = now || new Date();
    opts = opts || {};
    var out = { rest: '', date: null, dateDisp: null, span: null, range: null, time: null, rel: null, deadline: false, now: now };
    var s = String(clause || '');
    function dl(str, idx) { return !opts.span && /^\s*까지/.test(str.slice(idx)); }

    // 1) 날짜 범위: 12월 17일부터 18일까지 / 12월 17일~18일
    s = s.replace(/(?:(\d{4})\s*년\s*)?(\d{1,2})\s*월\s*(\d{1,2})\s*일\s*(?:부터|~|-)\s*(?:(\d{1,2})\s*월\s*)?(\d{1,2})\s*일(?:\s*까지)?/, function (m, y, m1, d1, m2, d2) {
      var yy = parseInt(y || now.getFullYear(), 10);
      var dt1 = new Date(yy, parseInt(m1, 10) - 1, parseInt(d1, 10));
      var endM = m2 ? parseInt(m2, 10) : parseInt(m1, 10);
      var dt2 = new Date(dt1.getFullYear(), endM - 1, parseInt(d2, 10));
      if (dt2 < dt1) dt2 = new Date(dt1.getFullYear() + 1, endM - 1, parseInt(d2, 10));
      var n = Math.round((dt2 - dt1) / 86400000);
      out.span = n <= 0 ? kStamp(dt1) + ' (당일)' : kStamp(dt1) + ' ~ ' + kStamp(dt2) + ' (' + n + '박 ' + (n + 1) + '일)';
      out.date = dt1; out.dateDisp = kStamp(dt1);
      return ' ';
    });

    // 2) 시간 범위: 오전 10시부터 오후 4시까지
    s = s.replace(/(오전|오후|아침|점심|저녁|밤|낮)?\s*(\d{1,2})\s*시(?!간)(?:\s*(\d{1,2})\s*분)?\s*(?:부터|에서|~|-|–)\s*(오전|오후|아침|점심|저녁|밤|낮)?\s*(\d{1,2})\s*시(?!간)(?:\s*(\d{1,2})\s*분)?\s*(?:까지)?/g, function (m, ap1, h1, mi1, ap2, h2, mi2) {
      var a1 = ap1, a2 = ap2;
      if (!a1 && !a2) { /* 그대로 */ }
      else if (!a2) a2 = a1;
      else if (!a1) a1 = a2;
      var t1 = to24(a1, h1, mi1), t2 = to24(a2, h2, mi2);
      if (!ap1 && !ap2 && parseInt(h2, 10) < parseInt(h1, 10)) t2 = to24('오후', h2, mi2);
      if (t1 && t2) out.range = t1 + '~' + t2;
      return ' ';
    });

    // 3) 절대 날짜: 2026년 12월 26일(토) 15:00 / 12월 26일 오후 3시
    s = s.replace(/(?:(\d{4})\s*년\s*)?(\d{1,2})\s*월\s*(\d{1,2})\s*일(?:\s*\(?([월화수목금토일])(?:요일)?\)?)?(?:\s*(오전|오후|아침|점심|저녁|밤|낮)?\s*(\d{1,2})\s*시(?!간)(?:\s*(\d{1,2})\s*분)?|\s*(\d{1,2}):(\d{2}))?/g, function (m, y, mo, d, wd, ap, h, mi, hh, mm, offset, str) {
      if (dl(str, offset + m.length)) { out.deadline = true; return m; }
      var yy = parseInt(y || now.getFullYear(), 10);
      var dt = new Date(yy, parseInt(mo, 10) - 1, parseInt(d, 10));
      if (!out.date) { out.date = dt; out.dateDisp = kStamp(dt); out.rel = 'abs'; }
      if (h) { var t = to24(ap, h, mi); if (t && !out.time) out.time = t; }
      else if (hh) { if (!out.time) out.time = pad2(hh) + ':' + mm; }
      return ' ';
    });

    // 4) 요일: 다음 주 금요일
    s = s.replace(/(다음|이번|지난|차주|금주)\s*주\s*(월|화|수|목|금|토|일)\s*요일(?:에는|에|은|는|에도)?(?:\s*(오전|오후|아침|점심|저녁|밤)?\s*(\d{1,2})\s*시(?!간)(?:\s*(\d{1,2})\s*분)?)?/g, function (m, wk, wd, ap, h, mi, offset, str) {
      if (dl(str, offset + m.length)) { out.deadline = true; return m; }
      var w = wk === '차주' ? '다음' : wk === '금주' ? '이번' : wk;
      var dt = dateOfWeek(now, w, wd);
      if (!out.date) { out.date = dt; out.dateDisp = kStamp(dt); out.rel = w; }
      if (h) { var t = to24(ap, h, mi); if (t && !out.time) out.time = t; }
      return ' ';
    });
    // 4b) 요일만: 월요일 / 수요일에 (이번 주 기준)
    s = s.replace(/(^|[\s,(·])(월|화|수|목|금|토|일)\s*요일(?:에는|에|은|는|에도)?(?:\s*(오전|오후|아침|점심|저녁|밤)?\s*(\d{1,2})\s*시(?!간)(?:\s*(\d{1,2})\s*분)?)?/g, function (m, pre, wd, ap, h, mi, offset, str) {
      if (dl(str, offset + m.length)) { out.deadline = true; return m; }
      if (!out.date) { var dt = dateOfWeek(now, '이번', wd); out.date = dt; out.dateDisp = kStamp(dt); out.rel = 'wd'; }
      if (h) { var t = to24(ap, h, mi); if (t && !out.time) out.time = t; }
      return pre;
    });

    // 5) 상대 날짜: 오늘·어제·내일 (+ 시간)
    s = s.replace(/(오늘|금일|어제|작일|그제|그저께|내일|명일|모레)(?:\s*(오전|오후|아침|점심|저녁|밤)?\s*(\d{1,2})\s*시(?!간)(?:\s*(\d{1,2})\s*분)?)?/g, function (m, dw, ap, h, mi, offset, str) {
      if (dl(str, offset + m.length)) { out.deadline = true; return m; }
      var dt = addDays(now, REL_OFF[dw]);
      if (!out.date) { out.date = dt; out.dateDisp = kStamp(dt); out.rel = dw; }
      if (h) { var t = to24(ap, h, mi); if (t && !out.time) out.time = t; }
      return ' ';
    });

    // 6) 시간만: 오후 3시 / 15:00
    s = s.replace(/(^|[\s,(·])(오전|오후|아침|점심|저녁|밤)?\s?(\d{1,2})\s*시(?!간)(?:\s*(\d{1,2})\s*분)?/g, function (m, pre, ap, h, mi, offset, str) {
      if (dl(str, offset + m.length) || /^\s*부터/.test(str.slice(offset + m.length))) return m;
      var t = to24(ap, h, mi);
      if (t && !out.time) out.time = t;
      return pre;
    });
    s = s.replace(/(^|[\s,(·])(\d{1,2}):(\d{2})/g, function (m, pre, hh, mm, offset, str) {
      if (dl(str, offset + m.length) || /^\s*부터/.test(str.slice(offset + m.length))) return m;
      if (!out.time) out.time = pad2(hh) + ':' + mm;
      return pre;
    });

    out.rest = s.replace(/\s+/g, ' ').trim();
    return out;
  }

  function temporalDisplay(tm) {
    if (!tm) return '';
    var now = tm.now || new Date();
    if (tm.span) return tm.span + (tm.range ? ' ' + tm.range : '');
    if (tm.dateDisp) {
      if (tm.range) return tm.dateDisp + ' ' + tm.range;
      if (tm.time) return tm.dateDisp + ' ' + tm.time;
      return tm.dateDisp;
    }
    if (tm.range) return kStamp(now) + ' ' + tm.range;
    if (tm.time) return kStamp(now) + ' ' + tm.time;
    return '';
  }

  /* ---------------- 장소 ---------------- */
  var PLACE_WORD_RE = /(?:회의실|대회의실|소회의실|강당|대강당|교실|강의실|세미나실|실험실|사무실|교무실|행정실|연수원|연수장|박람회장|컨벤션센터|컨벤션|문화센터|체육관|도서관|회관|호텔|코엑스|청사|교육청|연구원|센터|학교|본관|별관|신관|구관|회의장|강의장|스튜디오|홀|[가-힣]{2,4}실)$/;
  var PLACE_BAD_RE = /^(?:사실|현실|확실|진실|가설|결실|시설|공실|분실|회식|장식|인식|중식|석식)$/;
  var PLACE_MOD_RE = /^(?:서울|부산|대구|인천|광주|대전|울산|세종|제주|경기|강원|충북|충남|전북|전남|경북|경남|[가-힣]{2,4}(?:특별시|광역시|시|도)|[가-힣]{2,4}(?:구|군|읍|면|동)|[가-힣]{2,4}(?:로|길)|[가-힣0-9]{1,4}층|지하\s?\d+층|\d+호(?:관)?|제?\s?\d+\s?관|본관|별관|신관|구관|[A-Z]{2,}|[가-힣]{1,4}빌딩)$/;

  function extractPlace(clause) {
    var s = String(clause || '');
    var tokens = s.split(/\s+/);
    for (var i = tokens.length - 1; i >= 0; i--) {
      var rawTok = tokens[i].replace(/^[,·]+|[,·]+$/g, '');
      var m = rawTok.match(/^(.+?)(에서|으로|로|에|까지)(?:의)?$/);
      if (!m) continue;
      var bare = m[1].replace(/^[,·]+/, '');
      if (bare.length < 2 || PLACE_BAD_RE.test(bare) || !PLACE_WORD_RE.test(bare)) continue;
      var start = i;
      while (start > 0) {
        var prev = tokens[start - 1].replace(/[,·]/g, '');
        if (!prev || !PLACE_MOD_RE.test(prev)) break;
        start--;
      }
      var before = tokens.slice(start, i).map(function (t) { return t.replace(/[,·]/g, ''); }).filter(Boolean);
      var phrase = before.concat([bare]).join(' ').trim();
      var restTokens = tokens.slice(0, start).concat(tokens.slice(i + 1));
      return { place: phrase, rest: restTokens.join(' ') };
    }
    return null;
  }

  /* ---------------- 사람(참석자·담당자) ---------------- */
  var TITLES = ['부위원장', '위원장', '부회장', '회장', '부팀장', '팀장', '총무', '간사', '과장', '부장', '차장', '대리', '주무관', '사무관', '서기관', '교장', '교감', '장학사', '장학관', '선생님', '교사', '부원장', '원장', '대표', '소장', '처장', '국장', '계장', '주임', '팀원', '위원', '담당관', '담당자', '코디네이터', '매니저', '실장', '본부장', '센터장', '연구관'];
  var TITLE_ALT = TITLES.slice().sort(function (a, b) { return b.length - a.length; }).join('|');
  var TITLE_RE = new RegExp('([가-힣]{2,4}?)\\s*(' + TITLE_ALT + ')(?:님|씨)?(?=[\\s,.;:!?)]|$|이랑|랑|하고|과|와|은|는|이|가|께|도|부터|까지|의|에게|한테|입니다|이에요|예요)', 'g');
  var NAME_NIM_RE = /([가-힣]{2,3})(?:님|씨)(?=[\s,.;:!?)]|$|은|는|이|가|이랑|랑|하고|과|와|께|도|부터|까지|의|에게|한테)/g;
  var NAME_BAD = /^(?:그|이|저|본|해당|각|우리|저희|모든|다음|이번|지난|오늘|어제|내일|회의|모임|행사|사업|예산|자료|증빙|기안|보고|검토|결정|진행|완료|작성|제출|준비|상담|부스|참석|안건|논의|결과|성과|목적|기간|장소|일시|시간|출장|회의록|위원회|운영|정기|임시|내년|올해|작년|금년|그리고|그래서|그런데|그러면|또한|또는|및|여러|모두)$/;

  function extractPeople(sentence) {
    var s = String(sentence || '');
    var found = [];
    var m, re;
    re = new RegExp(TITLE_RE.source, 'g');
    while ((m = re.exec(s))) {
      var name = m[1], title = m[2];
      if (NAME_BAD.test(name)) continue;
      found.push({ start: m.index, end: m.index + m[0].length, name: name, title: title, display: name + ' ' + title, raw: m[0].replace(/(?:님|씨)$/, '') });
    }
    re = new RegExp(NAME_NIM_RE.source, 'g');
    while ((m = re.exec(s))) {
      var nm = m[1];
      if (NAME_BAD.test(nm) || TITLES.indexOf(nm) >= 0) continue;
      var st = m.index, en = m.index + m[0].length;
      var dup = false;
      for (var i = 0; i < found.length; i++) if (found[i].start < en && st < found[i].end) { dup = true; break; }
      if (dup) continue;
      found.push({ start: st, end: en, name: nm, title: '', display: nm, raw: m[0].replace(/(?:님|씨)$/, '') });
    }
    found.sort(function (a, b) { return a.start - b.start; });
    return found;
  }

  function removePeople(c, ppl) {
    var s = String(c || '');
    ppl.forEach(function (p) {
      var name = p.name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      var title = p.title ? ('\\s*' + p.title) : '';
      var re = new RegExp(name + title + '\\s*(?:님|씨)?\\s*(?:이랑|랑|하고|과|와|께서|께|에게|한테|은|는|이|가|도|부터|까지)?', 'g');
      s = s.replace(re, ' ');
    });
    return s.replace(/\s+/g, ' ').replace(/^[\s,·]+/, '').trim();
  }

  /* ---------------- 소속/성명 (자기소개) ---------------- */
  var WHO_RE = /^(?:저는|저|제가|저희|오늘은|오늘|금일)?\s*([가-힣A-Za-z0-9]{1,12}(?:팀|부|과|실|처|국|청|센터|학교|지원단|위원회))\s+([가-힣]{2,3})\s*(?:입니다|이에요|예요|이구요|이고요|이고|입니다만|인데요|랍니다|이라고\s*합니다|라고\s*합니다)$/;

  function extractWho(clause) {
    var s = String(clause || '').trim().replace(/[\s.!?]+$/, '');
    var m = s.match(WHO_RE);
    if (m && !NAME_BAD.test(m[2])) return { who: m[1] + ' ' + m[2], rest: '' };
    var m2 = s.match(/^(?:저는|저|제가)\s*([가-힣A-Za-z0-9]{1,12}(?:팀|부|과|실|처|국|청|센터))\s+([가-힣]{2,3})$/);
    if (m2 && !NAME_BAD.test(m2[2])) return { who: m2[1] + ' ' + m2[2], rest: '' };
    var m3 = s.match(/^(?:저는|저|제가)\s*([가-힣]{2,3})(?:입니다|이에요|예요)$/);
    if (m3 && !NAME_BAD.test(m3[1])) return { who: m3[1], rest: '' };
    return null;
  }

  /* ---------------- 구어 → 보고서 문체 ---------------- */
  var FILLER_WORDS = { '음': 1, '음음': 1, '어': 1, '어어': 1, '아': 1, '아아': 1, '그': 1, '그러니까': 1, '그니까': 1, '뭐': 1, '좀': 1, '이제': 1, '인제': 1, '네': 1, '예': 1, '저기': 1, '일단': 1, '우선': 1, '그리고': 1, '그래서': 1, '그런데': 1, '그러면': 1, '그럼': 1, '또': 1, '그다음': 1, '다음으로': 1, '자': 1, '저': 1, '나서': 1, '이제는': 1, '그거': 1, '그걸': 1, '그건': 1, '나는': 1, '내가': 1, '저는': 1, '제가': 1, '우리는': 1, '난': 1, '그냥': 1, '막': 1, '약간': 1, '되게': 1, '그래가지고': 1, '그러니까요': 1, '있잖아요': 1, '있잖아': 1 };

  function stripFillers(s) {
    s = String(s == null ? '' : s).trim();
    for (var guard = 0; guard < 14; guard++) {
      var m = s.match(/^([가-힣]+)[\s,]*/);
      if (!m) break;
      var w = m[1];
      var base = w.replace(/요$/, '');
      if (FILLER_WORDS[w] || FILLER_WORDS[base] || /^(?:음+|어+|아+|그+|뭐+|네+|예+|저기+)$/.test(w)) {
        s = s.slice(m[0].length).replace(/^[,.\s]+/, '');
        continue;
      }
      break;
    }
    return s;
  }

  // 구어체 조각(…했어요 / …하기로 했어요 / …할 예정입니다 …)을 보고서 개조식 문구로 다듬는다
  function tidyReport(input) {
    var s = String(input == null ? '' : input).replace(/\u00A0/g, ' ').replace(/\s+/g, ' ').trim();
    s = stripFillers(s);
    s = s.replace(/[\s.!?。~]+$/g, '');
    for (var fg = 0; fg < 3; fg++) s = s.replace(/(^|\s)(?:뭐|좀|그냥|약간|되게|막)(?=\s)/g, '$1');
    if (!s) return '';
    // 1) 연결어미로 끝난 조각의 '고' 떼기 (…했고 → …했)
    s = s.replace(/([았었했였났왔냈줬렸쳤겼웠])고$/, '$1');
    s = s.replace(/(?:이고|이며|이고요|이구요|라서|여서)$/, '');
    // 2) 구어 종결 어미
    s = s.replace(/(?:합니다|됩니다|입니다|습니다)$/, '');
    s = s.replace(/(?:어요|아요|여요|예요|이에요|네요|군요|지요|죠|고요|구요|래요|대요)$/, '');
    s = s.replace(/(?:했|하였)$/, '');
    s = s.replace(/\s*해\s*왔$/, '');
    s = s.replace(/\s*왔$/, '');
    s = s.replace(/(?:하기로|기로)\s*(?:결정|의결|합의|확정)?$/, '');
    s = s.replace(/(?:된|됐|되었|되어)$/, '');
    s = s.trim();
    // 3) 구어 구문 → 보고서 구문
    s = s.replace(/([가-힣]+?)를?\s*([가-힣]+?)한\s*뒤(?:에|서)?\s*/g, '$1 $2 후 ');
    s = s.replace(/([가-힣0-9]+?)(?:을|를)\s+(?=[가-힣])/g, '$1 ');
    s = s.replace(/([가-힣]+?)(?:들과|과|와)\s+(?=(?:상담|논의|회의|협의|소통|면담|토론|간담회|질의응답))/, '$1 ');
    s = s.replace(/(둘러보|살펴보|만나|이야기하|논의하|상담하|참관하|참석하|확인하|비교하|검토하|정리하|작성하|제출하|질문하|방문하|시찰하|견학하|실습하|발표하|토의하|협의하|수집하|파악하|공유하|점검하|설명\s*듣)고\s+/g, '$1기 및 ');
    s = s.replace(/(다음|이번|지난)\s*주\s*에\s+/g, '$1 주 ');
    s = s.replace(/([가-힣]+?)할\s*예정$/, '$1 예정');
    s = s.replace(/열\s*예정$/, '개최 예정');
    s = s.replace(/([가-힣]+?)할\s*계획$/, '$1 계획');
    s = s.trim();
    s = s.replace(/([가-힣])(?:을|를|은|는)$/, '$1');
    s = s.replace(/\s+/g, ' ').trim();
    s = s.replace(/^[\s,.;:·\-–—]+/, '').replace(/[\s,]+$/, '').trim();
    return s;
  }

  function stripLeadingParticles(c) {
    var s = String(c || '').trim();
    for (var i = 0; i < 4; i++) {
      var m = s.match(/^(?:에서|으로|로|에|이랑|랑|하고|과|와|및|은|는|이|가|을|를|도|께서|부터|까지)(?:\s+|$)/);
      if (!m) break;
      s = s.slice(m[0].length).trim();
    }
    return s.replace(/^[\s,·]+/, '').replace(/[\s.!?]+$/, '').trim();
  }

  function normalizeText(t) {
    return String(t == null ? '' : t).replace(/\u00A0/g, ' ').replace(/[\u2018\u2019\u201C\u201D]/g, '"').replace(/\s+/g, ' ').trim();
  }

  function splitSentences(str) {
    return String(str || '').split(/(?:[.!?。]+(?=\s|$)|[\n\r]+)/).map(function (s) { return s.trim(); })
      .filter(function (s) { return s.replace(/[\s,.;:!?·~\-]/g, '').length > 0; });
  }
  function splitClauses(sent) {
    return String(sent || '').split(/\s*[,;、]\s*|\s+(?=(?:그리고|그런데|그래서|또|하지만|다만|한편|이후|그 후|그다음)\s)/)
      .map(function (p) { return p.trim(); })
      .filter(function (p) { return p.replace(/[\s.,!?~·-]/g, '').length > 0; });
  }

  /* =========================================================================
     자유 발화 분석기 (회의록 · 출장보고서 · 업무일지)
     ========================================================================= */
  var MEET_ACTION_VERB_RE = /(준비|제출|보고|연락|추진|작성|공유|배포|조치|이행|회신|전달|요청|검토|확인|개최|진행|마련|수정|보완|정리|심의|실시|운영|설치|교체|안내|발송|모집|교육|주관|담당)/;

  function cleanClause(c) {
    var s = stripLeadingParticles(c);
    s = stripFillers(s);
    s = stripLeadingParticles(s);
    s = stripFillers(s);
    s = s.replace(/[\s.!?]+$/g, '').trim();
    return s;
  }
  function isNoiseClause(c) {
    if (!c) return true;
    var rest = c.replace(/[\s,.;:!?·~\-]|에서|으로|에게|부터|까지|은|는|이|가|을|를|에|도|와|과|하고|이랑|랑|및|모여서|모여|함께/g, '');
    return rest.length === 0;
  }

  function addItem(items, key, val) {
    val = String(val == null ? '' : val).trim();
    if (!val) return false;
    if (!items[key]) items[key] = [];
    if (items[key].indexOf(val) >= 0) return false;
    items[key].push(val);
    return true;
  }

  function analyzeMeeting(text, now) {
    var items = {};
    var datetime = '', datetimeHasDate = false, place = '';
    splitSentences(text).forEach(function (sent) {
      var span = findDateSpan(sent, now);
      var sentPeople = extractPeople(sent);
      var sentAttend = /(모여|모임|모였|참석|참여|함께|회의를|회의가|개최|주재|배석)/.test(sent);
      if (sentPeople.length && (sentAttend || sentPeople.length >= 2)) {
        sentPeople.forEach(function (p) { addItem(items, 'attendees', p.display); });
      }
      splitClauses(sent).forEach(function (raw) {
        var c = raw;
        var tm = extractTemporal(c, now, { span: !!span });
        c = tm.rest;
        if (span) { datetime = span.display; datetimeHasDate = true; }
        else if (!datetime || !datetimeHasDate) {
          var dStr = temporalDisplay(tm);
          if (dStr) { datetime = dStr; datetimeHasDate = !!(tm.dateDisp || tm.span); }
        }
        var pl = extractPlace(c);
        if (pl) { c = pl.rest; if (!place) place = pl.place; }
        var ppl = extractPeople(c);
        if (ppl.length) c = removePeople(c, ppl);
        c = cleanClause(c);
        if (!c || !/[가-힣A-Za-z0-9]/.test(c) || isNoiseClause(c)) return;
        if (/^(?:모여서?|모임(?:을|에서)?|함께|참석(?:하여|해서|했음)?|한자리에\s*모여서?|다\s*모여(?:서)?|주재(?:하고)?)$/.test(c.replace(/[\s.!?]+/g, ''))) {
          if (ppl.length) ppl.forEach(function (p) { addItem(items, 'attendees', p.display); });
          return;
        }
        var isAction = (ppl.length > 0 || /담당|주관/.test(c)) &&
          /(까지|하기로|예정|하겠|할게|하도록|할\s*(?:것|계획))/.test(c) && MEET_ACTION_VERB_RE.test(c);
        var isDecision = !isAction && /(결정|확정|합의|결의|의결|승인|통과|채택|보류|반려|정했|정하기로)/.test(c);
        var isDiscussion = /(논의|검토|토의|토론|이야기|협의|설명|공유|상담|점검|살펴|의견|질의|보고)/.test(c);

        if (isAction) {
          var whoP = ppl[0] || (sentPeople.length === 1 ? sentPeople[0] : null);
          var body = tidyReport(c);
          if (whoP && body) addItem(items, 'actions', whoP.display + ': ' + body);
          else if (body) addItem(items, 'actions', body);
          return;
        }
        if (isDecision) {
          var subj = c.match(/^(.+?)(?:은|는)\s+(.+)$/);
          if (subj && /(?:건|안|사항|문제|계획|예산|의안|법안)$/.test(subj[1].trim())) addItem(items, 'agenda', subj[1].trim());
          var d = tidyReport(c);
          d = d.replace(/^(.+?)(?:은|는)\s+(.+)$/, function (m, a, b) {
            return /(?:건|안|사항|문제)$/.test(a.trim()) ? a.trim() + ': ' + b.trim() : m;
          });
          if (d) addItem(items, 'decisions', d);
          return;
        }
        if (isDiscussion) {
          var mAg = c.replace(/^(?:모여서|모여|함께)\s*/, '').match(/^(.+?)(?:을|를)?\s*(?:논의|검토|토의|토론|이야기|협의|살펴|점검|상담)(?:했|하였|하|해|한|했다|했어|했어요|했습니다|하기로)?/);
          if (mAg) {
            var ag = stripLeadingParticles(mAg[1].trim()).replace(/^[\s,]+/, '');
            if (ag && ag.length <= 40 && !/(?:모여|위원장|총무|에서|에게|으로|부터|까지)/.test(ag)) addItem(items, 'agenda', ag);
          }
          var t = tidyReport(c.replace(/^(?:모여서|모여|함께)\s*/, ''));
          if (t) addItem(items, 'discussion', t);
          return;
        }
        // 그 밖의 문장 → 기본 본문 칸(논의 내용)으로
        var fb = tidyReport(c);
        if (fb) addItem(items, 'discussion', fb);
      });
    });
    if (datetime) items.datetime = [datetime];
    if (place) items.place = [place];
    var derived = {};
    if (!items.name || !items.name.length) {
      if (items.agenda && items.agenda.length) { addItem(items, 'name', items.agenda[0] + ' 논의'); derived.name = true; }
      else if (items.discussion && items.discussion.length && !/(?:에서|에게|그냥)/.test(items.discussion[0])) { addItem(items, 'name', items.discussion[0].replace(/\s*논의$/, '') + ' 논의'); derived.name = true; }
    }
    return { items: items, derived: derived };
  }

  function tidyPurpose(c) {
    var s = String(c || '').trim();
    s = s.replace(/\s*(?:출장\s*)?(?:다녀왔습니다|다녀왔어요|다녀왔음|다녀왔다|다녀오고)\s*$/g, '');
    s = s.replace(/\s*출장\s*$/g, '');
    return tidyReport(s);
  }

  var MOTION_TOK_RE = /^(?:출장|가서|갔다|갔고|갔어|갔어요|갔습니다|왔어|왔어요|왔다|왔고|왔습니다|왔음|돌아왔다|돌아왔어요|돌아왔습니다|돌아옴|복귀|복귀했어요|복귀했습니다|복귀함|다녀왔다|다녀왔어요|다녀왔습니다|다녀오고|다녀와서|다녀와|떠나서|떠났다|떠났어요|출발해서|출발했어요|도착해서|도착했어요|갑니다|간다|가요|간|가는|옵니다|온다|와요|오다|오고|오는|일정으로|일정|그리고|및)$/;
  function purposeIsStub(c) {
    var toks = String(c || '').replace(/[.,!?]/g, ' ').split(/\s+/).filter(Boolean);
    if (!toks.length) return true;
    for (var i = 0; i < toks.length; i++) { if (!MOTION_TOK_RE.test(toks[i])) return false; }
    return true;
  }

  function analyzeTrip(text, now) {
    var items = {};
    var dates = [], spans = [], ranges = [], times = [];
    splitSentences(text).forEach(function (sent) {
      var span = findDateSpan(sent, now);
      if (span) spans.push(span.display);
      splitClauses(sent).forEach(function (raw) {
        var c = raw;
        var w = extractWho(c);
        if (w) { addItem(items, 'who', w.who); c = w.rest; }
        var tm = extractTemporal(c, now, { span: !!span });
        c = tm.rest;
        if (tm.span) spans.push(tm.span);
        else if (tm.dateDisp) dates.push(tm.dateDisp);
        if (tm.range) ranges.push(tm.range);
        else if (tm.time) times.push(tm.time);
        var pl = extractPlace(c);
        if (pl) { c = pl.rest; if (!items.place || !items.place.length) addItem(items, 'place', pl.place); }
        var ppl = extractPeople(c);
        if (ppl.length) c = removePeople(c, ppl);
        c = cleanClause(c);
        if (!c || !/[가-힣]/.test(c) || isNoiseClause(c)) return;
        if (purposeIsStub(c)) return;
        var isFollow = /(예정|계획|하기로|하겠|할\s*(?:것|예정)|추진할|향후)/.test(c) &&
          !/(비교|확보|익히|익혔|배우|배웠|얻었|얻|성과|수집|조사|분석|파악|이해|습득)/.test(c);
        var isResult = !isFollow && /(비교|확보|수집|조사|분석|파악|익히|익혔|배우|배웠|얻었|얻|성과|이해|습득|알게|줄었|늘었|개선|절감|단축)/.test(c);
        var isPurpose = !isFollow && !isResult && /(출장|다녀왔|참관|참석|견학|시찰|연수|벤치마킹|박람회|컨퍼런스|세미나|워크숍|포럼)/.test(c);
        var isActivity = /(둘러보|상담|실습|설명|발표|토의|회의|미팅|면담|체험|관람|질문|인터뷰|설문|촬영|이동|탑승|방문|확인|교육|강의|시연|견학|시찰)/.test(c);
        if (isFollow) {
          var tf = tidyReport(c.replace(/^향후\s*/, ''));
          if (tf) addItem(items, 'follow', tf);
        } else if (isResult) {
          var tr = tidyReport(c);
          if (tr) addItem(items, 'results', tr);
        } else if (isPurpose) {
          if (!purposeIsStub(c)) {
            var tp = tidyPurpose(c);
            if (tp) addItem(items, 'purpose', tp);
          }
        } else if (isActivity) {
          var ta = tidyReport(c);
          if (ta) addItem(items, 'activities', ta);
        } else {
          var fb = tidyReport(c);
          if (fb) addItem(items, 'activities', fb);
        }
      });
    });
    var period = '';
    if (spans.length) period = spans[0] + (ranges.length ? ' ' + ranges[0] : '');
    else if (dates.length) period = dates[0] + (ranges.length ? ' ' + ranges[0] : (times.length ? ' ' + times[0] : ''));
    else if (ranges.length) period = kStamp(now) + ' ' + ranges[0];
    if (period) items.period = [period];
    return { items: items };
  }

  var DONE_VERB_RE = /(?:끝냈|끝냄|끝내|완료(?:했|하였|했어|시켰|됨)?|마쳤|마무리(?:했|하였|했어|함)|처리(?:했|하였|했어|함|완료)|제출(?:했|하였|했어|함|완료|됨)|작성(?:했|하였|했어|함|완료|됨)|정리(?:했|하였|했어|함|완료|됨)|해결(?:했|하였|했어|함)|이행(?:했|하였|했어|함))/;

  function extractDoneTask(c) {
    var s = String(c || '').trim().replace(/[\s.!?]+$/, '');
    s = s.replace(/(?:고|며)$/, '');
    var m = s.match(new RegExp('^(.+?)\\s*(?:을|를)?\\s*' + DONE_VERB_RE.source + '(?:고|며)?$'));
    if (m) {
      var t = m[1].trim().replace(/(?:을|를)$/, '').trim();
      if (t) return t;
    }
    return tidyReport(c);
  }

  function extractIssueSubject(c) {
    var m = String(c || '').trim().match(/^(.+?)(?:은|는)\s+(?:아직\s*)?(?:진행|검토|작성|준비|처리|정리|수정|보완|확인)/);
    return m ? m[1].trim() : '';
  }

  function tidyIssue(c) {
    var s = String(c || '').trim().replace(/[\s.!?]+$/, '');
    s = stripFillers(s);
    s = s.replace(/(?:이|가|은|는|을|를)?\s*(?:있어요|있습니다|있어|있다|있는|있음|발생했어요|발생했습니다|발생했음)$/, '').trim();
    s = s.replace(/(?:이|가|은|는|을|를)$/, '').trim();
    s = s.replace(/아직\s*/g, '');
    s = s.replace(/\s*(?:이라|라서|여서|해서|이므로|므로|니까|이니)\s*/g, ', ');
    s = s.replace(/^(.+?)(?:은|는)\s+(.+)$/, function (m, a, b) {
      return /^(?:진행|검토|작성|준비|처리|정리|수정|보완|확인)/.test(b.trim()) ? a + ' ' + b : m;
    });
    s = s.replace(/,\s*([^,]+?)\s*이슈$/, ' — $1');
    return s.trim();
  }

  function tidyNote(c) {
    var s = tidyReport(c);
    s = s.replace(/(?:이|가)\s*필요$/, ' 필요');
    return s;
  }

  function analyzeDaily(text, now) {
    var items = {};
    var dateStr = '';
    var todayTasks = [];
    function addToday(t) {
      t = String(t || '').trim();
      if (!t) return;
      if (todayTasks.indexOf(t) < 0) todayTasks.push(t);
    }
    splitSentences(text).forEach(function (sent) {
      splitClauses(sent).forEach(function (raw) {
        var c = raw;
        var w = extractWho(c);
        if (w) { addItem(items, 'who', w.who); c = w.rest; }
        var tm = extractTemporal(c, now);
        c = tm.rest;
        var rel = tm.rel || '';
        var isFutureRel = (rel === '내일' || rel === '명일' || rel === '모레');
        var isPastRel = (rel === '어제' || rel === '작일' || rel === '그제' || rel === '그저께');
        if (tm.dateDisp && !isFutureRel && !isPastRel && !dateStr) dateStr = tm.dateDisp;
        c = c.replace(/^\s*(?:은|는)\s*/, '');
        c = c.replace(/^(?:오전|오후|아침|점심|저녁|밤)\s*에는?\s*/, '');
        c = cleanClause(c);
        if (!c || !/[가-힣]/.test(c) || isNoiseClause(c)) return;
        var isDone = DONE_VERB_RE.test(c);
        var isIssue = !isDone && /(진행\s*중|진행중|아직|이슈|문제|지연|어려움|어렵|부족|미흡|오류|장애|차질|미완|미처리|보류|한계)/.test(c);
        var isTomorrow = !isDone && !isIssue && (isFutureRel || /^(?:내일|명일|다음\s*주|차주|향후)/.test(c));
        var isNote = !isDone && !isIssue && !isTomorrow && /(필요|건의|요청|개선|부탁|지원|교체|보완|조치|증설|추가\s*배정)/.test(c);
        if (isDone) {
          var task = extractDoneTask(c);
          if (task) { addItem(items, 'done', task); addToday(task); }
        } else if (isIssue) {
          var subj = extractIssueSubject(c);
          var ti = tidyIssue(c);
          if (ti) addItem(items, 'issue', ti);
          if (subj) addToday(subj);
        } else if (isTomorrow) {
          var tt = tidyReport(c);
          if (tt) addItem(items, 'tomorrow', tt);
        } else if (isNote) {
          var tn = tidyNote(c);
          if (tn) addItem(items, 'notes', tn);
        } else {
          var tg = tidyReport(c);
          if (tg) addToday(tg);
        }
      });
    });
    if (todayTasks.length) items.today = todayTasks.slice();
    if (Object.keys(items).length || dateStr) items.date = [dateStr || kStamp(now)];
    return { items: items };
  }

  function freeAnalyze(text, form, now) {
    if (form.id === 'meeting') return analyzeMeeting(text, now);
    if (form.id === 'trip') return analyzeTrip(text, now);
    return analyzeDaily(text, now);
  }

  /* ---------------- 항목 이름을 말한 경우(하이브리드) ---------------- */
  var NAMED_TAIL_RE = /^(?:(?:은|는|이란|라는)\s*|[\s]*[:：]\s*)/;

  function parseNamed(text, form) {
    var kws = [];
    form.fields.forEach(function (f) {
      (f.keys || []).forEach(function (k) { kws.push({ k: k, key: f.key }); });
    });
    kws.sort(function (a, b) { return b.k.length - a.k.length; });
    var matches = [];
    var i = 0;
    while (i < text.length) {
      var hit = null;
      for (var j = 0; j < kws.length; j++) {
        var kw = kws[j].k;
        if (text.substr(i, kw.length) === kw) {
          var prev = i > 0 ? text.charAt(i - 1) : '';
          if (prev === '' || /[\s,.;:!?、。·)\]}]/.test(prev)) {
            var tail = text.slice(i + kw.length).match(NAMED_TAIL_RE);
            if (tail) { hit = kws[j]; var tailLen = tail[0].length; break; }
          }
        }
      }
      if (hit) { matches.push({ start: i, end: i + hit.k.length + tailLen, key: hit.key }); i += hit.k.length + tailLen; }
      else i++;
    }
    if (!matches.length) return { matched: false, head: text, values: {} };
    var values = {};
    for (var m = 0; m < matches.length; m++) {
      var mt = matches[m];
      var nextStart = (m + 1 < matches.length) ? matches[m + 1].start : text.length;
      var val = text.slice(mt.end, nextStart).replace(/^[\s,]+/, '').replace(/[\s,]+$/, '');
      if (!val) continue;
      if (values[mt.key]) values[mt.key] += ' ' + val; else values[mt.key] = val;
    }
    return { matched: true, head: text.slice(0, matches[0].start), values: values };
  }

  function cleanNamedValue(raw, field, now) {
    var s = String(raw == null ? '' : raw).replace(/\s+/g, ' ').trim();
    s = s.replace(/^[,.;:·\-\s]+/, '').replace(/[,.;:\s]+$/, '');
    if (!s) return '';
    if (field.type === 'date') {
      var tm = extractTemporal(s, now);
      var disp = temporalDisplay(tm);
      if (disp) return disp;
    }
    if (/(?:어요|아요|예요|이에요|습니다|합니다|해요|했고|하고요|이고요|이고|했어|했음)[\s.!?]*$/.test(s)) {
      if (field.long) {
        var arr = splitSentences(s).map(function (x) { return tidyReport(x); }).filter(Boolean);
        return arr.length ? arr : '';
      }
      return tidyReport(s);
    }
    return s;
  }

  // 통합 분석: 문장마다 '항목 이름을 말한 부분(명시)'과 '나머지 자유 발화'를 함께 정리
  function analyzeText(text, formId, now) {
    var form = (typeof formId === 'string') ? getForm(formId) : formId;
    if (!form) return { items: {}, keys: [] };
    now = now || new Date();
    text = normalizeText(text);
    if (!text || !/[가-힣A-Za-z0-9]/.test(text)) return { items: {}, keys: [] };
    var namedItems = {}, freeParts = [];
    var sents = splitSentences(text);
    if (!sents.length) sents = [text];
    sents.forEach(function (sent) {
      var named = parseNamed(sent, form);
      var head = sent;
      if (named.matched && Object.keys(named.values).length) {
        head = named.head;
        Object.keys(named.values).forEach(function (k) {
          var f = fieldByKey(form, k); if (!f) return;
          var v = cleanNamedValue(named.values[k], f, now);
          if (!v || (Array.isArray(v) && !v.length)) return;
          var arr = Array.isArray(v) ? v : [v];
          arr.forEach(function (x) { addItem(namedItems, k, x); });
        });
      }
      if (head && head.replace(/[\s,.;:!?]/g, '').length) freeParts.push(head);
    });
    var freeItems = {};
    var derived = {};
    if (freeParts.length) {
      var fres = freeAnalyze(freeParts.join('. '), form, now);
      Object.keys(fres.items || {}).forEach(function (k) {
        fres.items[k].forEach(function (x) { addItem(freeItems, k, x); });
      });
      if (fres.derived) Object.keys(fres.derived).forEach(function (k) { if (fres.derived[k]) derived[k] = true; });
    }
    var items = {};
    Object.keys(freeItems).forEach(function (k) { items[k] = freeItems[k].slice(); });
    Object.keys(namedItems).forEach(function (k) {
      var f = fieldByKey(form, k);
      if (f && f.long) namedItems[k].forEach(function (x) { addItem(items, k, x); });
      else items[k] = namedItems[k].slice();
      derived[k] = false;
    });
    Object.keys(items).forEach(function (k) { if (!items[k] || !items[k].length) delete items[k]; });
    if (!Object.keys(items).length) {
      var t = tidyReport(text);
      if (t && /[가-힣]/.test(t)) {
        var dk = form.id === 'meeting' ? 'discussion' : form.id === 'trip' ? 'activities' : 'today';
        items[dk] = [t];
      }
    }
    var keys = [];
    form.fields.forEach(function (f) { if (items[f.key] && items[f.key].length) keys.push(f.key); });
    return { items: items, keys: keys, derived: derived };
  }

  /* =========================================================================
     값 · 저장
     ========================================================================= */
  function scheduleSave() {
    clearTimeout(saveTimer);
    saveTimer = setTimeout(persist, 180);
  }
  function persist() {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify({
        v: 2, lastForm: state.formId, values: state.values, settings: state.settings, savedAt: new Date().toISOString()
      }));
    } catch (e) { /* 저장 공간을 못 쓰는 브라우저에서도 앱은 그대로 동작 */ }
  }
  function restore() {
    try {
      var raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) return;
      var data = JSON.parse(raw);
      if (!data) return;
      if (data.values) {
        FORMS.forEach(function (f) {
          var saved = data.values[f.id];
          if (!saved) return;
          f.fields.forEach(function (fd) {
            if (typeof saved[fd.key] === 'string') state.values[f.id][fd.key] = saved[fd.key];
          });
        });
      }
      if (data.settings && typeof data.settings === 'object') {
        state.settings.org = String(data.settings.org || '').slice(0, 40);
        state.settings.name = String(data.settings.name || '').slice(0, 20);
      }
      if (data.lastForm && getForm(data.lastForm)) state.formId = data.lastForm;
    } catch (e) { /* 손상된 저장값은 무시 */ }
  }

  function autosizeCell(el) {
    if (!el || el.tagName !== 'TEXTAREA') return;
    el.style.height = 'auto';
    var h = el.scrollHeight;
    if (h > 0) el.style.height = h + 'px';
  }
  function autosizeForm(form) {
    if (!form) return;
    form.fields.forEach(function (fd) { autosizeCell(inputEl(form.id, fd.key)); });
  }

  function setFieldValue(formId, key, value) {
    if (!state.values[formId]) state.values[formId] = {};
    state.values[formId][key] = value;
    var el = inputEl(formId, key);
    if (el && el.value !== value) el.value = value;
    if (el) autosizeCell(el);
    scheduleSave();
  }

  function defaultWho() {
    var p = [];
    if (state.settings.org) p.push(state.settings.org);
    if (state.settings.name) p.push(state.settings.name);
    return p.join(' ');
  }
  function fillWhoFromSettings(formId) {
    if (formId !== 'trip' && formId !== 'daily') return false;
    var w = defaultWho();
    if (!w) return false;
    if (String(state.values[formId].who || '').trim()) return false;
    setFieldValue(formId, 'who', w);
    flashCell(formId, 'who');
    return true;
  }

  function sampleForm(formId) {
    var form = getForm(formId);
    if (!form) return;
    form.fields.forEach(function (fd) { setFieldValue(formId, fd.key, form.sample[fd.key] || ''); });
    showToast('예시 내용으로 채워 봤어요. 자유롭게 고쳐 보세요.');
  }

  function clearForm(formId) {
    var form = getForm(formId);
    if (!form) return;
    form.fields.forEach(function (fd) { setFieldValue(formId, fd.key, ''); });
    var paper = document.getElementById('paper-' + formId);
    if (paper) { var fl = paper.querySelectorAll('.is-filled'); for (var i = 0; i < fl.length; i++) fl[i].classList.remove('is-filled'); }
    hideResult();
    fillWhoFromSettings(formId);
    showToast('‘' + form.tab + '’ 내용을 모두 지웠어요.');
  }

  /* =========================================================================
     서식(표) 만들기 · 칸 하이라이트
     ========================================================================= */
  function sheetHTMLFor(form) {
    var rows = '';
    form.layout.forEach(function (items, ri) {
      if (form.sections && form.sections[ri]) {
        rows += '<tr class="sec-row"><th class="paper-sec" colspan="4" scope="colgroup">' + escHtml(form.sections[ri]) + '</th></tr>';
      }
      var cells = items.map(function (it) {
        var f = fieldByKey(form, it.key) || { long: false, ph: '', label: it.label };
        var span = it.span || 1;
        var id = 'f-' + form.id + '-' + it.key;
        var lbl = '<th scope="row" class="lbl" data-lbl="' + it.key + '">' +
          '<button type="button" class="lbl-mic" data-mic="' + it.key + '" aria-label="' + escHtml(it.label) + ' 칸에 말로 입력" aria-pressed="false" title="' + escHtml(it.label) + ' 칸에 말로 입력">' +
          '<span class="lbl-text">' + escHtml(it.label) + '</span><svg class="ic" aria-hidden="true"><use href="#i-mic"/></svg></button></th>';
        var val = '<td class="cell' + (f.long ? ' is-long' : '') + '" data-cell="' + it.key + '"' + (span > 1 ? ' colspan="' + span + '"' : '') + '>' +
          '<textarea class="cell-input" id="' + id + '" data-key="' + it.key + '" rows="1" placeholder="' + escHtml(f.ph || '') + '" aria-label="' + escHtml(it.label) + '" spellcheck="false"></textarea>' +
          '<div class="cell-live" data-live="' + it.key + '" aria-live="polite" hidden></div>' +
          '</td>';
        return lbl + val;
      }).join('');
      rows += '<tr>' + cells + '</tr>';
    });
    return '<h2 class="paper-title">' + escHtml(form.title) + '</h2>' +
      '<div class="paper-rule" aria-hidden="true"></div>' +
      '<table class="paper-table"><colgroup><col class="c1"><col class="c2"><col class="c3"><col class="c4"></colgroup><tbody>' + rows + '</tbody></table>' +
      '<div class="paper-foot"><span><strong>' + escHtml(APP_NAME) + '</strong> · ' + escHtml(form.titlePlain) + '</span>' +
      '<span>칸을 눌러 수정 · 라벨 🎤로 칸별 입력</span></div>';
  }

  function buildPanels() {
    FORMS.forEach(function (form) {
      var paper = document.getElementById('paper-' + form.id);
      if (paper) paper.innerHTML = sheetHTMLFor(form);
    });
  }

  function flashCell(formId, key) {
    var el = document.querySelector('#paper-' + formId + ' td.cell[data-cell="' + key + '"]');
    if (!el) return;
    el.classList.remove('is-filled');
    /* reflow */
    void el.offsetWidth;
    el.classList.add('is-filled');
    clearTimeout(el._flashTimer);
    el._flashTimer = setTimeout(function () { el.classList.remove('is-filled'); }, 2600);
  }

  function setTargetLabel(key) {
    var ths = document.querySelectorAll('.paper th.lbl');
    for (var i = 0; i < ths.length; i++) {
      var th = ths[i];
      var inCur = th.closest('.paper').id === 'paper-' + state.formId;
      th.classList.toggle('is-target', !!key && inCur && th.dataset.lbl === key);
    }
  }

  /* =========================================================================
     분석 결과 → 서식에 채우기
     ========================================================================= */
  function joinField(form, fd, arr) {
    if (!fd.long) {
      if (fd.key === 'attendees') return arr.map(function (x) { return String(x).trim(); }).filter(Boolean).join(', ');
      return arr.join(' ');
    }
    if (fd.key === 'actions') {
      return arr.map(function (x) { x = String(x).trim(); return /^[^:\n]{1,18}:\s/.test(x) ? x : '- ' + x; }).join('\n');
    }
    return arr.map(function (x) { x = String(x).trim(); return /^-\s/.test(x) ? x : '- ' + x; }).join('\n');
  }

  function mergeShortValue(fd, oldVal, arr) {
    if (fd.key === 'attendees') {
      var have = oldVal ? oldVal.split(',').map(function (s) { return s.trim(); }).filter(Boolean) : [];
      arr.forEach(function (x) { x = String(x).trim(); if (x && have.indexOf(x) < 0) have.push(x); });
      return have.join(', ');
    }
    return arr.join(' ');
  }

  function mergeBullets(oldVal, newVal) {
    var lines = oldVal.split('\n').map(function (s) { return s.trim(); }).filter(Boolean);
    newVal.split('\n').forEach(function (l) {
      l = l.trim();
      if (l && lines.indexOf(l) < 0) lines.push(l);
    });
    return lines.join('\n');
  }

  function applyAnalysis(text, opts) {
    opts = opts || {};
    var form = currentForm();
    var now = new Date();
    var res = analyzeText(text, form, now);
    var filled = [];
    var firstFilledEl = null;
    form.fields.forEach(function (fd) {
      var arr = res.items[fd.key];
      if (!arr || !arr.length) return;
      var oldVal = String(state.values[form.id][fd.key] || '').trim();
      if (res.derived && res.derived[fd.key] && oldVal) return;   // 자동 생성값은 이미 적힌 칸을 덮지 않는다
      var merged;
      if (!fd.long) {
        merged = mergeShortValue(fd, oldVal, arr);
      } else {
        var bullet = joinField(form, fd, arr);
        merged = oldVal ? mergeBullets(oldVal, bullet) : bullet;
      }
      if (!merged || merged === oldVal) return;
      setFieldValue(form.id, fd.key, merged);
      flashCell(form.id, fd.key);
      filled.push(fd.key);
      if (!firstFilledEl) firstFilledEl = document.querySelector('#paper-' + form.id + ' td.cell[data-cell="' + fd.key + '"]');
    });
    if (!opts.quiet) showResult(opts.raw || text, form, filled);
    if (firstFilledEl && opts.scroll !== false) {
      try {
        var r = firstFilledEl.getBoundingClientRect();
        if (r.bottom > window.innerHeight || r.top < 0) firstFilledEl.scrollIntoView({ block: 'center', behavior: 'smooth' });
      } catch (e) { /* */ }
    }
    return filled;
  }

  function showResult(raw, form, keys, kind) {
    if (!resultBar) return;
    var labels = keys.map(function (k) { var f = fieldByKey(form, k); return f ? f.label : k; });
    if (labels.length) {
      resultChips.innerHTML = labels.map(function (l) { return '<span class="rchip">' + escHtml(l) + '</span>'; }).join('') +
        '<span class="rlead"> 칸에 정리했어요</span>';
      var r = String(raw || '').replace(/\s+/g, ' ').trim();
      if (r.length > 72) r = r.slice(0, 72) + '…';
      resultRaw.textContent = '방금 들은 말: “' + r + '”';
    } else {
      resultChips.innerHTML = '<span class="rlead">정리할 내용을 찾지 못했어요. 조금 더 구체적으로 말씀해 보세요.</span>';
      resultRaw.textContent = '';
    }
    resultBar.hidden = false;
  }
  function hideResult() {
    if (!resultBar) return;
    resultBar.hidden = true;
    resultChips.innerHTML = ''; resultRaw.textContent = '';
  }

  /* =========================================================================
     지난 기록 (localStorage · 최대 50건)
     ========================================================================= */
  function stableString(vals) {
    var o = {}; Object.keys(vals).sort().forEach(function (k) { o[k] = vals[k]; });
    return JSON.stringify(o);
  }
  function cloneValues(formId) {
    var out = {}; var v = state.values[formId] || {};
    Object.keys(v).forEach(function (k) { var s = String(v[k] == null ? '' : v[k]).trim(); if (s) out[k] = String(v[k]); });
    return out;
  }
  function hasContent(formId) { return Object.keys(cloneValues(formId)).length > 0; }
  function loadHistoryStore() {
    try {
      var raw = localStorage.getItem(HISTORY_KEY);
      var arr = raw ? JSON.parse(raw) : [];
      if (Array.isArray(arr)) history = arr.filter(function (h) { return h && h.id && h.values && typeof h.values === 'object' && getForm(h.form); }).slice(0, HISTORY_MAX);
    } catch (e) { history = []; }
  }
  function saveHistoryStore() {
    try { localStorage.setItem(HISTORY_KEY, JSON.stringify(history.slice(0, HISTORY_MAX))); } catch (e) {}
    updateHistoryCounts();
  }
  function updateHistoryCounts() {
    var nodes = document.querySelectorAll('[data-hist-count]');
    for (var i = 0; i < nodes.length; i++) nodes[i].textContent = String(history.length);
  }
  function snapshotForm(formId, source) {
    if (!getForm(formId)) return null;
    var vals = cloneValues(formId);
    if (!Object.keys(vals).length) return null;
    var now = new Date();
    var key = stableString(vals);
    var entry = { id: 'h' + now.getTime() + '_' + Math.floor(Math.random() * 1000), form: formId, savedAt: now.toISOString(), source: source || 'manual', values: vals };
    for (var i = 0; i < history.length; i++) {
      if (history[i].form === formId && stableString(history[i].values) === key) { entry.id = history[i].id; history.splice(i, 1); break; }
    }
    history.unshift(entry);
    if (history.length > HISTORY_MAX) history.length = HISTORY_MAX;
    saveHistoryStore();
    return entry;
  }

  function fmtSavedAt(iso) {
    var d = new Date(iso); if (isNaN(d.getTime())) return '';
    var h = d.getHours(); var ap = h < 12 ? '오전' : '오후'; var hh = h % 12; if (hh === 0) hh = 12;
    return (d.getMonth() + 1) + '월 ' + d.getDate() + '일(' + WEEK_KO[d.getDay()] + ') ' + ap + ' ' + hh + ':' + pad2(d.getMinutes());
  }
  function firstLine(s) {
    return String(s || '').split('\n').map(function (x) { return x.replace(/^-\s*/, '').trim(); }).filter(Boolean)[0] || '';
  }
  function historyMeta(entry) {
    var form = getForm(entry.form);
    var v = entry.values || {};
    var title = '', snip = '';
    if (entry.form === 'meeting') {
      title = firstLine(v.name) || firstLine(v.discussion) || '회의록';
      snip = [v.datetime, v.place, v.attendees].map(firstLine).filter(Boolean).join(' · ');
    } else if (entry.form === 'trip') {
      title = firstLine(v.purpose) || firstLine(v.place) || '출장보고서';
      snip = [v.place, v.period, v.who].map(firstLine).filter(Boolean).join(' · ');
    } else {
      title = firstLine(v.today) || firstLine(v.who) || '업무일지';
      snip = [v.date, v.who, v.done].map(firstLine).filter(Boolean).join(' · ');
    }
    return { tab: form.tab, title: title.slice(0, 44), snippet: snip.slice(0, 80) };
  }
  function renderHistory() {
    var list = history.filter(function (h) { return historyFilter === 'all' || h.form === historyFilter; });
    var fbtns = document.querySelectorAll('.hfilter');
    for (var i = 0; i < fbtns.length; i++) {
      var on = fbtns[i].dataset.filter === historyFilter;
      fbtns[i].classList.toggle('is-active', on);
      fbtns[i].setAttribute('aria-selected', on ? 'true' : 'false');
    }
    if (historyCountPill) historyCountPill.textContent = (historyFilter === 'all' ? history.length : list.length) + '건';
    if (!list.length) { historyList.innerHTML = ''; historyEmpty.hidden = false; return; }
    historyEmpty.hidden = true;
    var srcLabel = { hwpx: '한글 저장', pdf: 'PDF 인쇄', manual: '기록 저장', auto: '자동 보관' };
    historyList.innerHTML = list.map(function (h) {
      var meta = historyMeta(h);
      return '<div class="hitem" data-id="' + escHtml(h.id) + '">' +
        '<div class="hitem-top"><span class="hbadge hb-' + h.form + '">' + escHtml(meta.tab) + '</span>' +
        '<span class="hitem-date">' + escHtml(fmtSavedAt(h.savedAt)) + '</span>' +
        '<span class="hitem-src">' + escHtml(srcLabel[h.source] || '저장') + '</span></div>' +
        '<p class="hitem-title">' + escHtml(meta.title) + '</p>' +
        (meta.snippet ? '<p class="hitem-snip">' + escHtml(meta.snippet) + '</p>' : '') +
        '<div class="hitem-actions">' +
        '<button type="button" class="btn btn-teal btn-sm" data-hist-load="' + escHtml(h.id) + '">불러와서 수정</button>' +
        '<button type="button" class="btn btn-ghost btn-sm" data-hist-del="' + escHtml(h.id) + '">삭제</button>' +
        '</div></div>';
    }).join('');
  }
  function openHistory() {
    historyFilter = getForm(state.tab) ? state.tab : 'all';
    renderHistory();
    historyModal.hidden = false;
    document.body.classList.add('modal-open');
    try { $('closeHistoryTop').focus(); } catch (e) {}
  }
  function closeHistory() {
    historyModal.hidden = true;
    document.body.classList.remove('modal-open');
  }
  function loadHistoryEntry(id) {
    var entry = null;
    for (var i = 0; i < history.length; i++) if (history[i].id === id) { entry = history[i]; break; }
    if (!entry) return;
    var form = getForm(entry.form);
    if (!form) return;
    // 지금 적고 있던 내용이 다르면 덮어쓰기 전에 자동 보관
    if (state.formId === form.id && hasContent(form.id) && stableString(cloneValues(form.id)) !== stableString(entry.values)) {
      snapshotForm(form.id, 'auto');
    }
    closeHistory();
    if (state.tab !== form.id) setTab(form.id);
    state.formId = form.id;
    state.values[form.id] = {};
    form.fields.forEach(function (fd) {
      var v = entry.values[fd.key] != null ? String(entry.values[fd.key]) : '';
      state.values[form.id][fd.key] = v;
      var el = inputEl(form.id, fd.key);
      if (el) { el.value = v; autosizeCell(el); }
      if (v.trim()) flashCell(form.id, fd.key);
    });
    scheduleSave();
    showToast('‘' + form.tab + '’ 지난 기록을 불러왔어요. 바로 수정하세요.');
    var paper = document.getElementById('paper-' + form.id);
    if (paper) { try { paper.scrollIntoView({ block: 'start', behavior: 'smooth' }); } catch (e) {} }
  }
  function deleteHistoryEntry(id) {
    var next = history.filter(function (h) { return h.id !== id; });
    if (next.length === history.length) return;
    history = next;
    saveHistoryStore();
    renderHistory();
    showToast('기록을 삭제했어요.');
  }

  /* =========================================================================
     음성 인식 (Web Speech API, ko-KR) — v3
       · 녹음 중에는 표 셀을 절대 건드리지 않는다. 들리는 글은 미리보기 상자에만 보여 준다.
       · 사용자가 ‘말하기 끝 · 정리하기’를 누르면 중복을 걷어 낸 최종 텍스트로 딱 한 번 분석·반영한다.
       · Android Chrome의 누적 접두사·중복 finalized 문장은 겹침 제거·연속 중복 정리로 걸러 낸다.
     ========================================================================= */
  function speechKey(w) {
    return String(w == null ? '' : w).replace(/[\s.,!?;:'"“”‘’()\[\]{}…~·\-]+/g, '').toLowerCase();
  }
  // 바로 이어서 반복되는 같은 단어·같은 구(句) 묶음을 하나만 남긴다. (“업무 업무 업무” → “업무”)
  function collapseSpeechDup(text) {
    var s = String(text == null ? '' : text).replace(/\s+/g, ' ').trim();
    if (!s) return '';
    var toks = s.split(' ');
    var changed = true, guard = 0;
    while (changed && guard++ < 200) {
      changed = false;
      var n = toks.length;
      for (var len = Math.floor(n / 2); len >= 1 && !changed; len--) {
        for (var st = 0; st + 2 * len <= n; st++) {
          var same = true;
          for (var j = 0; j < len; j++) {
            if (speechKey(toks[st + j]) !== speechKey(toks[st + len + j])) { same = false; break; }
          }
          if (same) { toks.splice(st + len, len); changed = true; break; }
        }
      }
    }
    return toks.join(' ');
  }
  function tokensContain(hay, needle) {
    if (!needle.length || needle.length > hay.length) return false;
    for (var i = 0; i + needle.length <= hay.length; i++) {
      var ok = true;
      for (var j = 0; j < needle.length; j++) if (hay[i + j] !== needle[j]) { ok = false; break; }
      if (ok) return true;
    }
    return false;
  }
  function tokensStartWith(arr, prefix) {
    if (prefix.length > arr.length) return false;
    for (var i = 0; i < prefix.length; i++) if (arr[i] !== prefix[i]) return false;
    return true;
  }
  // 들려온 새 조각(piece)을 지금까지의 텍스트(base) 뒤에 안전하게 합친다.
  //  · 이미 들어 있는 조각·접두사·접미사 중복이면 버림
  //  · 직전 전체가 새 조각의 앞부분이면(누적 스냅숏 “오늘” → “오늘 업무”) 새 스냅숏으로 대체
  //  · 접미사와 접두사가 겹치면 겹치는 부분을 떼고 뒷부분만 붙임(longest suffix-prefix overlap)
  //  · 마지막으로 연속 중복 단어/구를 접는다
  function mergeSpeechText(base, piece) {
    var ba = collapseSpeechDup(base);
    var pi = collapseSpeechDup(piece);
    if (!pi) return ba;
    if (!ba) return pi;
    if (speechKey(ba) === speechKey(pi)) return ba;
    var bw = ba.split(' ');
    var pw = pi.split(' ');
    var bk = bw.map(speechKey);
    var pk = pw.map(speechKey);
    if (tokensContain(bk, pk)) return ba;                              // 이미 들어 있는 조각이면 버리기
    if (pk.length > bk.length && tokensStartWith(pk, bk)) return pi;   // 누적 스냅숏이면 새 것으로 대체
    var max = Math.min(bk.length, pk.length);
    var k = 0;
    for (var len = max; len >= 1; len--) {
      var ok = true;
      for (var j = 0; j < len; j++) if (bk[bk.length - len + j] !== pk[j]) { ok = false; break; }
      if (ok) { k = len; break; }
    }
    if (k >= pk.length) return ba;                                     // 조각 전체가 이미 겹쳐 있음
    if (k > 0) return collapseSpeechDup(bw.concat(pw.slice(k)).join(' '));
    return collapseSpeechDup(ba + ' ' + pi);
  }
  function combineSpeech(finalText, interimText) {
    return collapseSpeechDup(mergeSpeechText(finalText, interimText));
  }
  // 문장부호 없이 들어오는 음성 인식 결과에 어미(…어요/…합니다 등) 뒤 마침표를 넣어 문장으로 나눠 준다.
  // 분석기가 말을 문장 단위로 나눠 읽을 수 있게 하기 위한 것이고, 화면에 보여 주는 말은 그대로 둔다.
  function markSpeechBoundaries(text) {
    var s = String(text == null ? '' : text).replace(/\s+/g, ' ').trim();
    return s.replace(/((?:어요|아요|여요|해요|예요|이에요|네요|군요|지요|고요|구요|래요|대요|까요|습니다|합니다|됩니다|입니다|있습니다|없습니다|아닙니다|랍니다|이다|한다|했다|됐다|갔다|왔다|있다|없다))(?=\s+)/g, '$1.');
  }

  function setVoiceStatus(text, kind) {
    voiceStatus.textContent = text;
    voiceStatus.dataset.kind = kind || 'idle';
  }
  function renderLive(finalText, interim) {
    if (!finalText && !interim) { liveText.hidden = true; liveText.innerHTML = ''; return; }
    liveText.hidden = false;
    liveText.innerHTML = (finalText ? '<span class="final">' + escHtml(finalText) + '</span>' : '') +
      (interim ? (finalText ? ' ' : '') + '<span class="interim">' + escHtml(interim) + '</span>' : '');
    liveText.scrollTop = liveText.scrollHeight;
  }
  function showFieldLive(key, text) {
    var el = document.querySelector('#paper-' + state.formId + ' .cell-live[data-live="' + key + '"]');
    if (!el) return;
    if (text) { el.hidden = false; el.textContent = '듣는 중(정지 후 반영): ' + text; }
    else { el.hidden = true; el.textContent = ''; }
  }
  function markActiveMic() {
    var ths = document.querySelectorAll('.paper th.lbl');
    for (var i = 0; i < ths.length; i++) {
      var th = ths[i];
      var btn = th.querySelector('.lbl-mic');
      var txt = th.querySelector('.lbl-text');
      var inCur = th.closest('.paper').id === 'paper-' + state.formId;
      var on = inCur && voice.mode === 'field' && th.dataset.lbl === voice.fieldKey;
      th.classList.toggle('is-rec', on);
      if (btn) {
        btn.setAttribute('aria-pressed', on ? 'true' : 'false');
        var label = txt ? txt.textContent : '';
        btn.setAttribute('aria-label', on ? label + ' 칸 말하기 끝 · 정리하기' : label + ' 칸에 말로 입력');
      }
    }
    bigMic.classList.toggle('is-rec', voice.mode === 'all');
    bigMic.classList.toggle('is-disabled', !speechSupported);
    if (voiceCard) voiceCard.classList.toggle('mic-rec', voice.mode === 'all');
    if (bigMicText) bigMicText.hidden = voice.mode !== 'all';
  }
  function setListeningUI() {
    document.body.classList.add('is-listening');
    bigMic.setAttribute('aria-pressed', voice.mode === 'all' ? 'true' : 'false');
    bigMic.setAttribute('aria-label', voice.mode === 'all' ? '말하기 끝 · 정리하기' : '전체 말로 채우기 시작');
    if (voice.mode === 'all') {
      setVoiceStatus('듣고 있어요… 다 말씀하셨으면 ‘말하기 끝 · 정리하기’를 누르세요', 'live');
    } else if (voice.mode === 'field') {
      var f = fieldByKey(currentForm(), voice.fieldKey);
      setVoiceStatus('‘' + (f ? f.label : '') + '’ 칸에 듣고 있어요… 말씀을 마치고 라벨의 ‘말하기 끝’을 누르면 정리해 넣어요', 'live');
    }
    markActiveMic();
  }
  function resetVoiceUI(keepStatus) {
    document.body.classList.remove('is-listening');
    bigMic.setAttribute('aria-pressed', 'false');
    bigMic.setAttribute('aria-label', '전체 말로 채우기 시작');
    if (bigMicText) bigMicText.hidden = true;
    markActiveMic();
    var lives = document.querySelectorAll('.cell-live');
    for (var i = 0; i < lives.length; i++) { lives[i].hidden = true; lives[i].textContent = ''; }
    if (voice.transcript) renderLive(voice.transcript, ''); else { liveText.hidden = true; liveText.innerHTML = ''; }
    if (!keepStatus) setVoiceStatus(speechSupported ? '마이크를 누르고 말씀하세요' : '이 브라우저에서는 음성 인식을 쓸 수 없어요', speechSupported ? 'idle' : 'error');
  }
  function detach(rec) {
    if (!rec) return;
    rec.onstart = null; rec.onresult = null; rec.onerror = null; rec.onend = null;
  }
  // 녹음을 취소한다(결과 반영 안 함) — 탭 이동, 다른 마이크 시작 등
  function stopVoice() {
    clearTimeout(voice.stopTimer);
    voice.want = false; voice.stopPending = false;
    var rec = voice.rec; voice.rec = null;
    voice.mode = null; voice.fieldKey = null; voice.interim = '';
    detach(rec);
    if (rec) { try { rec.stop(); } catch (e) {} }
    resetVoiceUI();
  }
  function handleSpeechError(code) {
    voice.error = code;
    if (code !== 'no-speech' && code !== 'aborted') voice.want = false;
    setVoiceStatus(SPEECH_ERRORS[code] || ('음성 인식 중 문제가 생겼어요 (' + code + '). 다시 시도하거나 받아쓰기 붙여넣기를 이용해 주세요.'), 'error');
    if (code === 'no-speech') showToast('소리가 잘 들리지 않았어요. 다시 말씀해 주세요.');
    else if (code !== 'aborted') showToast('음성 인식에 문제가 생겼어요. 안내를 확인해 주세요.');
  }
  // 사용자가 정지 버튼(‘말하기 끝 · 정리하기’ / 칸 라벨 🎤의 ‘말하기 끝’)을 누르면
  // 그때까지 들린 내용을 멈추고, onend에서 딱 한 번 정리해 반영한다.
  function requestStopVoice() {
    if (!voice.rec || !voice.want) return;
    voice.want = false;
    voice.stopPending = true;
    var rec = voice.rec;
    setVoiceStatus('말하기를 마치고 정리하는 중…', 'live');
    clearTimeout(voice.stopTimer);
    voice.stopTimer = setTimeout(function () {
      if (voice.rec === rec && voice.stopPending) {
        detach(rec);
        finishVoiceSession(true);
      }
    }, 900);
    try { rec.stop(); } catch (e) {
      detach(rec);
      finishVoiceSession(true);
    }
  }
  // onresult: 표 셀은 절대 건드리지 않고, 들리는 글만 합쳐 미리보기에 보여 준다.
  // Android Chrome이 ev.results를 매번 전부 다시 보내므로 모든 항목을 훑되, 겹침·중복은 mergeSpeechText가 버린다.
  function onSpeechResult(rec, fieldKey) {
    return function (ev) {
      if (voice.rec !== rec) return;
      var rs = (ev && ev.results) || [];
      var interim = '';
      for (var i = 0; i < rs.length; i++) {
        var res = rs[i];
        if (!res) continue;
        var t = (res[0] && res[0].transcript || '').trim();
        if (!t) continue;
        if (res.isFinal) voice.transcript = mergeSpeechText(voice.transcript, t);
        else interim = mergeSpeechText(interim, t);
      }
      voice.interim = collapseSpeechDup(interim);
      var combined = mergeSpeechText(voice.transcript, voice.interim);
      var rest = '';
      if (combined.length > voice.transcript.length && combined.indexOf(voice.transcript) === 0) {
        rest = combined.slice(voice.transcript.length).trim();
      } else if (!voice.transcript) {
        rest = combined;
      }
      renderLive(voice.transcript, rest);
      if (fieldKey) showFieldLive(fieldKey, combined);
    };
  }
  function onSpeechEnd(rec) {
    return function () {
      if (voice.rec !== rec) return;
      if (voice.stopPending) { finishVoiceSession(true); return; }
      // Android 침묵 타임아웃으로 세션이 끊겼을 때: 남은 interim을 final에 안전하게 합쳐 두고 자동 재시작
      voice.transcript = combineSpeech(voice.transcript, voice.interim);
      voice.interim = '';
      if (voice.want && voice.restarts < 60) {
        voice.restarts++;
        renderLive(voice.transcript, '');
        try { rec.start(); return; } catch (e) { /* 아래에서 마무리 */ }
      }
      var shouldApply = voice.want;
      voice.want = false;
      finishVoiceSession(shouldApply);
    };
  }
  // 녹음이 끝난 뒤 딱 한 번: 남은 interim 합치기 → 연속 중복 정리 → 서식에 반영
  function finishVoiceSession(apply) {
    clearTimeout(voice.stopTimer);
    var mode = voice.mode, fieldKey = voice.fieldKey;
    var form = currentForm();
    var text = combineSpeech(voice.transcript, voice.interim);
    voice.transcript = text; voice.interim = '';
    voice.rec = null; voice.want = false; voice.stopPending = false;
    voice.mode = null; voice.fieldKey = null;
    resetVoiceUI(true);
    if (apply) {
      if (!text) {
        setVoiceStatus(speechSupported ? '들은 말이 없어요. 마이크를 누르고 다시 말씀해 주세요' : '이 브라우저에서는 음성 인식을 쓸 수 없어요', speechSupported ? 'idle' : 'error');
        showToast('들은 내용이 없어요. 마이크를 누르고 다시 말씀해 주세요.');
        return;
      }
      if (mode === 'field' && fieldKey) {
        var fd = fieldByKey(form, fieldKey);
        if (fd) {
          showFieldLive(fieldKey, '');
          commitFieldDictation(form, fd, text);
          setVoiceStatus('‘' + fd.label + '’ 칸에 정리해서 넣었어요. 다시 말하려면 🎤를 누르세요', 'idle');
        }
        return;
      }
      var filled = applyAnalysis(markSpeechBoundaries(text), { scroll: true, raw: text });
      if (filled && filled.length) {
        setVoiceStatus('말씀하신 내용을 정리해서 넣었어요. 다시 말하려면 마이크를 누르세요', 'idle');
      } else {
        setVoiceStatus('정리할 내용을 찾지 못했어요. 조금 더 구체적으로 말씀해 보세요', 'error');
        showToast('정리할 내용을 찾지 못했어요. 다시 말해 보세요.');
      }
      return;
    }
    if (voice.error) return;   // 오류 안내 문구는 그대로 둔다
    setVoiceStatus(speechSupported ? '마이크를 누르고 말씀하세요' : '이 브라우저에서는 음성 인식을 쓸 수 없어요', speechSupported ? 'idle' : 'error');
  }
  function showUnsupported() {
    unsupportedNotice.hidden = false;
    bigMic.classList.add('is-disabled');
  }
  function needSpeech() {
    if (speechSupported) return true;
    showUnsupported();
    setVoiceStatus('이 브라우저에서는 음성 인식을 쓸 수 없어요. ‘받아쓴 글로 붙여넣기’를 이용해 주세요.', 'error');
    try { pasteBox.open = true; } catch (e) {}
    if (voiceCard.getBoundingClientRect().top < 0) voiceCard.scrollIntoView({ block: 'start', behavior: 'smooth' });
    return false;
  }

  function cleanForField(fd, text) {
    var raw = String(text || '').trim();
    if (!raw) return '';
    if (fd.type === 'date') {
      var tm = extractTemporal(raw, new Date());
      var disp = temporalDisplay(tm);
      if (disp) return disp;
    }
    if (fd.key === 'place') {
      var pl = extractPlace(raw);
      if (pl) return pl.place;
    }
    if (fd.key === 'attendees') {
      var ppl = extractPeople(raw);
      if (ppl.length) return ppl.map(function (p) { return p.display; }).join(', ');
    }
    if (fd.key === 'who') {
      var w = extractWho(raw);
      if (w && w.who) return w.who;
    }
    return tidyReport(raw);
  }

  // 문장부호 없이 들어오는 음성 인식 결과를 어미(…어요/…합니다 등) 뒤의 공백에서도 문장으로 나눈다.
  function splitSpokenSentences(text) {
    var out = splitSentences(markSpeechBoundaries(text));
    if (!out.length) out = [String(text || '').trim()];
    return out.filter(Boolean);
  }

  // 칸별 🎤: 녹음을 마치고 정지했을 때 모인 최종 텍스트를 칸에 딱 한 번만 반영한다.
  function commitFieldDictation(form, fd, text) {
    var cur = String(state.values[form.id][fd.key] || '').trim();
    var first = voice.fieldFirst;
    voice.fieldFirst = false;
    var parts = splitSpokenSentences(text);
    if (!parts.length) parts = [text];
    var lines = [];
    parts.forEach(function (p) {
      var line = cleanForField(fd, p);
      if (line) lines.push(line);
    });
    if (!lines.length) return;
    var next;
    if (fd.long) {
      var adds = lines.map(function (l) { return fd.key === 'actions' ? l : '- ' + l; });
      if (first) {
        next = adds.join('\n');
      } else {
        var have = cur ? cur.split('\n') : [];
        adds.forEach(function (a) { if (have.indexOf(a) < 0) have.push(a); });
        next = have.join('\n');
      }
    } else {
      var joined = lines.join(', ');
      next = first ? joined : (cur ? cur + ', ' + joined : joined);
    }
    setFieldValue(form.id, fd.key, next);
    flashCell(form.id, fd.key);
    showResult(text, form, [fd.key], 'field');
    showToast('‘' + fd.label + '’ 칸에 ' + (first ? '새로 ' : '이어서 ') + '정리했어요');
  }

  function startAllMic() {
    if (!needSpeech()) return;
    if (voice.mode === 'all' && (voice.want || voice.stopPending)) { if (voice.want) requestStopVoice(); return; }
    stopVoice();
    voice.mode = 'all'; voice.want = true; voice.stopPending = false; voice.fieldKey = null;
    voice.restarts = 0; voice.transcript = ''; voice.interim = ''; voice.fieldFirst = false; voice.filledAll = []; voice.error = null;
    liveText.hidden = true; liveText.innerHTML = '';
    hideResult();
    setVoiceStatus('마이크를 준비하고 있어요…', 'live');

    var rec = new SR();
    voice.rec = rec;
    rec.lang = 'ko-KR';
    rec.continuous = true;
    rec.interimResults = true;
    rec.maxAlternatives = 1;

    rec.onstart = function () { if (voice.rec === rec) setListeningUI(); };
    rec.onresult = onSpeechResult(rec, null);      // 녹음 중에는 표 셀을 건드리지 않는다
    rec.onerror = function (ev) { if (voice.rec === rec) handleSpeechError(ev.error); };
    rec.onend = onSpeechEnd(rec);
    try { rec.start(); } catch (e) { handleSpeechError('start-failed'); }
    setListeningUI();
  }

  function startFieldMic(key) {
    if (!needSpeech()) return;
    if (voice.mode === 'field' && voice.fieldKey === key && (voice.want || voice.stopPending)) { if (voice.want) requestStopVoice(); return; }
    stopVoice();
    var form = currentForm();
    var fd = fieldByKey(form, key);
    if (!fd) return;
    voice.mode = 'field'; voice.want = true; voice.stopPending = false; voice.fieldKey = key; voice.restarts = 0; voice.fieldFirst = true;
    voice.transcript = ''; voice.interim = ''; voice.error = null;
    liveText.hidden = true; liveText.innerHTML = '';
    hideResult();
    setVoiceStatus('‘' + fd.label + '’ 칸에 듣고 있어요… 말씀을 마치고 라벨의 ‘말하기 끝’을 누르면 정리해 넣어요', 'live');

    var rec = new SR();
    voice.rec = rec;
    rec.lang = 'ko-KR';
    rec.continuous = true;
    rec.interimResults = true;
    rec.maxAlternatives = 1;

    rec.onstart = function () { if (voice.rec === rec) setListeningUI(); };
    rec.onresult = onSpeechResult(rec, key);      // 녹음 중에는 해당 칸의 값을 건드리지 않는다
    rec.onerror = function (ev) { if (voice.rec === rec) handleSpeechError(ev.error); };
    rec.onend = onSpeechEnd(rec);
    try { rec.start(); } catch (e) { handleSpeechError('start-failed'); }
    setListeningUI();
  }

  function distributePaste() {
    var text = pasteText.value.trim();
    if (!text) { showToast('붙여넣을 글이 비어 있어요.'); return; }
    var filled = applyAnalysis(text, { scroll: true });
    if (!filled.length) showToast('정리할 내용을 찾지 못했어요. 조금 더 길게 붙여넣어 보세요.');
    else showToast('알맞은 칸에 자동으로 정리했어요.');
    try { pasteText.value = ''; } catch (e) {}
  }

  /* =========================================================================
     문서 출력 (한글 .hwpx / PDF 미리보기 · 인쇄)
     ========================================================================= */
  function downloadHwpx() {
    var form = currentForm();
    try {
      var doc = { title: form.title, titlePlain: form.titlePlain, fileBase: form.fileBase, columns: COLS, layout: form.layout };
      var bytes = window.VF_HWPX.build(doc, state.values[form.id], new Date());
      var blob = new Blob([bytes], { type: 'application/hwp+zip' });
      var name = form.fileBase + '_' + dateStamp(new Date()) + '.hwpx';
      var url = URL.createObjectURL(blob);
      var a = document.createElement('a');
      a.href = url; a.download = name; a.style.display = 'none';
      document.body.appendChild(a);
      a.click();
      setTimeout(function () { URL.revokeObjectURL(url); if (a.parentNode) a.parentNode.removeChild(a); }, 6000);
      var saved = snapshotForm(form.id, 'hwpx');
      showToast('‘' + name + '’ 파일을 저장했어요' + (saved ? ' · 지난 기록에도 담았어요' : ''));
    } catch (e) {
      showToast('한글 파일을 만드는 중 문제가 생겼어요: ' + (e && e.message ? e.message : e));
    }
  }

  function sheetHTML(form, values) {
    var rows = form.layout.map(function (items) {
      var cells = items.map(function (it) {
        var v = String(values[it.key] == null ? '' : values[it.key]).trim();
        var spanAttr = it.span > 1 ? ' colspan="' + it.span + '"' : '';
        var body = v ? escHtml(v).replace(/\r?\n/g, '<br>') : '&nbsp;';
        return '<th scope="row">' + escHtml(it.label) + '</th><td' + spanAttr + '>' + body + '</td>';
      }).join('');
      return '<tr>' + cells + '</tr>';
    }).join('');
    var d = new Date();
    var stamp = d.getFullYear() + '. ' + (d.getMonth() + 1) + '. ' + d.getDate() + '.';
    return '<div class="sheet-title">' + escHtml(form.title) + '</div>' +
      '<table class="sheet-table"><colgroup><col class="c1"><col class="c2"><col class="c3"><col class="c4"></colgroup><tbody>' + rows + '</tbody></table>' +
      '<div class="sheet-foot">' +
      '<div class="sheet-foot-row"><span><span class="sheet-brand">' + escHtml(APP_NAME) + '</span> · ' + escHtml(form.titlePlain) + '</span><span>' + stamp + ' 작성</span></div>' +
      '<div class="sheet-foot-sub">이 문서는 내 기기에서만 처리되는 무료 문서 도구로 만들었습니다.</div>' +
      '</div>';
  }

  function openPreview() {
    var form = currentForm();
    var html = sheetHTML(form, state.values[form.id] || {});
    previewSheet.innerHTML = html;
    printArea.innerHTML = '<div class="sheet">' + html + '</div>';
    previewModal.hidden = false;
    document.body.classList.add('modal-open');
    modalBody.scrollTop = 0;
    fitSheet();
    try { $('closePreviewTop').focus(); } catch (e) {}
  }
  function fitSheet() {
    if (!previewSheet) return;
    var w = previewSheet.getBoundingClientRect().width;
    if (w > 0) previewSheet.style.minHeight = Math.round(w * 297 / 210) + 'px';
  }
  function closePreview() {
    previewModal.hidden = true;
    document.body.classList.remove('modal-open');
  }
  function doPrint() {
    if (!printArea.innerHTML) printArea.innerHTML = '<div class="sheet">' + previewSheet.innerHTML + '</div>';
    var saved = snapshotForm(state.formId, 'pdf');
    if (saved) showToast('PDF 인쇄 전에 지난 기록에도 담았어요');
    window.print();
  }

  /* =========================================================================
     탭 전환 · 설정 · 이벤트
     ========================================================================= */
  var TAB_IDS = ['meeting', 'trip', 'daily', 'settings'];

  function setTab(id, initial) {
    if (TAB_IDS.indexOf(id) < 0) id = FORMS[0].id;
    var isSettings = (id === 'settings');
    if (!initial) stopVoice();
    if (!isSettings) state.formId = id;
    state.tab = id;
    FORMS.forEach(function (f) {
      var on = !isSettings && f.id === id;
      var panel = document.getElementById('panel-' + f.id);
      var tab = document.getElementById('tab-' + f.id);
      if (panel) panel.hidden = !on;
      if (tab) {
        tab.classList.toggle('is-active', on);
        tab.setAttribute('aria-selected', on ? 'true' : 'false');
        tab.tabIndex = on ? 0 : -1;
      }
    });
    var sp = document.getElementById('panel-settings');
    var st = document.getElementById('tab-settings');
    if (sp) sp.hidden = !isSettings;
    if (st) {
      st.classList.toggle('is-active', isSettings);
      st.setAttribute('aria-selected', isSettings ? 'true' : 'false');
      st.tabIndex = isSettings ? 0 : -1;
    }
    document.body.classList.toggle('settings-open', isSettings);
    [voiceCard, $('outCard'), document.querySelector('.privacy-note')].forEach(function (el) { if (el) el.hidden = isSettings; });
    if (isSettings) {
      fillSettingsInputs();
      return;
    }
    var form = currentForm();
    voiceHint.textContent = form.speechHint;
    pasteText.placeholder = form.pastePlaceholder;
    voice.transcript = ''; voice.interim = '';
    liveText.hidden = true; liveText.innerHTML = '';
    hideResult();
    autosizeForm(form);
    fillWhoFromSettings(form.id);
    if (!voice.want) setVoiceStatus(speechSupported ? '마이크를 누르고 말씀하세요' : '이 브라우저에서는 음성 인식을 쓸 수 없어요', 'idle');
    scheduleSave();
  }

  function fillSettingsInputs() {
    var org = $('setOrg'), name = $('setName');
    if (org) org.value = state.settings.org || '';
    if (name) name.value = state.settings.name || '';
    updateSettingsPreview();
  }
  function updateSettingsPreview() {
    var org = ($('setOrg') && $('setOrg').value || '').trim();
    var name = ($('setName') && $('setName').value || '').trim();
    var el = $('setPreview');
    if (el) el.textContent = (org || name) ? [org, name].filter(Boolean).join(' ') : '—';
  }
  function saveSettings() {
    var org = ($('setOrg') && $('setOrg').value || '').trim().slice(0, 40);
    var name = ($('setName') && $('setName').value || '').trim().slice(0, 20);
    state.settings.org = org;
    state.settings.name = name;
    persist();
    fillWhoFromSettings('trip');
    fillWhoFromSettings('daily');
    updateSettingsPreview();
    showToast('소속·성명이 저장됐어요');
  }

  function markTargetCell(ta) {
    setTargetLabel(ta ? ta.dataset.key : null);
  }

  var resetTimers = {};
  var delTimers = {};

  function bindEvents() {
    // 탭
    document.querySelectorAll('.tab').forEach(function (tab) {
      tab.addEventListener('click', function () { setTab(tab.dataset.tab || tab.dataset.form); });
      tab.addEventListener('keydown', function (e) {
        if (e.key !== 'ArrowRight' && e.key !== 'ArrowLeft') return;
        var cur = tab.dataset.tab || tab.dataset.form;
        var idx = TAB_IDS.indexOf(cur);
        var next = (idx + (e.key === 'ArrowRight' ? 1 : TAB_IDS.length - 1)) % TAB_IDS.length;
        var nextTab = document.getElementById('tab-' + TAB_IDS[next]);
        if (nextTab) { nextTab.focus(); setTab(TAB_IDS[next]); }
      });
    });

    // 칸 직접 수정 · 포커스 표시
    document.addEventListener('input', function (e) {
      var t = e.target;
      if (!t || !t.classList || !t.classList.contains('cell-input')) return;
      var panel = t.closest('.form-panel');
      var formId = panel ? panel.dataset.form : state.formId;
      if (!state.values[formId]) state.values[formId] = {};
      state.values[formId][t.dataset.key] = t.value;
      autosizeCell(t);
      var td = t.closest('td.cell');
      if (td) td.classList.remove('is-filled');
      scheduleSave();
    });
    document.addEventListener('focusin', function (e) {
      var ta = e.target && e.target.closest ? e.target.closest('.cell-input') : null;
      if (ta) markTargetCell(ta);
    });
    document.addEventListener('focusout', function (e) {
      var ta = e.target && e.target.closest ? e.target.closest('.cell-input') : null;
      if (!ta) return;
      setTimeout(function () {
        var a = document.activeElement;
        if (!a || !a.classList || !a.classList.contains('cell-input')) setTargetLabel(null);
      }, 0);
    });

    // 클릭: 라벨 🎤 / 기록 / 필터 / 삭제 등
    document.addEventListener('click', function (e) {
      var t = e.target;
      if (!t || !t.closest) return;
      var mic = t.closest('.lbl-mic');
      if (mic) { startFieldMic(mic.dataset.mic); return; }

      var act = t.closest('[data-act]');
      if (act) {
        var kind = act.dataset.act;
        var formId = act.dataset.form || state.formId;
        if (kind === 'sample') { sampleForm(formId); return; }
        if (kind === 'reset') {
          if (act.classList.contains('is-confirm')) {
            act.classList.remove('is-confirm');
            act.textContent = '초기화';
            clearTimeout(resetTimers[formId]);
            clearForm(formId);
          } else {
            act.classList.add('is-confirm');
            act.textContent = '정말 지울까요?';
            clearTimeout(resetTimers[formId]);
            resetTimers[formId] = setTimeout(function () {
              act.classList.remove('is-confirm');
              act.textContent = '초기화';
            }, 4000);
          }
          return;
        }
        if (kind === 'save-history') {
          state.formId = formId;
          if (!hasContent(formId)) { showToast('먼저 말로 채우거나 칸에 적어 주세요.'); return; }
          var ent = snapshotForm(formId, 'manual');
          showToast(ent ? '지난 기록에 저장했어요 (' + history.length + '건)' : '저장할 내용이 없어요.');
          return;
        }
        if (kind === 'history') { state.formId = formId; openHistory(); return; }
      }

      var hf = t.closest('.hfilter');
      if (hf) { historyFilter = hf.dataset.filter; renderHistory(); return; }
      var hl = t.closest('[data-hist-load]');
      if (hl) { loadHistoryEntry(hl.dataset.histLoad); return; }
      var hd = t.closest('[data-hist-del]');
      if (hd) {
        var id = hd.dataset.histDel;
        if (hd.classList.contains('is-confirm')) {
          hd.classList.remove('is-confirm');
          clearTimeout(delTimers[id]);
          deleteHistoryEntry(id);
        } else {
          hd.classList.add('is-confirm');
          hd.textContent = '정말 삭제?';
          clearTimeout(delTimers[id]);
          delTimers[id] = setTimeout(function () {
            hd.classList.remove('is-confirm');
            hd.textContent = '삭제';
          }, 4000);
        }
        return;
      }
    });

    bigMic.addEventListener('click', startAllMic);
    distributeBtn.addEventListener('click', distributePaste);
    downloadBtn.addEventListener('click', downloadHwpx);
    openPreviewBtn.addEventListener('click', openPreview);
    printBtn.addEventListener('click', doPrint);
    $('closePreviewTop').addEventListener('click', closePreview);
    $('closePreviewBottom').addEventListener('click', closePreview);
    previewModal.addEventListener('click', function (e) { if (e.target === previewModal) closePreview(); });
    $('closeHistoryTop').addEventListener('click', closeHistory);
    $('closeHistoryBottom').addEventListener('click', closeHistory);
    historyModal.addEventListener('click', function (e) { if (e.target === historyModal) closeHistory(); });
    document.addEventListener('keydown', function (e) {
      if (e.key !== 'Escape') return;
      if (!previewModal.hidden) closePreview();
      else if (!historyModal.hidden) closeHistory();
    });
    window.addEventListener('resize', function () {
      if (!previewModal.hidden) fitSheet();
      clearTimeout(window._vfResizeT);
      window._vfResizeT = setTimeout(function () { autosizeForm(currentForm()); }, 120);
    });
    window.addEventListener('beforeunload', persist);

    // 설정 화면
    var so = $('setOrg'), sn = $('setName');
    if (so) so.addEventListener('input', updateSettingsPreview);
    if (sn) sn.addEventListener('input', updateSettingsPreview);
    if ($('saveSettings')) $('saveSettings').addEventListener('click', saveSettings);
    if ($('backToForm')) $('backToForm').addEventListener('click', function () { setTab(state.formId); });
  }

  function registerSW() {
    if (!('serviceWorker' in navigator)) return;
    if (location.protocol !== 'http:' && location.protocol !== 'https:') return;
    window.addEventListener('load', function () {
      navigator.serviceWorker.register('./sw.js').catch(function () { /* 오프라인 캐시는 없어도 앱은 동작 */ });
    });
  }

  function init() {
    voiceCard = $('voiceCard'); bigMic = $('bigMic'); bigMicText = $('bigMicText'); voiceStatus = $('voiceStatus'); voiceHint = $('voiceHint');
    liveText = $('liveText'); resultBar = $('resultBar'); resultChips = $('resultChips'); resultRaw = $('resultRaw');
    unsupportedNotice = $('unsupportedNotice'); pasteBox = $('pasteBox'); pasteText = $('pasteText');
    distributeBtn = $('distributeBtn');
    downloadBtn = $('downloadHwpx'); openPreviewBtn = $('openPreview');
    previewModal = $('previewModal'); previewSheet = $('previewSheet'); printArea = $('printArea'); modalBody = $('modalBody'); printBtn = $('printBtn');
    historyModal = $('historyModal'); historyList = $('historyList'); historyEmpty = $('historyEmpty'); historyCountPill = $('historyCountPill');
    toast = $('toast');

    var storeLink = $('storeLink');
    if (storeLink) storeLink.href = STORE_URL;

    buildPanels();
    bindEvents();
    restore();
    loadHistoryStore();
    updateHistoryCounts();

    FORMS.forEach(function (f) {
      f.fields.forEach(function (fd) {
        var el = inputEl(f.id, fd.key);
        if (el) el.value = state.values[f.id][fd.key] || '';
      });
    });
    // 저장해 둔 소속·성명을 출장보고서·업무일지 '소속/성명' 칸에 자동 반영
    fillWhoFromSettings('trip');
    fillWhoFromSettings('daily');

    var qp = null;
    try { qp = new URLSearchParams(location.search).get('form'); } catch (e) {}
    var start = (qp && getForm(qp)) ? qp : state.formId;
    setTab(start, true);
    if (!speechSupported) showUnsupported();
    registerSW();
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();

  // 테스트·검증에서 쓸 수 있게 최소한의 내부 함수만 노출
  window.VF_APP = {
    analyzeText: analyzeText, tidyReport: tidyReport, extractTemporal: extractTemporal,
    temporalDisplay: temporalDisplay, findDateSpan: findDateSpan, scanDates: scanDates,
    extractPlace: extractPlace, extractPeople: extractPeople, extractWho: extractWho,
    splitClauses: splitClauses, splitSentences: splitSentences,
    mergeSpeechText: mergeSpeechText, collapseSpeechDup: collapseSpeechDup, combineSpeech: combineSpeech,
    markSpeechBoundaries: markSpeechBoundaries,
    sheetHTML: sheetHTML, FORMS: FORMS, state: state,
    getHistory: function () { return history.slice(); },
    snapshotForm: snapshotForm,
    get voice() { return voice; },
    get speechSupported() { return speechSupported; }
  };
})();
