// קריאה ושמירה של קובץ הנתונים (JSON אחד).
// המקום ברירת המחדל: מסמכים\במה לכולן\data.json
// אפשר לשנות עם משתנה הסביבה BAMA_DATA (שימושי לבדיקות).
const fs = require('fs');
const os = require('os');
const path = require('path');

// גרסה 2: בלי "הערה" ובלי "מצב", ושם התוכנית נשמר בלי השנה
const SCHEMA_VERSION = 2;

function dataFilePath() {
  return process.env.BAMA_DATA ||
    path.join(os.homedir(), 'Documents', 'במה לכולן', 'data.json');
}

function emptyData() {
  return {
    version: SCHEMA_VERSION,
    girls: [],      // { id, firstName, lastName, entryYear, classNum }
    programs: [],   // { id, name, date: 'YYYY-MM-DD', schoolYear }   name בלי שנה: "מחנה"
    roles: [],      // { id, name }
    selections: []  // { id, girlId, programId, roleId, chosenBy, createdAt }   chosenBy לא חובה ('')
  };
}

// עדכון קובץ מגרסה ישנה לגרסה הנוכחית
function migrate(data) {
  if (data.version === 1) {
    data.selections = data.selections
      .filter((s) => s.status !== 'cancelled') // בחירה שבוטלה = הבת לא בתפקיד → נמחקת
      .map(({ id, girlId, programId, roleId, chosenBy, createdAt }) =>
        ({ id, girlId, programId, roleId, chosenBy: chosenBy || '', createdAt }));
    // "מסיבת חנוכה תשפ״ו" → "מסיבת חנוכה" (השנה כבר שמורה ב-schoolYear)
    for (const p of data.programs) p.name = p.name.replace(/\s+[א-ת]{1,3}[״"][א-ת]$/, '');
    data.version = 2;
  }
  return data;
}

// מחזיר את הנתונים, או null אם עוד אין קובץ
function load(file = dataFilePath()) {
  if (!fs.existsSync(file)) return null;
  let data = JSON.parse(fs.readFileSync(file, 'utf8'));
  if (data.version < SCHEMA_VERSION) {
    // לפני עדכון – שומרים עותק של הקובץ הישן, ליתר ביטחון
    fs.copyFileSync(file, file.replace(/\.json$/, `.v${data.version}-backup.json`));
    data = migrate(data);
    save(data, file);
  }
  if (data.version !== SCHEMA_VERSION) {
    throw new Error(`גרסת קובץ לא מוכרת: ${data.version}`);
  }
  return data;
}

// שמירה בטוחה: כותבים לקובץ זמני ורק אז מחליפים,
// כך שאם המחשב נכבה באמצע, הקובץ הישן נשאר שלם.
function save(data, file = dataFilePath()) {
  const valid = data && data.version === SCHEMA_VERSION &&
    ['girls', 'programs', 'roles', 'selections'].every((k) => Array.isArray(data[k]));
  if (!valid) throw new Error('הנתונים לא תקינים, לא נשמרו');
  fs.mkdirSync(path.dirname(file), { recursive: true });
  const tmp = file + '.tmp';
  fs.writeFileSync(tmp, JSON.stringify(data, null, 2), 'utf8');
  fs.renameSync(tmp, file);
}

module.exports = { dataFilePath, emptyData, load, save, SCHEMA_VERSION };
