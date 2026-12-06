// מסך "סיכום": כרטיסים, טבלת תוכניות וטבלת שנתונים
(function () {
  const { el, row, formatDate, programLabel } = UI;
  const $ = (id) => document.getElementById(id);

  function render(db) {
    const { data, schoolYear } = db;
    const currentGirls = db.girls.filter((g) => Years.gradeOf(g.entryYear, schoolYear) <= 3);
    const chosen = (g) => db.countOf(g.id) > 0;

    const cards = [
      [currentGirls.length, 'בנות בסמינר'],
      [data.programs.length, 'תוכניות'],
      [data.roles.length, 'סוגי תפקידים'],
      [data.selections.length, 'בחירות'],
      [currentGirls.filter((g) => !chosen(g)).length, 'לא נבחרו אף פעם']
    ];
    $('summary').replaceChildren(...cards.map(([num, label]) => {
      const div = el('div', 'card');
      div.append(el('div', 'num', num.toLocaleString('he-IL')), el('div', 'label', label));
      return div;
    }));

    $('programs').replaceChildren(...db.programs.map((p) => {
      const sel = db.selectionsOfProgram(p.id);
      const roles = new Set(sel.map((s) => s.roleId)).size;
      const girls = new Set(sel.map((s) => s.girlId)).size;
      return row([programLabel(p), roles, girls]);
    }));

    $('grades').replaceChildren(...[1, 2, 3].map((grade) => {
      const ofGrade = currentGirls.filter((g) => Years.gradeOf(g.entryYear, schoolYear) === grade);
      const n = ofGrade.filter(chosen).length;
      return row([Years.gradeLabel(grade), ofGrade.length, n, ofGrade.length - n]);
    }));
  }

  window.Summary = { init: render, refresh: render };
})();
