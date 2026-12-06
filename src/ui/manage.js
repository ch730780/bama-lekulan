// מסך "ניהול": בנות (הוספה/עריכה/מחיקה), תפקידים ותוכניות (שינוי שם/איחוד/מחיקה), גיבויים.
// הייבוא מאקסל נמצא בקובץ import.js
(function () {
  const { el, row, normalize, timesLabel, programLabel, newId, deleteButton, toast } = UI;
  const $ = (id) => document.getElementById(id);
  const MAX_GIRLS = 200;

  let db;
  let editingGirl = null;
  let editingItem = null; // { kind: 'role'|'program', id, mode: 'rename'|'merge' }

  function init(database) {
    db = database;
    // תפריט פנימי: בנות / ייבוא / תפקידים / תוכניות / גיבויים
    document.querySelectorAll('.subtab').forEach((b) => b.addEventListener('click', () => showPanel(b.dataset.panel)));
    showPanel('girls');

    $('m-add').addEventListener('click', addGirl);
    ['m-first', 'm-last', 'm-class'].forEach((id) => $(id).addEventListener('keydown', (e) => { if (e.key === 'Enter') addGirl(); }));
    $('m-filter').addEventListener('input', renderGirls);
    $('m-filter-grade').addEventListener('change', renderGirls);
    $('b-create').addEventListener('click', createBackup);
    $('b-folder').addEventListener('click', () => window.bama.backupOpenFolder());
    renderAll();
  }

  function refresh(database) {
    db = database;
    editingGirl = null;
    editingItem = null;
    renderAll();
  }

  function renderAll() {
    renderGirls();
    renderNamedList('roles');
    renderNamedList('programs');
  }

  function showPanel(name) {
    document.querySelectorAll('.subtab').forEach((b) => b.setAttribute('aria-selected', String(b.dataset.panel === name)));
    document.querySelectorAll('.panel').forEach((p) => { p.hidden = p.id !== 'panel-' + name; });
    if (name === 'backups') renderBackups();
  }

  const gradeOf = (g) => Years.gradeOf(g.entryYear, db.schoolYear);
  const entryYearOf = (grade) => db.schoolYear - (Number(grade) - 1);
  const cleanClass = (text) => { const t = text.trim(); return /^\d+$/.test(t) ? Number(t) : t; };

  // ================= בנות =================
  async function addGirl() {
    const firstName = $('m-first').value.trim();
    const lastName = $('m-last').value.trim();
    const grade = $('m-grade').value;
    if (!firstName || !lastName) return toast('צריך שם פרטי ושם משפחה', true);
    if (!grade) return toast('צריך לבחור שנתון', true);
    const girl = { id: newId('g'), firstName, lastName, entryYear: entryYearOf(grade), classNum: cleanClass($('m-class').value) };
    const same = db.currentGirls.some((g) => normalize(g.firstName + g.lastName) === normalize(firstName + lastName) && gradeOf(g) === Number(grade));
    if (!(await App.commit((d) => d.girls.push(girl)))) return;
    toast(`${firstName} ${lastName} נוספה` + (same ? ' (שימי לב: יש כבר בת בשם הזה בשנתון)' : ''));
    $('m-first').value = $('m-last').value = $('m-class').value = '';
    $('m-first').focus();
  }

  function renderGirls() {
    const query = $('m-filter').value;
    const grade = $('m-filter-grade').value;
    const base = query.trim() ? db.matchGirls(query).filter((g) => gradeOf(g) <= 3) : db.sortByName(db.currentGirls);
    const list = base.filter((g) => !grade || String(gradeOf(g)) === grade);
    $('m-count').textContent = list.length > MAX_GIRLS
      ? `${list.length} בנות, מוצגות ${MAX_GIRLS}. חפשי שם כדי לצמצם`
      : list.length === 1 ? 'בת אחת' : `${list.length} בנות`;
    $('m-girls').replaceChildren(...list.slice(0, MAX_GIRLS).map((g) => (g.id === editingGirl ? girlEditRow(g) : girlRow(g))));
  }

  function girlRow(g) {
    const n = db.countOf(g.id);
    const edit = el('button', 'btn-link', 'עריכה');
    edit.type = 'button';
    edit.addEventListener('click', () => { editingGirl = g.id; renderGirls(); });
    const question = n ? `יימחקו גם ${n === 1 ? 'הבחירה שלה' : n + ' הבחירות שלה'}. בטוחה?` : 'בטוחה?';
    const actions = el('span', 'row-actions');
    actions.append(edit, deleteButton(() => deleteGirl(g), question));
    return row([`${g.firstName} ${g.lastName}`, Years.classLabel(g, db.schoolYear), timesLabel(n), actions]);
  }

  function girlEditRow(g) {
    const first = input(g.firstName, 'שם פרטי');
    const last = input(g.lastName, 'שם משפחה');
    const grade = gradeSelect(gradeOf(g));
    const cls = input(String(g.classNum ?? ''), 'כיתה');
    cls.classList.add('short');
    const fields = el('span', 'edit-fields');
    fields.append(first, last, grade, cls);
    const save = () => saveGirl(g, first.value, last.value, grade.value, cls.value);
    const actions = editActions(save, () => { editingGirl = null; renderGirls(); });
    [first, last, cls].forEach((i) => i.addEventListener('keydown', (e) => {
      if (e.key === 'Enter') save();
      if (e.key === 'Escape') { editingGirl = null; renderGirls(); }
    }));
    setTimeout(() => first.focus(), 0);
    const tr = el('tr', 'editing');
    const td = el('td');
    td.colSpan = 3;
    td.append(fields);
    const tdA = el('td', 'actions');
    tdA.append(actions);
    tr.append(td, tdA);
    return tr;
  }

  async function saveGirl(g, firstName, lastName, grade, cls) {
    firstName = firstName.trim();
    lastName = lastName.trim();
    if (!firstName || !lastName) return toast('צריך שם פרטי ושם משפחה', true);
    const ok = await App.commit((d) => {
      const t = d.girls.find((x) => x.id === g.id);
      Object.assign(t, { firstName, lastName, entryYear: entryYearOf(grade), classNum: cleanClass(cls) });
    });
    if (ok) toast('הפרטים עודכנו');
  }

  async function deleteGirl(g) {
    const ok = await App.commit((d) => {
      d.girls = d.girls.filter((x) => x.id !== g.id);
      d.selections = d.selections.filter((s) => s.girlId !== g.id);
    });
    if (ok) toast(`${g.firstName} ${g.lastName} נמחקה`);
  }

  // ================= תפקידים ותוכניות =================
  // אותו מסך לשניהם: שם, כמה פעמים בשימוש, ופעולות: שינוי שם / איחוד / מחיקה
  const KINDS = {
    roles: {
      kind: 'role', table: 'm-roles', noun: 'תפקיד', field: 'roleId', arr: 'roles',
      items: () => db.roles,
      label: (r) => r.name,
      count: (r) => db.data.selections.filter((s) => s.roleId === r.id).length,
      countLabel: (n) => (n === 1 ? 'בחירה אחת' : `${n} בחירות`),
      sameName: (r, name) => db.roles.find((x) => x.id !== r.id && normalize(x.name) === normalize(name))
    },
    programs: {
      kind: 'program', table: 'm-programs', noun: 'תוכנית', field: 'programId', arr: 'programs',
      items: () => db.programs,
      label: programLabel,
      count: (p) => db.selectionsOfProgram(p.id).length,
      countLabel: (n) => (n === 1 ? 'בחירה אחת' : `${n} בחירות`),
      sameName: (p, name) => db.programs.find((x) => x.id !== p.id && x.schoolYear === p.schoolYear && normalize(x.name) === normalize(name))
    }
  };

  function renderNamedList(key) {
    const K = KINDS[key];
    const items = K.items();
    $(K.table).replaceChildren(...(items.length ? items.map((item) => {
      const editing = editingItem && editingItem.kind === K.kind && editingItem.id === item.id;
      if (editing && editingItem.mode === 'rename') return renameRow(K, key, item);
      if (editing && editingItem.mode === 'merge') return mergeRow(K, key, item);
      const n = K.count(item);
      const actions = el('span', 'row-actions');
      actions.append(
        linkButton('שינוי שם', () => { editingItem = { kind: K.kind, id: item.id, mode: 'rename' }; renderNamedList(key); }),
        linkButton('איחוד', () => { editingItem = { kind: K.kind, id: item.id, mode: 'merge' }; renderNamedList(key); }),
        deleteButton(() => removeItem(K, item), n ? `יימחקו גם ${K.countLabel(n)}. בטוחה?` : 'בטוחה?')
      );
      return row([K.label(item), K.countLabel(n), actions]);
    }) : [row([`עוד אין ${K.noun === 'תפקיד' ? 'תפקידים' : 'תוכניות'}. הם נוצרים אוטומטית במסך ההזנה.`])]));
  }

  // בתוכנית משנים רק את השם – השנה נשארת
  function renameRow(K, key, item) {
    const name = input(item.name, 'שם חדש');
    const save = async () => {
      const value = name.value.trim();
      if (!value) return toast('צריך שם', true);
      if (K.sameName(item, value)) return toast(`יש כבר ${K.noun} בשם הזה. אפשר לאחד אותם בכפתור "איחוד"`, true);
      const ok = await App.commit((d) => { d[K.arr].find((x) => x.id === item.id).name = value; });
      if (ok) toast('השם שונה');
    };
    name.addEventListener('keydown', (e) => {
      if (e.key === 'Enter') save();
      if (e.key === 'Escape') { editingItem = null; renderNamedList(key); }
    });
    setTimeout(() => { name.focus(); name.select(); }, 0);
    return editRowOf([name, K.kind === 'program' ? el('span', 'hint-inline', Years.formatYear(item.schoolYear)) : ''],
      save, () => { editingItem = null; renderNamedList(key); });
  }

  // איחוד: כל הבחירות של הפריט עוברות לפריט אחר, והפריט נמחק
  function mergeRow(K, key, item) {
    const select = el('select', 'inline');
    select.setAttribute('aria-label', 'לאחד עם');
    const others = K.items().filter((x) => x.id !== item.id);
    select.append(...others.map((x) => { const o = el('option', '', K.label(x)); o.value = x.id; return o; }));
    const save = async () => {
      const target = others.find((x) => x.id === select.value);
      if (!target) return;
      const ok = await App.commit((d) => {
        // בת שכבר נמצאת בשניהם (באותה תוכנית ותפקיד) – לא תופיע פעמיים
        const keyOf = (s) => `${s.girlId}|${s.programId}|${s.roleId}`;
        for (const s of d.selections) if (s[K.field] === item.id) s[K.field] = target.id;
        const seen = new Set();
        d.selections = d.selections.filter((s) => { const k = keyOf(s); if (seen.has(k)) return false; seen.add(k); return true; });
        d[K.arr] = d[K.arr].filter((x) => x.id !== item.id);
      });
      if (ok) toast(`"${K.label(item)}" אוחד עם "${K.label(target)}"`);
    };
    const label = el('span', 'hint-inline', `${K.label(item)} ← לאחד עם:`);
    return editRowOf([label, select], save, () => { editingItem = null; renderNamedList(key); }, 'איחוד');
  }

  async function removeItem(K, item) {
    const ok = await App.commit((d) => {
      d[K.arr] = d[K.arr].filter((x) => x.id !== item.id);
      d.selections = d.selections.filter((s) => s[K.field] !== item.id);
    });
    if (ok) toast(`"${K.label(item)}" נמחק`);
  }

  // ================= גיבויים =================
  async function createBackup() {
    const res = await window.bama.backupCreate('ידני');
    if (!res.ok) return toast('הגיבוי נכשל: ' + res.error, true);
    toast('נשמר גיבוי');
    renderBackups();
  }

  async function renderBackups() {
    const res = await window.bama.backupList();
    if (!res.ok) return toast('לא הצלחתי לקרוא את הגיבויים: ' + res.error, true);
    $('b-dir').textContent = res.dir;
    $('b-list').replaceChildren(...(res.list.length ? res.list.map((b) => {
      // שם הקובץ: 2026-12-03_14-05-09_פתיחה.json
      const m = b.name.match(/^(\d{4})-(\d\d)-(\d\d)_(\d\d)-(\d\d)-\d\d_(.*)\.json$/);
      const when = m ? `${m[3]}/${m[2]}/${m[1]} ${m[4]}:${m[5]}` : b.name;
      const reason = m ? m[6].replace(/-/g, ' ') : '';
      return row([when, reason, `${Math.round(b.size / 1024)} KB`,
        deleteButton(() => restore(b.name), 'המצב הנוכחי יוחלף בגיבוי הזה (וגם הוא יגובה קודם). להמשיך?', 'שחזור')]);
    }) : [row(['עוד אין גיבויים'])]));
  }

  async function restore(name) {
    const res = await window.bama.backupRestore(name);
    if (!res.ok) return toast('השחזור נכשל: ' + res.error, true);
    location.reload(); // טוענים מחדש את התוכנה עם הנתונים המשוחזרים
  }

  // ================= עוזרים קטנים =================
  function input(value, label) {
    const i = el('input', 'inline');
    i.value = value;
    i.setAttribute('aria-label', label);
    i.placeholder = label;
    return i;
  }
  function gradeSelect(value) {
    const s = el('select', 'inline');
    s.setAttribute('aria-label', 'שנתון');
    for (const g of [1, 2, 3]) { const o = el('option', '', Years.gradeLabel(g)); o.value = String(g); s.append(o); }
    s.value = String(value);
    return s;
  }
  function linkButton(text, onClick) {
    const b = el('button', 'btn-link', text);
    b.type = 'button';
    b.addEventListener('click', onClick);
    return b;
  }
  function editActions(onSave, onCancel, saveText = 'שמירה') {
    const ok = el('button', 'btn-small primary', saveText);
    const cancel = el('button', 'btn-small', 'ביטול');
    ok.type = cancel.type = 'button';
    ok.addEventListener('click', onSave);
    cancel.addEventListener('click', onCancel);
    const span = el('span', 'row-actions');
    span.append(ok, cancel);
    return span;
  }
  function editRowOf(parts, onSave, onCancel, saveText) {
    const tr = el('tr', 'editing');
    const td = el('td');
    td.colSpan = 2;
    const fields = el('span', 'edit-fields');
    fields.append(...parts.filter(Boolean));
    td.append(fields);
    const tdA = el('td', 'actions');
    tdA.append(editActions(onSave, onCancel, saveText));
    tr.append(td, tdA);
    return tr;
  }

  window.Manage = { init, refresh, showPanel };
})();
