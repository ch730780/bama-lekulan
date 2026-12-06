// ייבוא רשימת בנות מאקסל / CSV.
// 1. בוחרים קובץ  2. התוכנה מנחשת איזו עמודה היא מה – ואפשר לתקן בתפריט
// 3. בדיקת כל השורות (חסר שם, שנתון לא מזוהה, כבר קיימת)  4. ייבוא
(function () {
  const { el, normalize, newId, toast } = UI;
  const $ = (id) => document.getElementById(id);
  const PREVIEW_ROWS = 8;

  // מה כל עמודה יכולה להיות, ואילו כותרות מזהות אותה
  const FIELDS = [
    ['', 'להתעלם'],
    ['first', 'שם פרטי'],
    ['last', 'שם משפחה'],
    ['grade', 'שנתון'],
    ['class', 'כיתה']
  ];
  const HEADER_WORDS = {
    first: ['שם פרטי', 'פרטי', 'שם'],
    last: ['שם משפחה', 'משפחה'],
    grade: ['שנתון', 'שכבה', 'שנה', 'מחזור', 'שנת לימוד'],
    class: ['כיתה', 'כתה', 'מקבילה', 'קבוצה']
  };

  let db;
  let file = null; // { fileName, rows }
  let hasHeader = false;
  let mapping = []; // לכל עמודה: '' / 'first' / 'last' / 'grade' / 'class'

  function init(database) {
    db = database;
    $('imp-pick').addEventListener('click', pickFile);
    $('imp-header').addEventListener('change', () => { hasHeader = $('imp-header').checked; render(); });
    $('imp-wipe').addEventListener('change', render);
    $('imp-run').addEventListener('click', runImport);
  }

  function refresh(database) {
    db = database;
    if (file) render();
  }

  async function pickFile() {
    const res = await window.bama.importPickFile();
    if (!res.ok) return toast('לא הצלחתי לקרוא את הקובץ: ' + res.error, true);
    if (res.canceled) return;
    if (!res.rows.length) return toast('הקובץ ריק', true);
    file = res;
    guessMapping();
    $('imp-header').checked = hasHeader;
    $('imp-work').hidden = false;
    render();
  }

  // ניחוש: אם בשורה הראשונה יש כותרות מוכרות – לפיהן. אחרת: פרטי, משפחה, שנתון, כיתה לפי הסדר
  function guessMapping() {
    const width = Math.max(...file.rows.map((r) => r.length));
    const first = file.rows[0].map((c) => normalize(c));
    mapping = new Array(width).fill('');
    const used = new Set();
    // קודם התאמות מדויקות, ואז "מכיל" – כדי ש"שם" לא יתפוס את "שם משפחה"
    for (const exact of [true, false]) {
      first.forEach((h, i) => {
        if (mapping[i] || !h) return;
        for (const [field, words] of Object.entries(HEADER_WORDS)) {
          if (used.has(field)) continue;
          const hit = words.some((w) => exact ? h === normalize(w) : h.includes(normalize(w)) && w !== 'שם');
          if (hit) { mapping[i] = field; used.add(field); break; }
        }
      });
    }
    hasHeader = used.size > 0;
    if (!hasHeader) ['first', 'last', 'grade', 'class'].forEach((f, i) => { if (i < width) mapping[i] = f; });
  }

  // ערך גימטרי: "תשפה" → 785
  const LETTER_VALUES = { א: 1, ב: 2, ג: 3, ד: 4, ה: 5, ו: 6, ז: 7, ח: 8, ט: 9, י: 10, כ: 20, ך: 20, ל: 30, מ: 40, ם: 40,
    נ: 50, ן: 50, ס: 60, ע: 70, פ: 80, ף: 80, צ: 90, ץ: 90, ק: 100, ר: 200, ש: 300, ת: 400 };

  // "ג", "ג׳", "ג'", "3", "שנה ג" → 3
  // וגם שנת מחזור: "תשפ״ה" (השנה שבה נכנסה) → לפי השנה הנוכחית
  function parseGrade(text) {
    let t = normalize(text).replace(/שנתון|שכבה|שנה|כיתה|מחזור/g, '').trim();
    if (/^ת[א-ת]{2,3}$/.test(t)) {
      const year = 5000 + [...t].reduce((s, ch) => s + (LETTER_VALUES[ch] || 0), 0);
      const grade = Years.gradeOf(year, db.schoolYear);
      return grade >= 1 && grade <= 3 ? grade : null;
    }
    const m = t.match(/^([אבג]|[123])/);
    if (!m) return null;
    return { א: 1, ב: 2, ג: 3 }[m[1]] || Number(m[1]);
  }

  // "2", "ג2", "ג׳ 2", "כיתה 2" → "2".   "חן" → "חן"
  function parseClass(text) {
    let t = String(text).trim().replace(/^כיתה\s*/, '').replace(/^כתה\s*/, '');
    const prefix = t.match(/^([אבג])\s*[׳'"]?\s*(?=\S)/);
    let gradeFromClass = null;
    if (prefix && /\d/.test(t.slice(prefix[0].length, prefix[0].length + 1))) {
      gradeFromClass = { א: 1, ב: 2, ג: 3 }[prefix[1]];
      t = t.slice(prefix[0].length);
    }
    return { cls: t.trim(), gradeFromClass };
  }

  // הופך כל שורה בקובץ לבת (או לשגיאה)
  function analyze() {
    const col = (field) => mapping.indexOf(field);
    const [cFirst, cLast, cGrade, cClass] = ['first', 'last', 'grade', 'class'].map(col);
    const wipe = $('imp-wipe').checked;
    const key = (first, last, grade, cls) => [normalize(first), normalize(last), grade, normalize(cls)].join('|');
    const existing = new Set(wipe ? [] : db.currentGirls.map((g) =>
      key(g.firstName, g.lastName, Years.gradeOf(g.entryYear, db.schoolYear), String(g.classNum ?? ''))));
    const seen = new Set();

    const dataRows = file.rows.slice(hasHeader ? 1 : 0);
    return dataRows.map((r, i) => {
      const rowNum = i + 1 + (hasHeader ? 1 : 0); // מספר השורה באקסל
      const first = cFirst >= 0 ? (r[cFirst] || '').trim() : '';
      const last = cLast >= 0 ? (r[cLast] || '').trim() : '';
      const { cls, gradeFromClass } = cClass >= 0 ? parseClass(r[cClass] || '') : { cls: '', gradeFromClass: null };
      const grade = cGrade >= 0 ? parseGrade(r[cGrade] || '') : gradeFromClass;

      let status = 'ok', reason = '';
      if (!first || !last) { status = 'error'; reason = !first && !last ? 'חסר שם' : !first ? 'חסר שם פרטי' : 'חסר שם משפחה'; }
      else if (!grade) { status = 'error'; reason = cGrade >= 0 ? `שנתון לא מזוהה: "${r[cGrade] || ''}"` : 'אין עמודת שנתון'; }
      else {
        const k = key(first, last, grade, cls);
        if (existing.has(k)) { status = 'dup'; reason = 'כבר קיימת בתוכנה'; }
        else if (seen.has(k)) { status = 'dup'; reason = 'מופיעה פעמיים בקובץ'; }
        seen.add(k);
      }
      return { rowNum, first, last, grade, cls, status, reason };
    });
  }

  function render() {
    $('imp-file').textContent = `קובץ: ${file.fileName} · ${file.rows.length} שורות`;

    // טבלת תצוגה מקדימה, עם תפריט מעל כל עמודה
    const table = el('table', 'imp-preview');
    const headRow = el('tr');
    mapping.forEach((field, i) => {
      const th = el('th');
      const select = el('select');
      select.setAttribute('aria-label', `עמודה ${i + 1}`);
      for (const [value, text] of FIELDS) {
        const o = el('option', '', text);
        o.value = value;
        select.append(o);
      }
      select.value = field;
      select.addEventListener('change', () => {
        // כל שדה רק לעמודה אחת: אם בחרו "שנתון" כאן – מורידים אותו מעמודה אחרת
        if (select.value) mapping = mapping.map((f) => (f === select.value ? '' : f));
        mapping[i] = select.value;
        render();
      });
      th.append(select);
      headRow.append(th);
    });
    const thead = el('thead');
    thead.append(headRow);
    if (hasHeader) {
      const tr = el('tr', 'imp-headers');
      mapping.forEach((_, i) => tr.append(el('td', '', file.rows[0][i] || '')));
      thead.append(tr);
    }
    const tbody = el('tbody');
    for (const r of file.rows.slice(hasHeader ? 1 : 0, (hasHeader ? 1 : 0) + PREVIEW_ROWS)) {
      const tr = el('tr');
      mapping.forEach((field, i) => tr.append(el('td', field ? '' : 'ignored', r[i] || '')));
      tbody.append(tr);
    }
    table.append(thead, tbody);
    $('imp-table').replaceChildren(table);

    // בדיקת כל השורות
    const results = analyze();
    const ok = results.filter((r) => r.status === 'ok');
    const dups = results.filter((r) => r.status === 'dup');
    const errors = results.filter((r) => r.status === 'error');

    const missing = ['first', 'last', 'grade'].filter((f) => !mapping.includes(f) && !(f === 'grade' && mapping.includes('class')));
    const summary = [ok.length === 1 ? 'בת אחת תיובא' : `${ok.length} בנות ייובאו`];
    if (dups.length) summary.push(dups.length === 1 ? 'בת אחת כבר קיימת ותדולג' : `${dups.length} כבר קיימות ידולגו`);
    if (errors.length) summary.push(errors.length === 1 ? 'שורה אחת עם בעיה לא תיובא' : `${errors.length} שורות עם בעיה לא ייובאו`);
    $('imp-summary').textContent = missing.length
      ? 'חסרה עמודה: ' + missing.map((f) => FIELDS.find(([v]) => v === f)[1]).join(', ') + '. בחרי אותה בתפריט מעל העמודה.'
      : summary.join(' · ');
    $('imp-summary').classList.toggle('error', missing.length > 0);

    // פירוט לפי שנתון – לבדיקה שהמספרים הגיוניים
    const byGrade = [1, 2, 3].map((g) => `${Years.gradeLabel(g)}: ${ok.filter((r) => r.grade === g).length}`).join(' · ');
    $('imp-bygrade').textContent = ok.length ? byGrade : '';

    const problems = [...errors, ...dups].sort((a, b) => a.rowNum - b.rowNum).slice(0, 100);
    $('imp-problems').replaceChildren(...problems.map((p) =>
      el('li', p.status, `שורה ${p.rowNum}: ${[p.first, p.last].filter(Boolean).join(' ') || '(ריקה)'} – ${p.reason}`)));
    $('imp-problems-wrap').hidden = problems.length === 0;

    const btn = $('imp-run');
    btn.disabled = ok.length === 0 || missing.length > 0;
    btn.textContent = ok.length === 1 ? 'ייבוא בת אחת' : `ייבוא ${ok.length} בנות`;
    $('imp-wipe-warn').hidden = !$('imp-wipe').checked;
  }

  async function runImport() {
    const results = analyze().filter((r) => r.status === 'ok');
    if (!results.length) return;
    const wipe = $('imp-wipe').checked;

    // גיבוי לפני הייבוא – תמיד אפשר לחזור
    const b = await window.bama.backupCreate('לפני-ייבוא');
    if (!b.ok) return toast('הגיבוי לפני הייבוא נכשל, הייבוא לא בוצע: ' + b.error, true);

    const girls = results.map((r) => ({
      id: newId('g'),
      firstName: r.first,
      lastName: r.last,
      entryYear: db.schoolYear - (r.grade - 1), // ג׳ השנה = נכנסה לפני שנתיים
      classNum: /^\d+$/.test(r.cls) ? Number(r.cls) : r.cls
    }));
    const ok = await App.commit((d) => {
      if (wipe) { d.girls = []; d.selections = []; d.programs = []; d.roles = []; }
      d.girls.push(...girls);
    });
    if (!ok) return;
    toast(`יובאו ${girls.length} בנות${wipe ? ' (הנתונים הקודמים נמחקו, יש גיבוי)' : ''}`);
    file = null;
    $('imp-work').hidden = true;
    $('imp-wipe').checked = false;
  }

  window.Import = { init, refresh };
})();
