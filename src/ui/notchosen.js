// מסך "מי לא נבחרה": הבנות שלא נבחרו השנה / אף פעם, מחולקות לפי כיתות.
// לחיצה על שם פותחת את הכרטיס שלה במסך החיפוש.
(function () {
  const { el, timesLabel } = UI;
  const $ = (id) => document.getElementById(id);

  let db;

  function init(database) {
    db = database;
    document.querySelectorAll('input[name=nc-mode]').forEach((r) => r.addEventListener('change', render));
    $('nc-grade').addEventListener('change', () => { fillClasses(); render(); });
    $('nc-class').addEventListener('change', render);
    fillClasses();
    render();
  }

  function refresh(database) {
    db = database;
    fillClasses();
    render();
  }

  const mode = () => document.querySelector('input[name=nc-mode]:checked').value;
  const gradeOf = (g) => Years.gradeOf(g.entryYear, db.schoolYear);

  // רשימת הכיתות לפי השנתון שנבחר: "ג׳1", "ג׳2"... או "כיתה 1" כשאין שנתון
  function fillClasses() {
    const grade = $('nc-grade').value;
    const current = $('nc-class').value;
    const nums = [...new Set(db.currentGirls.map((g) => String(g.classNum ?? '')))]
      .sort((a, b) => a.localeCompare(b, 'he', { numeric: true }));
    const options = [['', 'כל הכיתות'], ...nums.filter(Boolean).map((n) =>
      [n, grade ? Years.classLabel({ entryYear: db.schoolYear - (+grade - 1), classNum: n }, db.schoolYear) : `כיתה ${n}`])];
    $('nc-class').replaceChildren(...options.map(([value, text]) => {
      const o = el('option', '', text);
      o.value = value;
      return o;
    }));
    if (options.some(([v]) => v === current)) $('nc-class').value = current;
  }

  function render() {
    const m = mode();
    const grade = $('nc-grade').value;
    const classNum = $('nc-class').value;

    const list = db.currentGirls
      .filter((g) => !grade || String(gradeOf(g)) === grade)
      .filter((g) => !classNum || String(g.classNum) === classNum)
      .filter((g) => (m === 'year' ? db.countInYear(g.id, db.schoolYear) : db.countOf(g.id)) === 0);

    const what = m === 'year' ? `השנה (${Years.formatYear(db.schoolYear)})` : 'אף פעם';
    $('nc-title').textContent = list.length === 0 ? `אין בנות שלא נבחרו ${what}`
      : list.length === 1 ? `בת אחת לא נבחרה ${what}` : `${list.length} בנות לא נבחרו ${what}`;

    // קיבוץ לפי כיתה: ג׳ קודם (הן עוזבות ראשונות), ואז ב׳ ו-א׳
    const groups = new Map();
    for (const g of db.sortByName(list)) {
      const key = `${gradeOf(g)}-${g.classNum}`;
      if (!groups.has(key)) groups.set(key, []);
      groups.get(key).push(g);
    }
    const keys = [...groups.keys()].sort((a, b) => {
      const [ga, ca] = [a.slice(0, a.indexOf('-')), a.slice(a.indexOf('-') + 1)];
      const [gb, cb] = [b.slice(0, b.indexOf('-')), b.slice(b.indexOf('-') + 1)];
      return Number(gb) - Number(ga) || ca.localeCompare(cb, 'he', { numeric: true });
    });

    $('nc-groups').replaceChildren(...keys.map((key) => {
      const girls = groups.get(key);
      const card = el('section', 'nc-card');
      card.append(el('h3', '', `${Years.classLabel(girls[0], db.schoolYear)} · ${girls.length}`));
      const ul = el('ul');
      for (const g of girls) {
        const li = el('li');
        const btn = el('button', 'nc-girl');
        btn.type = 'button';
        btn.title = 'פתיחת הכרטיס של הבת';
        btn.append(el('span', '', `${g.firstName} ${g.lastName}`));
        // במצב "השנה": האם נבחרה בשנים קודמות?
        if (m === 'year') {
          const before = db.countOf(g.id);
          btn.append(el('span', 'nc-past' + (before === 0 ? ' never' : ''), before === 0 ? 'אף פעם' : timesLabel(before) + ' בעבר'));
        }
        btn.addEventListener('click', () => Search.openGirl(g.id));
        li.append(btn);
        ul.append(li);
      }
      card.append(ul);
      return card;
    }));
  }

  window.NotChosen = { init, refresh };
})();
