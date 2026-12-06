// עוזרים קטנים שכל המסכים משתמשים בהם. זמינים בתור UI.something
(function () {
  // יצירת אלמנט עם טקסט (textContent – בטוח גם לשמות עם תווים מיוחדים)
  function el(tag, className, text) {
    const e = document.createElement(tag);
    if (className) e.className = className;
    if (text !== undefined && text !== null) e.textContent = text;
    return e;
  }

  // שורת טבלה: מספרים מיושרים לשמאל. תא יכול להיות גם אלמנט (כפתור)
  function row(cells, className) {
    const tr = el('tr', className);
    for (const c of cells) {
      if (c instanceof Node) { const td = el('td', 'actions'); td.append(c); tr.append(td); }
      else tr.append(el('td', typeof c === 'number' ? 'n' : '', c));
    }
    return tr;
  }

  // 2026-11-11 → 11/11/2026
  function formatDate(iso) {
    const [y, m, d] = iso.split('-');
    return `${d}/${m}/${y}`;
  }

  // התאריך של היום בפורמט 2026-12-03 (לפי השעון של המחשב)
  function todayISO() {
    const d = new Date();
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  }

  // להשוואה ולחיפוש: בלי ניקוד, בלי גרשיים, בלי רווחים כפולים
  function normalize(text) {
    return String(text)
      .replace(/[֑-ׇ]/g, '')
      .replace(/[׳״'"`\-]/g, '')
      .replace(/\s+/g, ' ')
      .trim()
      .toLowerCase();
  }

  // "נבחרה פעם אחת" / "נבחרה 3 פעמים" / "לא נבחרה"
  function timesLabel(n) {
    if (n === 0) return 'לא נבחרה';
    if (n === 1) return 'נבחרה פעם אחת';
    if (n === 2) return 'נבחרה פעמיים';
    return `נבחרה ${n} פעמים`;
  }

  // "מחנה" + 5787 → "מחנה תשפ״ז"
  function programLabel(p) {
    return `${p.name} ${Years.formatYear(p.schoolYear)}`;
  }

  // מזהה ייחודי לשורה חדשה
  function newId(prefix) {
    return prefix + Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
  }

  // כפתור מחיקה בשני שלבים: "מחיקה" → "בטוחה? כן / לא"
  // question: אפשר לשאול שאלה מפורטת יותר ("יימחקו גם 3 בחירות. בטוחה?")
  function deleteButton(onConfirm, question = 'בטוחה?', label = 'מחיקה') {
    const wrap = el('span', 'del');
    const ask = el('button', 'btn-link danger', label);
    ask.type = 'button';
    ask.addEventListener('click', () => {
      const yes = el('button', 'btn-small danger', 'כן');
      const no = el('button', 'btn-small', 'לא');
      yes.type = no.type = 'button';
      yes.addEventListener('click', onConfirm);
      no.addEventListener('click', () => wrap.replaceChildren(ask));
      wrap.replaceChildren(el('span', 'del-q', question), yes, no);
      no.focus();
    });
    wrap.append(ask);
    return wrap;
  }

  // הודעה קטנה בתחתית המסך שנעלמת לבד
  let toastTimer;
  function toast(text, isError) {
    let t = document.getElementById('toast');
    if (!t) { t = el('div'); t.id = 'toast'; t.setAttribute('role', 'status'); document.body.append(t); }
    t.textContent = text;
    t.className = 'toast show' + (isError ? ' error' : '');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => { t.className = 'toast'; }, isError ? 6000 : 3000);
  }

  window.UI = { el, row, formatDate, todayISO, normalize, timesLabel, programLabel, newId, deleteButton, toast };
})();
