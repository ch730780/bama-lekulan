// מסך "חיפוש בת": תיבת חיפוש, רשימת תוצאות, וכרטיס עם כל ההיסטוריה של הבת
(function () {
  const { el, row, formatDate, timesLabel, programLabel, deleteButton, toast } = UI;
  const $ = (id) => document.getElementById(id);
  const MAX_RESULTS = 100;

  let db;
  let results = [];     // הבנות שמוצגות כרגע ברשימה
  let activeIndex = -1; // איזו שורה מסומנת (לניווט בחצים)
  let selectedId = null;

  function init(database) {
    db = database;
    $('search-input').addEventListener('input', () => update(true));
    $('grade-filter').addEventListener('change', () => update(true));
    $('search-input').addEventListener('keydown', onKey);
    update(true);
  }

  // אחרי שמירה: מציירים מחדש ומשאירים את אותה בת פתוחה
  function refresh(database) {
    db = database;
    update(false);
    if (selectedId && db.girlById.has(selectedId)) renderGirl(db.girlById.get(selectedId));
  }

  function update(autoSelect) {
    const query = $('search-input').value;
    const grade = $('grade-filter').value;
    // רק בנות א׳–ג׳ (בלי בוגרות), ואם נבחר שנתון – רק ממנו
    const gradeOk = (g) => {
      const gr = Years.gradeOf(g.entryYear, db.schoolYear);
      return gr >= 1 && gr <= 3 && (!grade || String(gr) === grade);
    };

    if (!query.trim() && !grade) {
      results = [];
      $('results-count').textContent = 'הקלידי שם של בת, או בחרי שנתון';
    } else {
      const base = query.trim() ? db.matchGirls(query) : db.sortByName(db.currentGirls);
      results = base.filter(gradeOk);
      if (!results.length) $('results-count').textContent = 'לא נמצאה בת בשם הזה';
    }
    activeIndex = results.length ? 0 : -1;
    renderList();
    if (autoSelect && results.length === 1) select(results[0].id);
  }

  function renderList() {
    const shown = results.slice(0, MAX_RESULTS);
    if (results.length) {
      $('results-count').textContent = results.length > MAX_RESULTS
        ? `נמצאו ${results.length} בנות, מוצגות ${MAX_RESULTS}. הקלידי עוד כדי לצמצם`
        : results.length === 1 ? 'נמצאה בת אחת' : `נמצאו ${results.length} בנות`;
    }
    $('results').replaceChildren(...shown.map((g, i) => {
      const li = el('li');
      const btn = el('button', 'result');
      btn.type = 'button';
      btn.classList.toggle('active', i === activeIndex);
      btn.classList.toggle('selected', g.id === selectedId);
      const count = db.countOf(g.id);
      btn.append(
        el('span', 'r-name', `${g.firstName} ${g.lastName}`),
        el('span', 'r-class', Years.classLabel(g, db.schoolYear)),
        el('span', 'r-count' + (count === 0 ? ' zero' : ''), count === 0 ? 'לא נבחרה' : count)
      );
      btn.addEventListener('click', () => { activeIndex = i; select(g.id); });
      li.append(btn);
      return li;
    }));
  }

  // חצים למעלה/למטה בתוך תיבת החיפוש, Enter לבחירה
  function onKey(e) {
    const shown = Math.min(results.length, MAX_RESULTS);
    if (!shown) return;
    if (e.key === 'ArrowDown') activeIndex = Math.min(activeIndex + 1, shown - 1);
    else if (e.key === 'ArrowUp') activeIndex = Math.max(activeIndex - 1, 0);
    else if (e.key === 'Enter') { select(results[activeIndex].id); return; }
    else return;
    e.preventDefault();
    renderList();
    $('results').children[activeIndex]?.scrollIntoView({ block: 'nearest' });
  }

  function select(id) {
    selectedId = id;
    renderList();
    renderGirl(db.girlById.get(id));
  }

  function renderGirl(girl) {
    const box = $('girl');
    const all = db.selectionsOf(girl.id);
    const thisYear = db.countInYear(girl.id, db.schoolYear);
    const head = el('div', 'g-head');
    head.append(
      el('h2', '', `${girl.firstName} ${girl.lastName}`),
      el('span', 'g-meta', Years.classLabel(girl, db.schoolYear))
    );

    const stats = el('div', 'g-stats');
    const last = all[0] && db.programById.get(all[0].programId);
    stats.append(
      stat(timesLabel(all.length), 'סך הכול'),
      stat(timesLabel(thisYear), `השנה (${Years.formatYear(db.schoolYear)})`),
      stat(last ? programLabel(last) : '—', 'נבחרה לאחרונה')
    );

    box.replaceChildren(head, stats);

    if (!all.length) {
      box.append(el('p', 'empty', 'הבת הזאת עוד לא נבחרה לאף תפקיד.'));
      return;
    }

    const table = el('table', 'history');
    const thead = el('thead');
    thead.append(row(['תוכנית', 'תפקיד', 'מי בחרה', '']));
    thead.querySelectorAll('td').forEach((td) => { const th = el('th', '', td.textContent); td.replaceWith(th); });
    const tbody = el('tbody');
    for (const s of all) {
      const p = db.programById.get(s.programId);
      tbody.append(row([programLabel(p), db.roleById.get(s.roleId).name, s.chosenBy,
        deleteButton(() => removeSelection(s))]));
    }
    table.append(thead, tbody);
    box.append(el('h3', '', 'כל הבחירות'), table);
  }

  async function removeSelection(s) {
    const ok = await App.commit((d) => { d.selections = d.selections.filter((x) => x.id !== s.id); });
    if (ok) toast('הבחירה נמחקה');
  }

  function stat(value, label) {
    const d = el('div', 'stat');
    d.append(el('div', 'value', value), el('div', 'label', label));
    return d;
  }

  function focus() { $('search-input').focus(); }

  // פתיחת הכרטיס של בת מסוימת ממסך אחר
  function openGirl(id) {
    const g = db.girlById.get(id);
    $('grade-filter').value = '';
    $('search-input').value = `${g.firstName} ${g.lastName}`;
    update(false);
    activeIndex = Math.max(0, results.findIndex((x) => x.id === id));
    App.showTab('search');
    select(id);
  }

  window.Search = { init, refresh, focus, openGirl };
})();
