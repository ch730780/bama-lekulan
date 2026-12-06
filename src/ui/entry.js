// מסך "הזנת בחירות": המורה מקלידה את הדף שקיבלה.
// 1. תוכנית (קיימת, או חדשה שתיווצר אוטומטית)
// 2. תפקיד  (קיים, או חדש שייווצר אוטומטית)
// 3. מי בחרה (לא חובה)
// 4. בנות – ליד כל אחת רואים כמה פעמים כבר נבחרה
// למטה: מי כבר נבחרה לתוכנית הזאת, עם עריכה ומחיקה.
(function () {
  const { el, row, formatDate, todayISO, normalize, timesLabel, programLabel, newId, deleteButton, toast } = UI;
  const $ = (id) => document.getElementById(id);
  const MAX_SUGGEST = 8;

  let db;
  let staged = [];       // הבנות שהוקלדו ועוד לא נשמרו (מזהים)
  let suggestions = [];  // ההצעות שמתחת לתיבת השם
  let activeSuggest = 0;
  let editingId = null;  // איזו בחירה נמצאת כרגע בעריכה

  function init(database) {
    db = database;
    $('e-program').addEventListener('input', onContextChange);
    $('e-role').addEventListener('input', onContextChange);
    $('e-girl').addEventListener('input', updateSuggestions);
    $('e-girl').addEventListener('keydown', onGirlKey);
    $('e-girl').addEventListener('blur', () => setTimeout(hideSuggestions, 150));
    $('e-save').addEventListener('click', save);
    fillDatalists();
    onContextChange();
  }

  function refresh(database) {
    db = database;
    fillDatalists();
    onContextChange();
  }

  function focus() {
    ($('e-program').value ? ($('e-role').value ? $('e-girl') : $('e-role')) : $('e-program')).focus();
  }

  // ---------- רשימות להשלמה אוטומטית ----------
  function fillDatalists() {
    fill('dl-programs', db.programs.map(programLabel));
    fill('dl-roles', db.roles.map((r) => r.name));
    fill('dl-chosenby', db.chosenByValues);
  }
  function fill(id, values) {
    $(id).replaceChildren(...values.map((v) => { const o = el('option'); o.value = v; return o; }));
  }

  // ---------- תוכנית ותפקיד ----------
  // מה המורה בחרה כרגע: תוכנית/תפקיד קיימים, או שם של חדשים
  function context() {
    const programText = $('e-program').value.trim();
    const roleText = $('e-role').value.trim();
    const program = db.findProgram(programText);
    const role = db.findRole(roleText);
    return { programText, roleText, program, role };
  }

  function onContextChange() {
    const c = context();
    editingId = null;

    // רמז ליד התוכנית
    setHint('e-program-hint',
      !c.programText ? '' :
      c.program ? 'תוכנית קיימת' :
      `תוכנית חדשה – תיווצר בשמירה (${Years.formatYear(db.schoolYear)})`, !c.program && c.programText);

    // רמז ליד התפקיד
    setHint('e-role-hint',
      !c.roleText ? '' : c.role ? 'תפקיד קיים' : 'תפקיד חדש – ייווצר בשמירה', !c.role && c.roleText);

    renderStaged();
    renderExisting();
  }

  function setHint(id, text, isNew) {
    $(id).textContent = text;
    $(id).classList.toggle('new', !!isNew);
  }

  // ---------- הקלדת שם בת ----------
  function updateSuggestions() {
    const text = $('e-girl').value;
    suggestions = db.matchGirls(text)
      .filter((g) => Years.gradeOf(g.entryYear, db.schoolYear) <= 3)
      .slice(0, MAX_SUGGEST);
    activeSuggest = 0;
    renderSuggestions(text);
  }

  function renderSuggestions(text) {
    const ul = $('e-suggest');
    if (!text.trim()) return hideSuggestions();
    if (!suggestions.length) {
      ul.replaceChildren(el('li', 's-empty', 'לא נמצאה בת בשם הזה'));
      ul.hidden = false;
      return;
    }
    ul.replaceChildren(...suggestions.map((g, i) => {
      const li = el('li');
      const btn = el('button', 's-item' + (i === activeSuggest ? ' active' : ''));
      btn.type = 'button';
      const n = db.countOf(g.id);
      btn.append(
        el('span', 'r-name', `${g.firstName} ${g.lastName}`),
        el('span', 'r-class', Years.classLabel(g, db.schoolYear)),
        el('span', 'r-count' + (n === 0 ? ' zero' : ''), timesLabel(n))
      );
      btn.addEventListener('mousedown', (e) => e.preventDefault()); // שהתיבה לא תאבד פוקוס
      btn.addEventListener('click', () => addGirl(g.id));
      li.append(btn);
      return li;
    }));
    ul.hidden = false;
  }

  function hideSuggestions() {
    $('e-suggest').hidden = true;
  }

  function onGirlKey(e) {
    if (e.key === 'Escape') { $('e-girl').value = ''; hideSuggestions(); return; }
    if (!suggestions.length || $('e-suggest').hidden) return;
    if (e.key === 'ArrowDown') activeSuggest = Math.min(activeSuggest + 1, suggestions.length - 1);
    else if (e.key === 'ArrowUp') activeSuggest = Math.max(activeSuggest - 1, 0);
    else if (e.key === 'Enter') { addGirl(suggestions[activeSuggest].id); e.preventDefault(); return; }
    else return;
    e.preventDefault();
    renderSuggestions($('e-girl').value);
  }

  function addGirl(id) {
    if (staged.includes(id)) {
      toast('הבת הזאת כבר ברשימה');
    } else {
      staged.push(id);
    }
    $('e-girl').value = '';
    hideSuggestions();
    renderStaged();
    $('e-girl').focus();
  }

  // ---------- הרשימה שעוד לא נשמרה ----------
  // מחזיר לכל בת: האם היא כבר בתפקיד הזה בתוכנית (כפילות), ובאילו תפקידים אחרים היא בתוכנית
  function checkGirl(girlId, c) {
    if (!c.program) return { duplicate: false, otherRoles: [] };
    const inProgram = db.selectionsOfProgram(c.program.id).filter((s) => s.girlId === girlId);
    return {
      duplicate: !!c.role && inProgram.some((s) => s.roleId === c.role.id),
      otherRoles: inProgram.filter((s) => !c.role || s.roleId !== c.role.id).map((s) => db.roleById.get(s.roleId).name)
    };
  }

  function renderStaged() {
    const c = context();
    const list = $('e-staged');
    list.replaceChildren(...staged.map((id) => {
      const g = db.girlById.get(id);
      const check = checkGirl(id, c);
      const li = el('li', 'staged' + (check.duplicate ? ' dup' : ''));

      const main = el('div', 'st-main');
      main.append(el('span', 'st-name', `${g.firstName} ${g.lastName}`), el('span', 'r-class', Years.classLabel(g, db.schoolYear)));

      // מידע למורה: כמה פעמים כבר נבחרה, ומתי לאחרונה
      const all = db.selectionsOf(id);
      const thisYear = db.countInYear(id, db.schoolYear);
      let info = timesLabel(all.length);
      if (all.length) {
        info += ` (השנה: ${thisYear})`;
        const last = all[0];
        info += ` · לאחרונה: ${db.roleById.get(last.roleId).name}, ${programLabel(db.programById.get(last.programId))}`;
      }
      const infoEl = el('div', 'st-info' + (all.length === 0 ? ' never' : thisYear >= 2 ? ' many' : ''), info);

      const notes = el('div', 'st-notes');
      if (check.duplicate) notes.append(el('span', 'warn', 'כבר נמצאת בתפקיד הזה בתוכנית – לא תישמר שוב'));
      else if (check.otherRoles.length) notes.append(el('span', 'note', 'כבר בתוכנית הזאת בתפקיד: ' + check.otherRoles.join(', ')));

      const remove = el('button', 'btn-x', '×');
      remove.type = 'button';
      remove.title = 'הסרה מהרשימה';
      remove.setAttribute('aria-label', `הסרת ${g.firstName} ${g.lastName} מהרשימה`);
      remove.addEventListener('click', () => { staged = staged.filter((x) => x !== id); renderStaged(); });

      const body = el('div', 'st-body');
      body.append(main, infoEl, notes);
      li.append(body, remove);
      return li;
    }));

    // כפתור השמירה וההסבר שלידו
    const toSave = staged.filter((id) => !checkGirl(id, c).duplicate);
    const btn = $('e-save');
    btn.textContent = toSave.length === 0 ? 'שמירה' : toSave.length === 1 ? 'שמירת בת אחת' : `שמירת ${toSave.length} בנות`;
    btn.disabled = toSave.length === 0;

    const parts = [];
    if (!c.programText) parts.push('חסרה תוכנית');
    else if (!c.program) parts.push(`תיווצר תוכנית חדשה: ${c.programText}`);
    if (!c.roleText) parts.push('חסר תפקיד');
    else if (!c.role) parts.push(`ייווצר תפקיד חדש: ${c.roleText}`);
    $('e-save-hint').textContent = parts.join(' · ');
    $('e-staged-empty').hidden = staged.length > 0;
  }

  // ---------- שמירה ----------
  // "מחנה תשפ״ז" → "מחנה" (השנה נשמרת בנפרד)
  function stripYear(text, year) {
    const words = text.trim().split(/\s+/);
    const last = normalize(words[words.length - 1]);
    const isYear = [year - 1, year, year + 1].some((y) => normalize(Years.formatYear(y)) === last);
    return isYear && words.length > 1 ? words.slice(0, -1).join(' ') : text.trim();
  }

  async function save() {
    const c = context();
    if (!c.programText) { toast('צריך לבחור תוכנית', true); return $('e-program').focus(); }
    if (!c.roleText) { toast('צריך לבחור תפקיד', true); return $('e-role').focus(); }
    // תוכנית: קיימת, או חדשה של שנת הלימודים הנוכחית.
    // התאריך נשמר אוטומטית (היום) – רק כדי לסדר את התוכניות מהחדשה לישנה.
    let program = c.program;
    let newProgram = null;
    if (!program) {
      const schoolYear = db.schoolYear;
      const name = stripYear(c.programText, schoolYear);
      program = db.data.programs.find((p) => p.schoolYear === schoolYear && normalize(p.name) === normalize(name));
      if (!program) program = newProgram = { id: newId('p'), name, date: todayISO(), schoolYear };
    }
    let role = c.role;
    const newRole = role ? null : { id: newId('r'), name: c.roleText };
    if (!role) role = newRole;

    const ctx = { ...c, program: newProgram ? null : program, role: newRole ? null : role };
    const toSave = staged.filter((id) => !checkGirl(id, ctx).duplicate);
    if (!toSave.length) return;

    const chosenBy = $('e-chosenby').value.trim();
    const createdAt = todayISO();
    const ok = await App.commit((d) => {
      if (newProgram) d.programs.push(newProgram);
      if (newRole) d.roles.push(newRole);
      for (const girlId of toSave) {
        d.selections.push({ id: newId('s'), girlId, programId: program.id, roleId: role.id, chosenBy, createdAt });
      }
    });
    if (!ok) return;

    toast(`נשמרו ${toSave.length === 1 ? 'בת אחת' : toSave.length + ' בנות'} ל${role.name} ב${programLabel(program)}`);
    staged = [];
    $('e-program').value = programLabel(program); // נשארים באותה תוכנית – לתפקיד הבא
    $('e-role').value = '';
    onContextChange();
    $('e-role').focus();
  }

  // ---------- מי כבר נבחרה לתוכנית הזאת ----------
  function renderExisting() {
    const c = context();
    const box = $('e-existing');
    if (!c.program) {
      $('e-existing-title').hidden = true;
      box.replaceChildren();
      return;
    }
    const sel = db.selectionsOfProgram(c.program.id);
    $('e-existing-title').hidden = false;
    $('e-existing-title').textContent = sel.length
      ? `כבר נבחרו ל${programLabel(c.program)} (${sel.length})`
      : `עוד לא נבחרו בנות ל${programLabel(c.program)}`;

    // קיבוץ לפי תפקיד
    const groups = new Map();
    for (const s of sel) {
      if (!groups.has(s.roleId)) groups.set(s.roleId, []);
      groups.get(s.roleId).push(s);
    }
    const roleIds = [...groups.keys()].sort((a, b) => db.roleById.get(a).name.localeCompare(db.roleById.get(b).name, 'he'));

    box.replaceChildren(...roleIds.map((roleId) => {
      const group = el('div', 'role-group' + (c.role && c.role.id === roleId ? ' current' : ''));
      const list = groups.get(roleId).map((s) => ({ s, g: db.girlById.get(s.girlId) }))
        .sort((a, b) => a.g.lastName.localeCompare(b.g.lastName, 'he') || a.g.firstName.localeCompare(b.g.firstName, 'he'));
      group.append(el('h3', '', `${db.roleById.get(roleId).name} (${list.length})`));
      const table = el('table', 'existing');
      const tbody = el('tbody');
      for (const { s, g } of list) tbody.append(s.id === editingId ? editRow(s, g) : viewRow(s, g));
      table.append(tbody);
      group.append(table);
      return group;
    }));
  }

  function viewRow(s, g) {
    const edit = el('button', 'btn-link', 'עריכה');
    edit.type = 'button';
    edit.addEventListener('click', () => { editingId = s.id; renderExisting(); });
    const actions = el('span', 'row-actions');
    actions.append(edit, deleteButton(() => removeSelection(s, g)));
    return row([`${g.firstName} ${g.lastName}`, Years.classLabel(g, db.schoolYear), s.chosenBy, actions]);
  }

  function editRow(s, g) {
    const roleInput = el('input', 'inline');
    roleInput.setAttribute('list', 'dl-roles');
    roleInput.value = db.roleById.get(s.roleId).name;
    roleInput.setAttribute('aria-label', 'תפקיד');
    const byInput = el('input', 'inline');
    byInput.setAttribute('list', 'dl-chosenby');
    byInput.value = s.chosenBy;
    byInput.placeholder = 'מי בחרה (לא חובה)';
    byInput.setAttribute('aria-label', 'מי בחרה');

    const ok = el('button', 'btn-small primary', 'שמירה');
    const cancel = el('button', 'btn-small', 'ביטול');
    ok.type = cancel.type = 'button';
    cancel.addEventListener('click', () => { editingId = null; renderExisting(); });
    ok.addEventListener('click', () => saveEdit(s, roleInput.value, byInput.value));
    [roleInput, byInput].forEach((i) => i.addEventListener('keydown', (e) => {
      if (e.key === 'Enter') saveEdit(s, roleInput.value, byInput.value);
      if (e.key === 'Escape') { editingId = null; renderExisting(); }
    }));

    const fields = el('span', 'edit-fields');
    fields.append(roleInput, byInput);
    const actions = el('span', 'row-actions');
    actions.append(ok, cancel);
    const tr = row([`${g.firstName} ${g.lastName}`, Years.classLabel(g, db.schoolYear), fields, actions], 'editing');
    setTimeout(() => roleInput.focus(), 0);
    return tr;
  }

  async function saveEdit(s, roleText, chosenBy) {
    roleText = roleText.trim();
    if (!roleText) { toast('צריך תפקיד', true); return; }
    const existingRole = db.findRole(roleText);
    const newRole = existingRole ? null : { id: newId('r'), name: roleText };
    const roleId = (existingRole || newRole).id;
    const clash = db.selectionsOfProgram(s.programId).some((x) => x.id !== s.id && x.girlId === s.girlId && x.roleId === roleId);
    if (clash) { toast('הבת כבר נמצאת בתפקיד הזה בתוכנית', true); return; }

    const ok = await App.commit((d) => {
      if (newRole) d.roles.push(newRole);
      const target = d.selections.find((x) => x.id === s.id);
      target.roleId = roleId;
      target.chosenBy = chosenBy.trim();
    });
    if (ok) toast(newRole ? `נשמר. נוצר תפקיד חדש: ${roleText}` : 'השינוי נשמר');
  }

  async function removeSelection(s, g) {
    const ok = await App.commit((d) => { d.selections = d.selections.filter((x) => x.id !== s.id); });
    if (ok) toast(`${g.firstName} ${g.lastName} הוסרה מהתפקיד`);
  }

  window.Entry = { init, refresh, focus };
})();
