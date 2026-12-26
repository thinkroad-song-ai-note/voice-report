/* 말로 쓰는 보고서 — 브라우저 안에서 .hwpx(OWPML) 문서를 만드는 모듈 (서버·외부 라이브러리 0)
 *
 * 사용법:  var bytes = VF_HWPX.build({ title:'회 의 록', titlePlain:'회의록', columns:[9000,12500,7500,13233],
 *                                      layout:[[{label:'회의명', key:'name', span:3}], ...] }, { name:'12월 정기 회의', ... });
 *
 * 원리: 실제 한컴오피스가 만든 .hwpx 템플릿의 머리말(header.xml)·설정 조각을 그대로 쓰고,
 *       본문(section0.xml)만 표 구조로 새로 조립한 뒤, 순수 JS ZIP 기록기(STORE)로 묶는다.
 *       (mimetype 첫 엔트리·무압축 = OCF/HWPX 규격)
 */
(function (global) {
  'use strict';

  var A = global.VF_HWPX_ASSETS;
  var enc = new TextEncoder();

  /* ---------------- 바이트 유틸 ---------------- */
  function b64ToBytes(b64) {
    var bin = atob(b64);
    var out = new Uint8Array(bin.length);
    for (var i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
    return out;
  }
  function utf8(s) { return enc.encode(s); }

  var CRC_TABLE = (function () {
    var t = new Uint32Array(256);
    for (var n = 0; n < 256; n++) {
      var c = n;
      for (var k = 0; k < 8; k++) c = (c & 1) ? (0xEDB88320 ^ (c >>> 1)) : (c >>> 1);
      t[n] = c >>> 0;
    }
    return t;
  })();

  function crc32(bytes) {
    var c = 0xFFFFFFFF;
    for (var i = 0; i < bytes.length; i++) c = CRC_TABLE[(c ^ bytes[i]) & 0xFF] ^ (c >>> 8);
    return (c ^ 0xFFFFFFFF) >>> 0;
  }

  function w16(a, o, v) { a[o] = v & 0xFF; a[o + 1] = (v >>> 8) & 0xFF; }
  function w32(a, o, v) { a[o] = v & 0xFF; a[o + 1] = (v >>> 8) & 0xFF; a[o + 2] = (v >>> 16) & 0xFF; a[o + 3] = (v >>> 24) & 0xFF; }

  /* ---------------- ZIP (STORE) 기록기 ---------------- */
  function zipStore(list, dateObj) {
    var d = dateObj || new Date();
    var tm = ((d.getHours() & 31) << 11) | ((d.getMinutes() & 63) << 5) | ((d.getSeconds() / 2) & 31);
    var dt = (((d.getFullYear() - 1980) & 127) << 9) | (((d.getMonth() + 1) & 15) << 5) | (d.getDate() & 31);

    var parts = [];
    var central = [];
    var offset = 0;

    for (var i = 0; i < list.length; i++) {
      var nameBytes = utf8(list[i].name);
      var data = list[i].bytes;
      var crc = crc32(data);

      var lh = new Uint8Array(30 + nameBytes.length);
      w32(lh, 0, 0x04034b50);
      w16(lh, 4, 20);           // version needed
      w16(lh, 6, 0x0800);       // flags: UTF-8 names
      w16(lh, 8, 0);            // method: STORE
      w16(lh, 10, tm);
      w16(lh, 12, dt);
      w32(lh, 14, crc);
      w32(lh, 18, data.length);
      w32(lh, 22, data.length);
      w16(lh, 26, nameBytes.length);
      w16(lh, 28, 0);
      lh.set(nameBytes, 30);

      parts.push(lh, data);

      var ch = new Uint8Array(46 + nameBytes.length);
      w32(ch, 0, 0x02014b50);
      w16(ch, 4, 20);           // version made by
      w16(ch, 6, 20);           // version needed
      w16(ch, 8, 0x0800);
      w16(ch, 10, 0);
      w16(ch, 12, tm);
      w16(ch, 14, dt);
      w32(ch, 16, crc);
      w32(ch, 20, data.length);
      w32(ch, 24, data.length);
      w16(ch, 28, nameBytes.length);
      w16(ch, 30, 0);
      w16(ch, 32, 0);
      w16(ch, 34, 0);
      w16(ch, 36, 0);
      w32(ch, 38, 0);
      w32(ch, 42, offset);
      ch.set(nameBytes, 46);
      central.push(ch);

      offset += lh.length + data.length;
    }

    var cdSize = 0;
    for (var j = 0; j < central.length; j++) cdSize += central[j].length;

    var eocd = new Uint8Array(22);
    w32(eocd, 0, 0x06054b50);
    w16(eocd, 4, 0);
    w16(eocd, 6, 0);
    w16(eocd, 8, list.length);
    w16(eocd, 10, list.length);
    w32(eocd, 12, cdSize);
    w32(eocd, 16, offset);
    w16(eocd, 20, 0);

    var total = offset + cdSize + 22;
    var out = new Uint8Array(total);
    var pos = 0;
    for (var k = 0; k < parts.length; k++) { out.set(parts[k], pos); pos += parts[k].length; }
    for (var m = 0; m < central.length; m++) { out.set(central[m], pos); pos += central[m].length; }
    out.set(eocd, pos);
    return out;
  }

  /* ---------------- 본문(section0.xml) 만들기 ---------------- */
  function esc(s) {
    return String(s == null ? '' : s)
      .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\uFFFE\uFFFF]/g, '')
      .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  }

  function textUnits(s) {
    var w = 0;
    for (var i = 0; i < s.length; i++) {
      var c = s.charCodeAt(i);
      if (c === 32) w += 0.36;
      else if (c >= 0x2E80) w += 1;            // 한글·한자·전각
      else if (c >= 0x41 && c <= 0x5A) w += 0.68;
      else w += 0.56;
    }
    return w;
  }

  function countLines(text, width, fontH) {
    var usable = width - 1020 - 110;
    var perLine = Math.max(3, usable / (fontH * 1.0));
    var segs = String(text == null ? '' : text).split(/\r?\n/);
    var lines = 0;
    for (var i = 0; i < segs.length; i++) {
      lines += Math.max(1, Math.ceil(textUnits(segs[i]) / perLine));
    }
    return Math.max(1, lines);
  }

  function buildSection(doc, values, dateObj) {
    var columns = doc.columns;
    var layout = doc.layout;
    var pid = 1;
    function para(text, charPr, paraPr) {
      return '<hp:p id="' + (pid++) + '" paraPrIDRef="' + paraPr + '" styleIDRef="0" pageBreak="0" columnBreak="0" merged="0">' +
        '<hp:run charPrIDRef="' + charPr + '"><hp:t>' + esc(text) + '</hp:t></hp:run></hp:p>';
    }

    // 제목 문단: 첫 run에 구역 설정(secPr)·단 설정(ctrl)이 들어가야 한다.
    var body = '<hp:p id="' + (pid++) + '" paraPrIDRef="21" styleIDRef="0" pageBreak="0" columnBreak="0" merged="1">' +
      '<hp:run charPrIDRef="21">' + A.secPr + A.ctrl + '</hp:run>' +
      '<hp:run charPrIDRef="21"><hp:t>' + esc(doc.title) + '</hp:t></hp:run></hp:p>';
    if (doc.subtitle) body += para(doc.subtitle, 24, 21);

    // 표
    var totalW = 0;
    for (var c = 0; c < columns.length; c++) totalW += columns[c];

    var rowsXml = '';
    var totalH = 0;
    for (var r = 0; r < layout.length; r++) {
      var items = layout[r];
      var cells = [];
      var col = 0;
      for (var k = 0; k < items.length; k++) {
        var it = items[k];
        var span = it.span || 1;
        var lw = columns[col];
        var vw = 0;
        for (var s = col + 1; s < col + 1 + span; s++) vw += columns[s];
        var val = values && values[it.key] != null ? String(values[it.key]).trim() : '';
        var lab = it.label;
        var lLines = countLines(lab, lw, 1000);
        var vLines = countLines(val, vw, 1100);
        cells.push({ text: lab, colAddr: col, span: 1, width: lw, kind: 'label', lines: lLines });
        cells.push({ text: val, colAddr: col + 1, span: span, width: vw, kind: 'value', lines: vLines });
        col += 1 + span;
      }
      var maxLines = 1;
      for (var q = 0; q < cells.length; q++) if (cells[q].lines > maxLines) maxLines = cells[q].lines;
      var rowH = Math.min(24000, Math.max(2300, maxLines * 1560 + 700));
      totalH += rowH;

      var tr = '<hp:tr>';
      for (var t = 0; t < cells.length; t++) {
        var cell = cells[t];
        var isLabel = cell.kind === 'label';
        var charPr = isLabel ? 22 : 14;
        var paraPr = isLabel ? 21 : 12;
        var borderFill = isLabel ? 4 : 5;
        var vert = isLabel ? 'CENTER' : (cell.lines > 1 ? 'TOP' : 'CENTER');
        var lines = isLabel ? [cell.text] : (cell.text === '' ? [''] : cell.text.split(/\r?\n/));
        var sub = '<hp:subList id="" textDirection="HORIZONTAL" lineWrap="BREAK" vertAlign="' + vert + '" linkListIDRef="0" linkListNextIDRef="0" textWidth="0" textHeight="0" hasTextRef="0" hasNumRef="0">';
        for (var ln = 0; ln < lines.length; ln++) sub += para(lines[ln], charPr, paraPr);
        sub += '</hp:subList>';
        tr += '<hp:tc name="" header="0" hasMargin="0" protect="0" editable="0" dirty="0" borderFillIDRef="' + borderFill + '">' +
          sub +
          '<hp:cellAddr colAddr="' + cell.colAddr + '" rowAddr="' + r + '"/>' +
          '<hp:cellSpan colSpan="' + cell.span + '" rowSpan="1"/>' +
          '<hp:cellSz width="' + cell.width + '" height="' + rowH + '"/>' +
          '<hp:cellMargin left="510" right="510" top="141" bottom="141"/></hp:tc>';
      }
      tr += '</hp:tr>';
      rowsXml += tr;
    }

    var tbl = '<hp:tbl id="1143097257" zOrder="0" numberingType="TABLE" textWrap="TOP_AND_BOTTOM" textFlow="BOTH_SIDES" lock="0" dropcapstyle="None" pageBreak="CELL" repeatHeader="1" rowCnt="' + layout.length + '" colCnt="' + columns.length + '" cellSpacing="0" borderFillIDRef="3" noAdjust="0">' +
      '<hp:sz width="' + totalW + '" widthRelTo="ABSOLUTE" height="' + totalH + '" heightRelTo="ABSOLUTE" protect="0"/>' +
      '<hp:pos treatAsChar="1" affectLSpacing="0" flowWithText="1" allowOverlap="0" holdAnchorAndSO="0" vertRelTo="PARA" horzRelTo="PARA" vertAlign="TOP" horzAlign="LEFT" vertOffset="0" horzOffset="0"/>' +
      '<hp:outMargin left="283" right="283" top="283" bottom="283"/>' +
      '<hp:inMargin left="510" right="510" top="141" bottom="141"/>' +
      rowsXml + '</hp:tbl>';

    body += '<hp:p id="' + (pid++) + '" paraPrIDRef="1" styleIDRef="0" pageBreak="0" columnBreak="0" merged="0">' +
      '<hp:run charPrIDRef="1">' + tbl + '</hp:run><hp:run charPrIDRef="1"><hp:t/></hp:run></hp:p>';
    body += '<hp:p id="' + (pid++) + '" paraPrIDRef="1" styleIDRef="0" pageBreak="0" columnBreak="0" merged="0"><hp:run charPrIDRef="1"><hp:t/></hp:run></hp:p>';

    return '<?xml version="1.0" encoding="UTF-8" standalone="yes" ?>\n' + A.secOpen + body + '</hs:sec>';
  }

  function buildPreviewText(doc, values) {
    var lines = [doc.titlePlain || doc.title, ''];
    for (var r = 0; r < doc.layout.length; r++) {
      var items = doc.layout[r];
      for (var i = 0; i < items.length; i++) {
        var it = items[i];
        var v = values && values[it.key] != null ? String(values[it.key]).trim() : '';
        lines.push(it.label + ': ' + v.replace(/\r?\n/g, ' / '));
      }
    }
    return lines.join('\r\n') + '\r\n';
  }

  /* ---------------- 패키지(.hwpx) 만들기 ---------------- */
  function build(doc, values, dateObj) {
    if (!A) throw new Error('HWPX assets missing');
    var section = buildSection(doc, values, dateObj);
    var prvText = buildPreviewText(doc, values);
    var title = esc(doc.titlePlain || doc.title);

    var list = [];
    var order = A.order;
    for (var i = 0; i < order.length; i++) {
      var name = order[i];
      if (name === 'Contents/content.hpf') {
        var hpf = new TextDecoder('utf-8').decode(b64ToBytes(A.files[name]));
        hpf = hpf.replace('{{TITLE}}', title);
        list.push({ name: name, bytes: utf8(hpf) });
      } else {
        list.push({ name: name, bytes: b64ToBytes(A.files[name]) });
      }
    }
    list.push({ name: 'Contents/section0.xml', bytes: utf8(section) });
    list.push({ name: 'Preview/PrvText.txt', bytes: utf8(prvText) });
    return zipStore(list, dateObj);
  }

  global.VF_HWPX = {
    build: build,
    buildSection: buildSection,
    buildPreviewText: buildPreviewText,
    zipStore: zipStore,
    crc32: crc32
  };
})(window);
