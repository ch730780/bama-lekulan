// גיבויים: עותקים של קובץ הנתונים בתיקייה "גיבויים" ליד הקובץ.
// נוצר גיבוי אוטומטי בכל פתיחה של התוכנה, ולפני כל פעולה גדולה (ייבוא, שחזור).
const fs = require('fs');
const path = require('path');
const store = require('./store');

const KEEP = 30; // כמה גיבויים לשמור

function backupDir() {
  return path.join(path.dirname(store.dataFilePath()), 'גיבויים');
}

// 2026-12-03_14-05-09
function stamp(d = new Date()) {
  const p = (n) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}_${p(d.getHours())}-${p(d.getMinutes())}-${p(d.getSeconds())}`;
}

// reason: מילה קצרה שנכנסת לשם הקובץ (פתיחה / ידני / לפני-ייבוא...)
function create(reason = 'ידני') {
  const file = store.dataFilePath();
  if (!fs.existsSync(file)) return null;
  fs.mkdirSync(backupDir(), { recursive: true });
  const name = `${stamp()}_${reason}.json`;
  fs.copyFileSync(file, path.join(backupDir(), name));
  prune();
  return name;
}

// מוחק גיבויים ישנים, משאיר את ה-KEEP האחרונים
function prune() {
  const files = list();
  for (const f of files.slice(KEEP)) fs.unlinkSync(path.join(backupDir(), f.name));
}

// רשימת הגיבויים מהחדש לישן
function list() {
  if (!fs.existsSync(backupDir())) return [];
  return fs.readdirSync(backupDir())
    .filter((n) => n.endsWith('.json'))
    .map((name) => {
      const stat = fs.statSync(path.join(backupDir(), name));
      return { name, size: stat.size, time: stat.mtimeMs };
    })
    .sort((a, b) => b.time - a.time);
}

// שחזור: קודם מגבים את המצב הנוכחי, ואז מעתיקים את הגיבוי במקום הקובץ
function restore(name) {
  if (path.basename(name) !== name) throw new Error('שם גיבוי לא תקין');
  const src = path.join(backupDir(), name);
  if (!fs.existsSync(src)) throw new Error('הגיבוי לא נמצא');
  // בדיקה שהגיבוי תקין לפני שמחליפים
  const d = JSON.parse(fs.readFileSync(src, 'utf8'));
  if (!Array.isArray(d.girls) || !Array.isArray(d.selections)) throw new Error('קובץ הגיבוי פגום');
  create('לפני-שחזור');
  fs.copyFileSync(src, store.dataFilePath());
}

module.exports = { backupDir, create, list, restore };
