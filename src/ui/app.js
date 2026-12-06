// נקודת הכניסה של המסך: טוען את הנתונים, בונה אינדקסים, ומפעיל את המסכים והלשוניות.
// window.bama מגיע מ-preload.js, ו-Years מ-years.js
window.App = {};

(async function () {
  const $ = (id) => document.getElementById(id);
  const { normalize, programLabel } = UI;
  const schoolYear = Years.currentSchoolYear();
  $('year').textContent = 'שנת ' + Years.formatYear(schoolYear);

  const result = await window.bama.loadData();
  $('file').textContent = result.file;

  if (!result.ok) return showStatus('שגיאה בקריאת קובץ הנתונים: ' + result.error, true);

  $('status').hidden = true;
  let data = result.data;
  const views = [Entry, Search, NotChosen, Summary, Manage, Import];
  App.db = buildIndex(data);
  views.forEach((v) => v.init(App.db));
  setupTabs();

  // פעם ראשונה, עוד אין קובץ נתונים → ישר לייבוא רשימת הבנות
  if (result.isNew) {
    App.showTab('manage');
    Manage.showPanel('import');
    UI.toast('ברוכה הבאה! כדי להתחיל, ייבאי את רשימת הבנות מאקסל');
  }

  // כל שינוי בנתונים עובר מכאן: משנים עותק, שומרים לקובץ,
  // ורק אם השמירה הצליחה – מעדכנים את המסכים.
  App.commit = async function (change) {
    const draft = structuredClone(data);
    change(draft);
    const res = await window.bama.saveData(draft);
    if (!res.ok) {
      UI.toast('השמירה נכשלה: ' + res.error, true);
      return false;
    }
    data = draft;
    App.db = buildIndex(data);
    views.forEach((v) => v.refresh(App.db));
    return true;
  };

  function showStatus(text, isError) {
    $('status').textContent = text;
    $('status').classList.toggle('error', !!isError);
  }

  // "אינדקסים": מפות ופונקציות שמאפשרות למצוא מהר בת/תוכנית/תפקיד
  function buildIndex(data) {
    const girlById = new Map(data.girls.map((g) => [g.id, g]));
    const programById = new Map(data.programs.map((p) => [p.id, p]));
    const roleById = new Map(data.roles.map((r) => [r.id, r]));
    const words = new Map(data.girls.map((g) => [g.id, normalize(`${g.firstName} ${g.lastName}`).split(' ')]));

    const byGirl = new Map();
    const byProgram = new Map();
    for (const s of data.selections) {
      if (!byGirl.has(s.girlId)) byGirl.set(s.girlId, []);
      byGirl.get(s.girlId).push(s);
      if (!byProgram.has(s.programId)) byProgram.set(s.programId, []);
      byProgram.get(s.programId).push(s);
    }
    const dateOf = (s) => programById.get(s.programId).date;
    for (const list of byGirl.values()) list.sort((a, b) => dateOf(b).localeCompare(dateOf(a)));

    const byName = (a, b) => a.lastName.localeCompare(b.lastName, 'he') || a.firstName.localeCompare(b.firstName, 'he');

    return {
      data, schoolYear, girlById, programById, roleById,
      girls: data.girls,
      // רק בנות שלומדות עכשיו בסמינר (א׳, ב׳, ג׳) – בלי בוגרות
      currentGirls: data.girls.filter((g) => {
        const grade = Years.gradeOf(g.entryYear, schoolYear);
        return grade >= 1 && grade <= 3;
      }),
      // תוכניות מהחדשה לישנה
      programs: [...data.programs].sort((a, b) => b.date.localeCompare(a.date)),
      roles: [...data.roles].sort((a, b) => a.name.localeCompare(b.name, 'he')),
      selectionsOf: (girlId) => byGirl.get(girlId) || [],
      selectionsOfProgram: (programId) => byProgram.get(programId) || [],
      countOf: (girlId) => (byGirl.get(girlId) || []).length,
      countInYear: (girlId, year) => (byGirl.get(girlId) || [])
        .filter((s) => programById.get(s.programId).schoolYear === year).length,

      // כל מילה שהוקלדה צריכה להתאים לתחילת מילה כלשהי בשם: "רחל כ" → רחל כהן
      matchGirls(query) {
        const q = normalize(query);
        if (!q) return [];
        const qw = q.split(' ');
        return data.girls.filter((g) => qw.every((x) => words.get(g.id).some((w) => w.startsWith(x)))).sort(byName);
      },
      sortByName: (list) => [...list].sort(byName),

      // מוצא תוכנית לפי מה שהוקלד: "מחנה תשפ״ז", או רק "מחנה" (של השנה הנוכחית)
      findProgram(text) {
        const t = normalize(text);
        if (!t) return null;
        return data.programs.find((p) => normalize(programLabel(p)) === t) ||
          data.programs.find((p) => p.schoolYear === schoolYear && normalize(p.name) === t) || null;
      },
      findRole(text) {
        const t = normalize(text);
        return t ? data.roles.find((r) => normalize(r.name) === t) || null : null;
      },
      // כל הערכים שהוקלדו פעם ב"מי בחרה" – להשלמה אוטומטית
      chosenByValues: [...new Set(data.selections.map((s) => s.chosenBy).filter(Boolean))].sort()
    };
  }

  function setupTabs() {
    const tabs = document.querySelectorAll('.tab');
    tabs.forEach((tab) => tab.addEventListener('click', () => show(tab.dataset.view)));
    App.showTab = show; // מסכים אחרים יכולים לעבור לשונית (למשל: מ"מי לא נבחרה" לכרטיס בת)
    show('search');

    function show(view) {
      tabs.forEach((t) => t.setAttribute('aria-selected', String(t.dataset.view === view)));
      document.querySelectorAll('.view').forEach((v) => { v.hidden = v.id !== 'view-' + view; });
      if (view === 'search') Search.focus();
      if (view === 'entry') Entry.focus();
    }
  }
})();
