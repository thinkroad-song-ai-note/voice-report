/* 말로 쓰는 보고서 — 앱 로직 (음성 입력 · 규칙 기반 항목 나누기 · 임시저장 · 문서 출력)
 * 서버 없음 · 외부 요청 없음 · AI API 없음
 */
(function () {
  'use strict';

  var APP_NAME = '말로 쓰는 보고서';
  var STORE_URL = 'https://m.smartstore.naver.com/songstaystudio/products/13973444088';
  var STORAGE_KEY = 'malro-report.v1';
  var COLS = [9000, 12500, 7500, 13233];

  /* =========================================================================
     양식 정의 (3종)
     ========================================================================= */
  var FORMS = [
    {
      id: 'meeting', tab: '회의록', title: '회 의 록', titlePlain: '회의록', fileBase: '회의록',
      desc: '회의명·일시·참석자와 안건, 논의·결정·후속 조치를 회의록 표로 정리해요.',
      speechHint: '이렇게 말해 보세요 — “회의명은 12월 정기 운영위원회의, 일시는 12월 26일 오후 3시, 장소는 본관 3층 회의실, 참석자는 김민수 박지영 이철호…”',
      pastePlaceholder: '회의명은 12월 정기 운영위원회의, 일시는 12월 26일 오후 3시, 장소는 본관 3층 회의실, 참석자는 김민수 박지영 이철호, 안건은 결산안과 내년 사업계획, 논의 내용은 …, 결정 사항은 …, 향후 조치는 …',
      fields: [
        { key: 'name', label: '회의명', long: false, ph: '예) 12월 정기 운영위원회의', keys: ['회의명', '회의 이름', '회의 제목', '회의는'] },
        { key: 'datetime', label: '일시', long: false, ph: '예) 2026년 12월 26일(토) 15:00~16:20', keys: ['일시', '회의 일시', '날짜와 시간', '날짜 및 시간', '날짜'] },
        { key: 'place', label: '장소', long: false, ph: '예) 본관 3층 회의실', keys: ['장소', '회의 장소'] },
        { key: 'attendees', label: '참석자', long: false, ph: '예) 김민수 위원장, 박지영 부위원장, 이철호 총무', keys: ['참석자', '참석 인원', '참석자 명단', '참석'] },
        { key: 'agenda', label: '안건', long: true, ph: '예) 1. 2026년 사업 결산(안)\n2. 2027년 사업 계획(안)', keys: ['안건', '회의 안건', '안건명'] },
        { key: 'discussion', label: '논의 내용', long: true, ph: '예) 결산안을 항목별로 검토하였으며 …', keys: ['논의 내용', '논의 사항', '논의한 내용', '토의 내용', '토론 내용'] },
        { key: 'decisions', label: '결정 사항', long: true, ph: '예) 1. 결산안은 서면 결의로 확정한다.', keys: ['결정 사항', '결정사항', '결정한 사항', '의결 사항', '결정 내용', '결정된 내용'] },
        { key: 'actions', label: '향후 조치/담당', long: true, ph: '예) 총무(이철호): 증빙 자료 보완 제출(~1.9.)', keys: ['향후 조치', '향후조치', '향후 조치 사항', '후속 조치', '후속조치', '조치 사항', '담당자'] }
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
      desc: '출장 기간·장소·목적과 활동, 성과, 후속 조치를 출장보고서 표로 정리해요.',
      speechHint: '이렇게 말해 보세요 — “소속과 성명은 교육지원팀 홍길동, 출장 기간은 12월 17일부터 18일까지, 출장지는 서울 연수원, 출장 목적은 직무연수 참석…”',
      pastePlaceholder: '소속과 성명은 교육지원팀 홍길동, 출장 기간은 12월 17일부터 18일까지, 출장지는 서울 연수원, 출장 목적은 직무연수 참석, 주요 활동 내용은 …, 결과 및 성과는 …, 후속 조치는 …',
      fields: [
        { key: 'who', label: '소속/성명', long: false, ph: '예) 교육지원팀 홍길동', keys: ['소속과 성명', '소속 및 성명', '소속/성명', '소속·성명', '소속과 이름', '소속', '성명', '이름', '작성자'] },
        { key: 'period', label: '출장 기간', long: false, ph: '예) 2026년 12월 17일(목) ~ 12월 18일(금), 1박 2일', keys: ['출장 기간', '출장기간', '출장 일정', '출장 날짜', '기간'] },
        { key: 'place', label: '출장지', long: false, ph: '예) 서울특별시 중구 ○○연수원', keys: ['출장지', '출장 장소', '방문지', '방문한 곳', '출장 지역', '장소'] },
        { key: 'purpose', label: '출장 목적', long: true, ph: '예) 2026년 하반기 직무연수 참석 및 우수 사례 벤치마킹', keys: ['출장 목적', '출장목적', '목적'] },
        { key: 'activities', label: '주요 활동 내용', long: true, ph: '예) 12월 17일(목): 실습 6시간\n12월 18일(금): 사례 발표 및 분임 토의', keys: ['주요 활동 내용', '주요 활동', '활동 내용', '활동 사항', '수행 내용', '주요 내용'] },
        { key: 'results', label: '결과 및 성과', long: true, ph: '예) 수업 자료 제작 절차를 익히고 우수 사례 3건을 확보함', keys: ['결과 및 성과', '결과와 성과', '결과·성과', '성과', '얻은 점', '배운 점'] },
        { key: 'follow', label: '후속 조치', long: true, ph: '예) 1월 중 전 직원 대상 결과 보고회 개최', keys: ['후속 조치', '후속조치', '후속 계획', '향후 조치', '향후 계획', '조치 사항', '후속'] }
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
        period: '2026년 12월 17일(목) ~ 12월 18일(금), 1박 2일',
        place: '서울특별시 중구 한국교원단체총연합회 연수원',
        purpose: '2026년 하반기 교육정보화 담당자 직무연수 참석 및 우수 사례 벤치마킹',
        activities: '12월 17일(목): AI 기반 교수학습 자료 제작 실습 6시간\n12월 18일(금): 디지털 시민성 교육 운영 사례 발표 및 분임 토의 참석',
        results: '우리 기관에 적용 가능한 AI 활용 수업 자료 제작 절차를 익혔으며, 타 기관의 우수 운영 사례 3건을 확보하여 내년도 연수 계획 수립에 활용할 수 있게 되었다.',
        follow: '2027년 1월 중 전 직원 대상 연수 결과 보고회 개최(교육지원팀 주관) 및 AI 활용 자료 제작 매뉴얼 배포'
      }
    },
    {
      id: 'daily', tab: '업무일지', title: '업 무 일 지', titlePlain: '업무일지', fileBase: '업무일지',
      desc: '오늘 한 일, 마친 일, 진행 중인 일과 이슈, 내일 계획을 업무일지 표로 정리해요.',
      speechHint: '이렇게 말해 보세요 — “작성일은 12월 26일, 소속과 성명은 교육지원팀 홍길동, 금일 주요 업무는 결산 자료 정리, 완료 사항은 …, 내일 계획은 …”',
      pastePlaceholder: '작성일은 12월 26일, 소속과 성명은 교육지원팀 홍길동, 금일 주요 업무는 결산 자료 정리와 사업계획 초안 작성, 완료 사항은 …, 진행 중 이슈는 …, 내일 계획은 …, 특이 사항은 …',
      fields: [
        { key: 'date', label: '작성일', long: false, ph: '예) 2026년 12월 26일(토)', keys: ['작성일', '작성 날짜', '작성일자', '오늘 날짜', '날짜', '일자'] },
        { key: 'who', label: '소속/성명', long: false, ph: '예) 교육지원팀 홍길동', keys: ['소속과 성명', '소속 및 성명', '소속/성명', '소속·성명', '소속과 이름', '소속', '성명', '이름', '작성자'] },
        { key: 'today', label: '금일 주요 업무', long: true, ph: '예) 1. 2026년 교육사업 결산 자료 정리\n2. 2027년 사업계획(안) 초안 작성', keys: ['금일 주요 업무', '금일 주요업무', '오늘 주요 업무', '오늘 주요업무', '오늘 한 업무', '오늘 업무', '금일 업무', '주요 업무', '한 일'] },
        { key: 'done', label: '완료 사항', long: true, ph: '예) 결산 자료 정리 완료(증빙 12건 확인)', keys: ['완료 사항', '완료사항', '완료한 사항', '완료한 일', '마친 일'] },
        { key: 'issue', label: '진행 중/이슈', long: true, ph: '예) 사업계획(안) 초안 작성 중(70%), 예산 미확정으로 일정 조정 어려움', keys: ['진행 중인 일', '진행 중 사항', '진행 중인 사항', '진행 상황', '진행 중', '이슈', '문제점', '진행중'] },
        { key: 'tomorrow', label: '내일 계획', long: true, ph: '예) 사업계획(안) 초안 마무리 및 팀장 검토 요청', keys: ['내일 계획', '내일 할 일', '내일 일정', '내일 업무', '내일', '향후 계획'] },
        { key: 'notes', label: '특이/건의 사항', long: true, ph: '예) 공유 자료는 공동 폴더에 통일해 올려 주시기를 건의함', keys: ['특이 사항 및 건의 사항', '특이 및 건의 사항', '특이·건의 사항', '특이 사항', '특이사항', '건의 사항', '건의사항', '비고', '메모'] }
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

  var state = { formId: FORMS[0].id, values: {} };
  FORMS.forEach(function (f) { state.values[f.id] = {}; });

  var voice = { mode: null, fieldKey: null, rec: null, want: false, restarts: 0, sessionLastKey: null, transcript: '' };
  var pendingLeftovers = [];
  var lastFilled = [];
  var saveTimer = null;

  /* =========================================================================
     DOM
     ========================================================================= */
  var $ = function (id) { return document.getElementById(id); };
  var voiceCard, bigMic, voiceStatus, voiceHint, liveText, unsupportedNotice, pasteBox, pasteText, distributeBtn;
  var parseResult, parseSummary, leftoverBox, leftoverList;
  var downloadBtn, openPreviewBtn, previewModal, previewSheet, printArea, modalBody, printBtn;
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
     값 · 저장
     ========================================================================= */
  function scheduleSave() {
    clearTimeout(saveTimer);
    saveTimer = setTimeout(persist, 180);
  }
  function persist() {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify({
        v: 1, lastForm: state.formId, values: state.values, savedAt: new Date().toISOString()
      }));
    } catch (e) { /* 저장 공간을 못 쓰는 브라우저에서도 앱은 그대로 동작 */ }
  }
  function restore() {
    try {
      var raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) return;
      var data = JSON.parse(raw);
      if (!data || !data.values) return;
      FORMS.forEach(function (f) {
        var saved = data.values[f.id];
        if (!saved) return;
        f.fields.forEach(function (fd) {
          if (typeof saved[fd.key] === 'string') state.values[f.id][fd.key] = saved[fd.key];
        });
      });
      if (data.lastForm && getForm(data.lastForm)) state.formId = data.lastForm;
    } catch (e) { /* 손상된 저장값은 무시 */ }
  }

  function autosize(el) {
    if (!el || el.tagName !== 'TEXTAREA') return;
    el.style.height = 'auto';
    var h = Math.max(92, Math.min(el.scrollHeight, 520));
    el.style.height = h + 'px';
    el.style.overflowY = el.scrollHeight > 520 ? 'auto' : 'hidden';
  }

  function setFieldValue(formId, key, value) {
    if (!state.values[formId]) state.values[formId] = {};
    state.values[formId][key] = value;
    var el = inputEl(formId, key);
    if (el && el.value !== value) el.value = value;
    if (el) autosize(el);
    scheduleSave();
  }

  function appendValue(formId, key, val) {
    val = String(val == null ? '' : val).trim();
    if (!val) return false;
    var form = getForm(formId);
    var f = fieldByKey(form, key);
    if (!f) return false;
    var cur = String(state.values[formId][key] || '').trim();
    if (cur && cur.indexOf(val) !== -1) return false;
    var sep = f.long ? '\n' : ' ';
    setFieldValue(formId, key, cur ? cur + sep + val : val);
    return true;
  }

  function sampleForm(formId) {
    var form = getForm(formId);
    if (!form) return;
    form.fields.forEach(function (fd) {
      setFieldValue(formId, fd.key, form.sample[fd.key] || '');
    });
    showToast('예시 내용으로 채워 봤어요. 자유롭게 고쳐 보세요.');
  }

  function clearForm(formId) {
    var form = getForm(formId);
    if (!form) return;
    form.fields.forEach(function (fd) { setFieldValue(formId, fd.key, ''); });
    clearParse();
    showToast('‘' + form.tab + '’ 내용을 모두 지웠어요.');
  }

  /* =========================================================================
     음성 → 항목 나누기 (규칙 기반, AI 없음)
     ========================================================================= */
  var CONNECTORS = /^(에서는|에서|으로|에는|은|는|이|가|을|를|의|로|와|과|및|에|하고|도)/;

  function cleanValue(raw) {
    var v = String(raw == null ? '' : raw).replace(/\u00A0/g, ' ');
    // 말할 때 자연스럽게 붙는 조사는 '항목 이름에 바짝 붙어 있을 때만' 떼어 낸다.
    // ("회의명은 12월…" → 은 제거 / "회의명 12월…"·"회의명 이번 주" → 그대로)
    if (!/^\s/.test(v)) v = v.replace(CONNECTORS, '');
    v = v.replace(/^[\s,.;:：·\-–—~]+/, '');
    v = v.replace(/[\s,.;:：·\-–—~]+$/, '');
    v = v.replace(/(입니다|이에요|예요|이네요|이지요|이랍니다|라고요|라고 합니다|라고 해요|라고 함)[\s.!?]*$/, '');
    v = v.replace(/\s+/g, ' ');
    return v.trim();
  }

  function parseSpeech(text, form) {
    text = String(text == null ? '' : text).replace(/\u00A0/g, ' ').replace(/[ \t]+/g, ' ').trim();
    var byKey = {};
    var kws = [];
    form.fields.forEach(function (f) {
      byKey[f.key] = f;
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
          if (prev === '' || /[\s,.;:!?、。·)\]}]/.test(prev)) { hit = kws[j]; break; }
        }
      }
      if (hit) { matches.push({ start: i, end: i + hit.k.length, key: hit.key }); i += hit.k.length; }
      else i++;
    }

    var values = {};
    var lastKey = null;
    var firstStart = matches.length ? matches[0].start : text.length;
    var head = text.slice(0, firstStart).trim();
    for (var m = 0; m < matches.length; m++) {
      var mt = matches[m];
      var nextStart = (m + 1 < matches.length) ? matches[m + 1].start : text.length;
      var val = cleanValue(text.slice(mt.end, nextStart));
      lastKey = mt.key;
      if (!val) continue;
      var f = byKey[mt.key];
      values[mt.key] = values[mt.key] ? values[mt.key] + (f.long ? '\n' : ' ') + val : val;
    }
    if (!matches.length) lastKey = null;
    return { values: values, lastKey: lastKey, head: head };
  }

  function splitSentences(str) {
    return String(str || '').split(/(?:[.!?。]+(?=\s|$)|[\n\r]+)/).map(function (s) { return s.trim(); })
      .filter(function (s) { return s.replace(/[\s,.;:!?·~\-]/g, '').length > 0; });
  }

  /* ---------- 나눠 담기 결과 표시 ---------- */
  function clearParse() {
    pendingLeftovers = [];
    lastFilled = [];
    if (parseResult) { parseResult.hidden = true; parseSummary.innerHTML = ''; }
    if (leftoverBox) { leftoverBox.hidden = true; leftoverList.innerHTML = ''; }
  }

  function refreshSummary() {
    var form = currentForm();
    var summary = '';
    if (lastFilled.length) {
      var labels = lastFilled.map(function (k) { var f = fieldByKey(form, k); return f ? f.label : k; });
      summary = '‘' + labels.join('’, ‘') + '’ 칸에 담았어요';
      if (pendingLeftovers.length) summary += ' · 어느 칸인지 못 정한 문장 ' + pendingLeftovers.length + '개';
    } else if (pendingLeftovers.length) {
      summary = '항목 이름을 넣어 말하면 더 잘 나뉘어요. 아래 문장을 넣을 칸을 눌러 주세요.';
    } else {
      summary = '담을 내용을 찾지 못했어요. 항목 이름과 함께 다시 말해 보세요.';
    }
    parseSummary.innerHTML = '<svg class="ic" aria-hidden="true"><use href="#i-check"/></svg><span>' + escHtml(summary) + '</span>';
    parseResult.hidden = false;
  }

  function renderLeftovers() {
    var form = currentForm();
    if (!pendingLeftovers.length) { leftoverBox.hidden = true; leftoverList.innerHTML = ''; return; }
    leftoverBox.hidden = false;
    leftoverList.innerHTML = pendingLeftovers.map(function (text, idx) {
      var chips = form.fields.map(function (f) {
        return '<button type="button" class="chip" data-leftover="' + idx + '" data-key="' + f.key + '">' + escHtml(f.label) + '</button>';
      }).join('');
      return '<div class="leftover-item"><p class="leftover-text">‘' + escHtml(text) + '’</p><div class="chips">' + chips + '</div></div>';
    }).join('');
  }

  function addLeftovers(list) {
    list.forEach(function (s) { if (s) pendingLeftovers.push(s); });
  }

  /* 전체 말로 채우기: 한 덩어리(문장)를 항목별로 나눠 담는다 */
  function distributeChunk(text) {
    var form = currentForm();
    var res = parseSpeech(text, form);
    var filled = [];
    var headLeft = [];

    if (res.head) {
      if (voice.sessionLastKey && fieldByKey(form, voice.sessionLastKey)) {
        if (appendValue(form.id, voice.sessionLastKey, res.head)) filled.push(voice.sessionLastKey);
      } else {
        splitSentences(res.head).forEach(function (s) { headLeft.push(s); });
      }
    }
    Object.keys(res.values).forEach(function (k) {
      if (appendValue(form.id, k, res.values[k]) && filled.indexOf(k) < 0) filled.push(k);
    });
    if (res.lastKey) voice.sessionLastKey = res.lastKey;
    if (filled.length || headLeft.length) {
      lastFilled = filled;
      addLeftovers(headLeft);
      refreshSummary();
      renderLeftovers();
    }
  }

  function distributePaste() {
    var text = pasteText.value.trim();
    if (!text) { showToast('붙여넣을 글이 비어 있어요.'); return; }
    var form = currentForm();
    var res = parseSpeech(text, form);
    var filled = [];
    if (res.head) splitSentences(res.head).forEach(function (s) { pendingLeftovers.push(s); });
    Object.keys(res.values).forEach(function (k) {
      if (appendValue(form.id, k, res.values[k]) && filled.indexOf(k) < 0) filled.push(k);
    });
    lastFilled = filled;
    refreshSummary();
    renderLeftovers();
    if (parseResult.getBoundingClientRect().top < 60) parseResult.scrollIntoView({ block: 'start', behavior: 'smooth' });
  }

  /* =========================================================================
     음성 인식 (Web Speech API, ko-KR)
     ========================================================================= */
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
    var el = document.querySelector('.field-live[data-live="' + key + '"]');
    if (!el) return;
    if (text) { el.hidden = false; el.textContent = '듣는 중: ' + text; }
    else { el.hidden = true; el.textContent = ''; }
  }

  function markActiveMic() {
    var btns = document.querySelectorAll('.mic-btn');
    for (var i = 0; i < btns.length; i++) {
      var b = btns[i];
      var on = voice.mode === 'field' && voice.fieldKey === b.dataset.mic && isCurrentFieldBtn(b);
      b.classList.toggle('is-rec', on);
      b.setAttribute('aria-pressed', on ? 'true' : 'false');
      var fieldEl = b.closest('.field');
      if (fieldEl) fieldEl.classList.toggle('is-rec', on);
    }
    bigMic.classList.toggle('is-rec', voice.mode === 'all');
  }
  function isCurrentFieldBtn(btn) {
    var panel = btn.closest('.form-panel');
    return !!panel && panel.dataset.form === state.formId;
  }

  function setListeningUI() {
    document.body.classList.add('is-listening');
    bigMic.setAttribute('aria-pressed', 'true');
    bigMic.setAttribute('aria-label', '말 듣기 멈추기');
    if (voice.mode === 'all') {
      setVoiceStatus('듣고 있어요… 다 말씀하셨으면 마이크를 다시 눌러 멈춰 주세요', 'live');
    } else if (voice.mode === 'field') {
      var f = fieldByKey(currentForm(), voice.fieldKey);
      setVoiceStatus('‘' + (f ? f.label : '') + '’ 칸에 듣고 있어요… 멈추려면 마이크를 다시 누르세요', 'live');
    }
    markActiveMic();
  }

  function resetVoiceUI() {
    document.body.classList.remove('is-listening');
    bigMic.setAttribute('aria-pressed', 'false');
    bigMic.setAttribute('aria-label', '전체 말로 채우기 시작');
    markActiveMic();
    var lives = document.querySelectorAll('.field-live');
    for (var i = 0; i < lives.length; i++) { lives[i].hidden = true; lives[i].textContent = ''; }
    if (voice.transcript) renderLive(voice.transcript, '');
    else { liveText.hidden = true; liveText.innerHTML = ''; }
    setVoiceStatus(speechSupported ? '마이크를 누르고 말씀하세요' : '이 브라우저에서는 음성 인식을 쓸 수 없어요', 'idle');
  }

  function detach(rec) {
    if (!rec) return;
    rec.onstart = null; rec.onresult = null; rec.onerror = null; rec.onend = null;
  }

  function stopVoice() {
    voice.want = false;
    var rec = voice.rec; voice.rec = null;
    voice.mode = null; voice.fieldKey = null;
    detach(rec);
    if (rec) { try { rec.stop(); } catch (e) {} }
    resetVoiceUI();
  }

  function handleSpeechError(code) {
    if (code !== 'no-speech' && code !== 'aborted') voice.want = false;
    setVoiceStatus(SPEECH_ERRORS[code] || ('음성 인식 중 문제가 생겼어요 (' + code + '). 다시 시도하거나 받아쓰기 붙여넣기를 이용해 주세요.'), 'error');
    if (code === 'no-speech') showToast('소리가 잘 들리지 않았어요. 다시 말씀해 주세요.');
    else if (code !== 'aborted') showToast('음성 인식에 문제가 생겼어요. 안내를 확인해 주세요.');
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

  function startAllMic() {
    if (!needSpeech()) return;
    if (voice.mode === 'all' && voice.want) { stopVoice(); return; }
    stopVoice();
    voice.mode = 'all'; voice.want = true; voice.fieldKey = null;
    voice.restarts = 0; voice.sessionLastKey = null; voice.transcript = '';
    liveText.hidden = true; liveText.innerHTML = '';
    setVoiceStatus('마이크를 준비하고 있어요…', 'live');

    var rec = new SR();
    voice.rec = rec;
    rec.lang = 'ko-KR';
    rec.continuous = true;
    rec.interimResults = true;
    rec.maxAlternatives = 1;

    rec.onstart = function () { if (voice.rec === rec) setListeningUI(); };
    rec.onresult = function (ev) {
      if (voice.rec !== rec) return;
      var interim = '';
      for (var i = ev.resultIndex; i < ev.results.length; i++) {
        var res = ev.results[i];
        var t = (res[0] && res[0].transcript || '').trim();
        if (res.isFinal) {
          if (t) {
            voice.transcript += (voice.transcript ? ' ' : '') + t;
            distributeChunk(t);
          }
        } else {
          interim += t + ' ';
        }
      }
      renderLive(voice.transcript, interim.trim());
    };
    rec.onerror = function (ev) { if (voice.rec === rec) handleSpeechError(ev.error); };
    rec.onend = function () {
      if (voice.rec !== rec) return;
      // 크롬은 잠시 말이 없으면 스스로 끝난다 → 사용자가 멈추기 전이면 이어서 듣는다.
      if (voice.want && voice.restarts < 60) {
        voice.restarts++;
        try { rec.start(); return; } catch (e) { voice.want = false; }
      }
      voice.rec = null; voice.mode = null; voice.fieldKey = null;
      resetVoiceUI();
    };
    try { rec.start(); } catch (e) { handleSpeechError('start-failed'); }
    setListeningUI();
  }

  function startFieldMic(key) {
    if (!needSpeech()) return;
    if (voice.mode === 'field' && voice.fieldKey === key && voice.want) { stopVoice(); return; }
    stopVoice();
    var form = currentForm();
    voice.mode = 'field'; voice.want = true; voice.fieldKey = key; voice.restarts = 0; voice.sessionLastKey = null;
    setVoiceStatus('마이크를 준비하고 있어요…', 'live');

    var rec = new SR();
    voice.rec = rec;
    rec.lang = 'ko-KR';
    rec.continuous = true;
    rec.interimResults = true;
    rec.maxAlternatives = 1;

    rec.onstart = function () { if (voice.rec === rec) setListeningUI(); };
    rec.onresult = function (ev) {
      if (voice.rec !== rec) return;
      var interim = '';
      for (var i = ev.resultIndex; i < ev.results.length; i++) {
        var res = ev.results[i];
        var t = (res[0] && res[0].transcript || '').trim();
        if (res.isFinal) {
          if (t) {
            var v = cleanValue(t);
            if (v) appendValue(form.id, key, v);
            showFieldLive(key, '');
          }
        } else {
          interim += t + ' ';
        }
      }
      if (interim.trim()) showFieldLive(key, interim.trim());
    };
    rec.onerror = function (ev) { if (voice.rec === rec) handleSpeechError(ev.error); };
    rec.onend = function () {
      if (voice.rec !== rec) return;
      if (voice.want && voice.restarts < 60) {
        voice.restarts++;
        try { rec.start(); return; } catch (e) { voice.want = false; }
      }
      voice.rec = null; voice.mode = null; voice.fieldKey = null;
      resetVoiceUI();
    };
    try { rec.start(); } catch (e) { handleSpeechError('start-failed'); }
    setListeningUI();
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
      showToast('‘' + name + '’ 파일을 저장했어요');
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

  // A4(210:297) 비율만큼 종이 높이를 채워 준다. 내용이 길면 그만큼 늘어난다.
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
    window.print();
  }

  /* =========================================================================
     양식 전환 · 이벤트
     ========================================================================= */
  function setForm(id, initial) {
    var form = getForm(id) || FORMS[0];
    if (!initial) stopVoice();
    state.formId = form.id;
    FORMS.forEach(function (f) {
      var on = f.id === form.id;
      var panel = document.getElementById('panel-' + f.id);
      var tab = document.getElementById('tab-' + f.id);
      if (panel) panel.hidden = !on;
      if (tab) {
        tab.classList.toggle('is-active', on);
        tab.setAttribute('aria-selected', on ? 'true' : 'false');
        tab.tabIndex = on ? 0 : -1;
      }
    });
    voiceHint.textContent = form.speechHint;
    pasteText.placeholder = form.pastePlaceholder;
    voice.transcript = '';
    voice.sessionLastKey = null;
    liveText.hidden = true; liveText.innerHTML = '';
    clearParse();
    if (!voice.want) setVoiceStatus(speechSupported ? '마이크를 누르고 말씀하세요' : '이 브라우저에서는 음성 인식을 쓸 수 없어요', 'idle');
    scheduleSave();
  }

  var resetTimers = {};

  function bindEvents() {
    // 탭
    document.querySelectorAll('.tab').forEach(function (tab) {
      tab.addEventListener('click', function () { setForm(tab.dataset.form); });
      tab.addEventListener('keydown', function (e) {
        if (e.key !== 'ArrowRight' && e.key !== 'ArrowLeft') return;
        var idx = FORMS.map(function (f) { return f.id; }).indexOf(tab.dataset.form);
        var next = (idx + (e.key === 'ArrowRight' ? 1 : FORMS.length - 1)) % FORMS.length;
        var nextTab = document.getElementById('tab-' + FORMS[next].id);
        if (nextTab) { nextTab.focus(); setForm(FORMS[next].id); }
      });
    });

    // 입력칸 직접 수정
    document.addEventListener('input', function (e) {
      var t = e.target;
      if (!t || !t.classList || !t.classList.contains('field-input')) return;
      var panel = t.closest('.form-panel');
      var formId = panel ? panel.dataset.form : state.formId;
      if (!state.values[formId]) state.values[formId] = {};
      state.values[formId][t.dataset.key] = t.value;
      autosize(t);
      scheduleSave();
    });

    // 항목별 마이크
    document.addEventListener('click', function (e) {
      var mic = e.target.closest ? e.target.closest('.mic-btn') : null;
      if (mic) { startFieldMic(mic.dataset.mic); return; }
      var chip = e.target.closest ? e.target.closest('.chip[data-leftover]') : null;
      if (chip) {
        var idx = parseInt(chip.dataset.leftover, 10);
        var text = pendingLeftovers[idx];
        if (text != null && appendValue(state.formId, chip.dataset.key, text)) {
          pendingLeftovers.splice(idx, 1);
          var f = fieldByKey(currentForm(), chip.dataset.key);
          showToast('‘' + (f ? f.label : '') + '’ 칸에 넣었어요.');
          refreshSummary();
          renderLeftovers();
        }
        return;
      }
    });

    // 예시 채우기 · 초기화(두 번 눌러 확인)
    document.querySelectorAll('[data-act]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        var act = btn.dataset.act;
        var formId = btn.dataset.form;
        if (act === 'sample') {
          sampleForm(formId);
          return;
        }
        if (act === 'reset') {
          if (btn.classList.contains('is-confirm')) {
            btn.classList.remove('is-confirm');
            btn.innerHTML = '<svg class="ic" aria-hidden="true"><use href="#i-trash"/></svg>초기화';
            clearTimeout(resetTimers[formId]);
            clearForm(formId);
          } else {
            btn.classList.add('is-confirm');
            btn.innerHTML = '<svg class="ic" aria-hidden="true"><use href="#i-trash"/></svg>정말 지울까요?';
            clearTimeout(resetTimers[formId]);
            resetTimers[formId] = setTimeout(function () {
              btn.classList.remove('is-confirm');
              btn.innerHTML = '<svg class="ic" aria-hidden="true"><use href="#i-trash"/></svg>초기화';
            }, 4000);
          }
        }
      });
    });

    bigMic.addEventListener('click', startAllMic);
    distributeBtn.addEventListener('click', distributePaste);
    downloadBtn.addEventListener('click', downloadHwpx);
    openPreviewBtn.addEventListener('click', openPreview);
    printBtn.addEventListener('click', doPrint);
    $('closePreviewTop').addEventListener('click', closePreview);
    $('closePreviewBottom').addEventListener('click', closePreview);
    previewModal.addEventListener('click', function (e) { if (e.target === previewModal) closePreview(); });
    document.addEventListener('keydown', function (e) {
      if (e.key === 'Escape' && !previewModal.hidden) closePreview();
    });
    window.addEventListener('resize', function () { if (!previewModal.hidden) fitSheet(); });
    window.addEventListener('beforeunload', persist);
  }

  /* =========================================================================
     시작
     ========================================================================= */
  function fieldHTML(form, f) {
    var id = 'f-' + form.id + '-' + f.key;
    var input = f.long
      ? '<textarea class="field-input" id="' + id + '" data-key="' + f.key + '" rows="3" placeholder="' + escHtml(f.ph) + '" aria-label="' + escHtml(f.label) + '"></textarea>'
      : '<input class="field-input" type="text" id="' + id + '" data-key="' + f.key + '" placeholder="' + escHtml(f.ph) + '" aria-label="' + escHtml(f.label) + '" enterkeyhint="next" autocomplete="off">';
    return '<div class="field" data-field="' + f.key + '">' +
      '<div class="field-head">' +
      '<label class="field-label" for="' + id + '">' + escHtml(f.label) + '</label>' +
      '<button type="button" class="mic-btn' + (speechSupported ? '' : ' unsupported') + '" data-mic="' + f.key + '" aria-label="' + escHtml(f.label) + ' 칸에 말로 입력" aria-pressed="false" title="' + escHtml(f.label) + ' 칸에 말로 입력"><svg class="ic" aria-hidden="true"><use href="#i-mic"/></svg></button>' +
      '</div>' + input +
      '<div class="field-live" data-live="' + f.key + '" aria-live="polite" hidden></div>' +
      '</div>';
  }

  function buildPanels() {
    FORMS.forEach(function (form) {
      var host = document.querySelector('.fields[data-fields="' + form.id + '"]');
      if (host) host.innerHTML = form.fields.map(function (f) { return fieldHTML(form, f); }).join('');
    });
  }

  function registerSW() {
    if (!('serviceWorker' in navigator)) return;
    if (location.protocol !== 'http:' && location.protocol !== 'https:') return;
    window.addEventListener('load', function () {
      navigator.serviceWorker.register('./sw.js').catch(function () { /* 오프라인 캐시는 없어도 앱은 동작 */ });
    });
  }

  function init() {
    voiceCard = $('voiceCard'); bigMic = $('bigMic'); voiceStatus = $('voiceStatus'); voiceHint = $('voiceHint');
    liveText = $('liveText'); unsupportedNotice = $('unsupportedNotice'); pasteBox = $('pasteBox'); pasteText = $('pasteText');
    distributeBtn = $('distributeBtn');
    parseResult = $('parseResult'); parseSummary = $('parseSummary'); leftoverBox = $('leftoverBox'); leftoverList = $('leftoverList');
    downloadBtn = $('downloadHwpx'); openPreviewBtn = $('openPreview');
    previewModal = $('previewModal'); previewSheet = $('previewSheet'); printArea = $('printArea'); modalBody = $('modalBody'); printBtn = $('printBtn');
    toast = $('toast');

    var storeLink = $('storeLink');
    if (storeLink) storeLink.href = STORE_URL;

    buildPanels();
    bindEvents();
    restore();

    FORMS.forEach(function (f) {
      f.fields.forEach(function (fd) {
        var el = inputEl(f.id, fd.key);
        if (el) { el.value = state.values[f.id][fd.key] || ''; autosize(el); }
      });
    });

    var qp = null;
    try { qp = new URLSearchParams(location.search).get('form'); } catch (e) {}
    var start = (qp && getForm(qp)) ? qp : state.formId;
    setForm(start, true);
    if (!speechSupported) showUnsupported();
    registerSW();
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();

  // 테스트·검증에서 쓸 수 있게 최소한의 내부 함수만 노출
  window.VF_APP = {
    parseSpeech: parseSpeech, cleanValue: cleanValue, splitSentences: splitSentences,
    sheetHTML: sheetHTML, FORMS: FORMS, state: state,
    get speechSupported() { return speechSupported; }
  };
})();
