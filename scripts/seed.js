// יוצר קובץ נתוני דמה: 600 בנות, תוכניות מ-3 שנים, תפקידים ובחירות.
// הפעלה:  npm run seed          (לא דורס קובץ קיים)
//          npm run seed:force    (דורס – מוחק את הנתונים הקיימים!)
const fs = require('fs');
const store = require('../src/data/store');
const Years = require('../src/shared/years');

const force = process.argv.includes('--force');
const file = store.dataFilePath();

if (fs.existsSync(file) && !force) {
  console.log(`כבר קיים קובץ נתונים:\n  ${file}\nכדי לדרוס אותו הריצי: npm run seed:force`);
  process.exit(0);
}

// מחולל מספרים אקראיים עם "זרע" קבוע – כל הרצה נותנת אותם נתונים בדיוק
function makeRandom(seed) {
  return function () {
    seed |= 0; seed = (seed + 0x6D2B79F5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
const rand = makeRandom(2026);
const pick = (arr) => arr[Math.floor(rand() * arr.length)];
const between = (min, max) => min + Math.floor(rand() * (max - min + 1));

let nextId = 1;
const id = (prefix) => `${prefix}${nextId++}`;

const FIRST = ['שרה', 'רבקה', 'רחל', 'לאה', 'חנה', 'מרים', 'אסתר', 'חיה', 'יעל', 'דבורה',
  'אביגיל', 'נחמה', 'שירה', 'טובה', 'בתיה', 'הדסה', 'מיכל', 'נועה', 'אילה', 'צביה',
  'פנינה', 'רות', 'תמר', 'שושנה', 'גיטי', 'פייגי', 'מלכי', 'ברכה', 'חוי', 'יהודית',
  'אפרת', 'שולמית', 'זהבה', 'דינה', 'אלישבע', 'הודיה', 'נעמי', 'ציפורה', 'רינה', 'חדוה'];
const LAST = ['כהן', 'לוי', 'מזרחי', 'פרץ', 'ביטון', 'אברהם', 'פרידמן', 'שפירא', 'רוזנברג', 'גולדברג',
  'וייס', 'קליין', 'שוורץ', 'הורוביץ', 'אדלר', 'בלום', 'גרינברג', 'זילברמן', 'טייכמן', 'כץ',
  'לנדאו', 'מילר', 'נוביק', 'סגל', 'עזרא', 'פישר', 'צוקרמן', 'קפלן', 'רבינוביץ', 'שטרן',
  'אוחיון', 'דהן', 'חדד', 'יוסף', 'מלכה', 'עמר', 'אלבז', 'בן דוד', 'גבאי', 'טולדנו'];

const thisYear = Years.currentSchoolYear(); // 5787 בשנת הלימודים 2026–2027

// ----- בנות: 200 בכל שנתון, 5 כיתות של 40 -----
const girls = [];
for (let g = 0; g < 3; g++) {
  const entryYear = thisYear - g; // א׳ נכנסה השנה, ג׳ לפני שנתיים
  for (let classNum = 1; classNum <= 5; classNum++) {
    for (let i = 0; i < 40; i++) {
      girls.push({ id: id('g'), firstName: pick(FIRST), lastName: pick(LAST), entryYear, classNum });
    }
  }
}

// 10% "כוכבות" שנבחרות הרבה, 25% "שקופות" שכמעט לא נבחרות – כמו הבעיה במציאות
const popularity = new Map();
for (const girl of girls) {
  const r = rand();
  popularity.set(girl.id, r < 0.10 ? 12 : r < 0.35 ? 0.15 : 1);
}

// ----- תפקידים -----
const roles = ['בלדה', 'שירה', 'ריקוד', 'קליפ']
  .map((name) => ({ id: id('r'), name }));

// ----- תוכניות (תאריכים משוערים) -----
const PROGRAMS = [
  [thisYear - 2, 'מסיבת חנוכה', '2024-12-26'],
  [thisYear - 2, 'ט״ו בשבט', '2025-02-13'],
  [thisYear - 2, 'מסיבת פורים', '2025-03-13'],
  [thisYear - 2, 'ל״ג בעומר', '2025-05-15'],
  [thisYear - 2, 'מסיבת סוף שנה', '2025-06-25'],
  [thisYear - 1, 'פתיחת שנה', '2025-10-20'],
  [thisYear - 1, 'מסיבת חנוכה', '2025-12-17'],
  [thisYear - 1, 'ט״ו בשבט', '2026-02-02'],
  [thisYear - 1, 'מסיבת פורים', '2026-03-03'],
  [thisYear - 1, 'יום הוקרה להורים', '2026-05-05'],
  [thisYear - 1, 'מסיבת סוף שנה', '2026-06-24'],
  [thisYear, 'פתיחת שנה', '2026-10-15'],
  [thisYear, 'ראש חודש כסלו', '2026-11-11']
];
// השם נשמר בלי השנה – התוכנה מוסיפה אותה בתצוגה
const programs = PROGRAMS.map(([schoolYear, name, date]) =>
  ({ id: id('p'), name, date, schoolYear }));

// ----- בחירות -----
// "מי בחרה" לא חובה – לפעמים ריק
const CHOSEN_BY = ['בנות ג׳1', 'בנות ג׳2', 'בנות ג׳3', 'בנות ג׳4', 'בנות ג׳5', 'ועד בנות', ''];

// בחירה אקראית לפי פופולריות (מי שפופולרית יותר – סיכוי גבוה יותר)
function weightedPick(pool, taken) {
  const options = pool.filter((g) => !taken.has(g.id));
  const total = options.reduce((s, g) => s + popularity.get(g.id), 0);
  let r = rand() * total;
  for (const g of options) {
    r -= popularity.get(g.id);
    if (r <= 0) return g;
  }
  return options[options.length - 1];
}

const selections = [];
for (const program of programs) {
  // רק בנות שהיו בסמינר באותה שנה
  const pool = girls.filter((g) => {
    const grade = Years.gradeOf(g.entryYear, program.schoolYear);
    return grade >= 1 && grade <= 3;
  });
  const taken = new Set();
  const programRoles = [...roles].sort(() => rand() - 0.5).slice(0, between(3, 5));
  for (const role of programRoles) {
    const count = role.name === 'מקהלה' ? between(15, 25) : between(4, 12);
    for (let i = 0; i < count; i++) {
      const girl = weightedPick(pool, taken);
      taken.add(girl.id);
      selections.push({
        id: id('s'),
        girlId: girl.id,
        programId: program.id,
        roleId: role.id,
        chosenBy: pick(CHOSEN_BY),
        createdAt: program.date
      });
    }
  }
}

const data = { ...store.emptyData(), girls, programs, roles, selections };
store.save(data, file);

const neverChosen = girls.filter((g) => !selections.some((s) => s.girlId === g.id)).length;
console.log(`נוצר קובץ נתוני דמה:\n  ${file}`);
console.log(`  ${girls.length} בנות, ${programs.length} תוכניות, ${roles.length} תפקידים, ${selections.length} בחירות`);
console.log(`  ${neverChosen} בנות שלא נבחרו אף פעם`);
