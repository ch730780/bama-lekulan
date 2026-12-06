// חישובי שנים: שנת לימודים עברית, כתיבה באותיות (תשפ"ז), ושנתון של בת.
// הקובץ עובד גם ב-Node (main, seed) וגם בחלון (נטען כ-<script>).
(function (root) {
  const ONES = ['', 'א', 'ב', 'ג', 'ד', 'ה', 'ו', 'ז', 'ח', 'ט'];
  const TENS = ['', 'י', 'כ', 'ל', 'מ', 'נ', 'ס', 'ע', 'פ', 'צ'];
  const HUNDREDS = ['', 'ק', 'ר', 'ש', 'ת'];

  // שנת הלימודים מתחילה בספטמבר: דצמבר 2026 → 5787 (תשפ"ז)
  function currentSchoolYear(date = new Date()) {
    const y = date.getFullYear();
    return date.getMonth() >= 8 ? y + 3761 : y + 3760;
  }

  // 5787 → תשפ״ז (בלי האלפים, כמו שכותבים בדרך כלל)
  function formatYear(year) {
    let n = year % 1000;
    let letters = '';
    while (n >= 400) { letters += 'ת'; n -= 400; }
    letters += HUNDREDS[Math.floor(n / 100)];
    n %= 100;
    if (n === 15) letters += 'טו';
    else if (n === 16) letters += 'טז';
    else letters += TENS[Math.floor(n / 10)] + ONES[n % 10];
    if (letters.length === 1) return letters + '׳';
    return letters.slice(0, -1) + '״' + letters.slice(-1);
  }

  // שנה בסמינר: 1, 2 או 3. מעל 3 = סיימה.
  function gradeOf(entryYear, schoolYear) {
    return schoolYear - entryYear + 1;
  }

  const GRADE_LETTERS = ['', 'א׳', 'ב׳', 'ג׳'];
  function gradeLabel(grade) {
    return GRADE_LETTERS[grade] || 'בוגרת';
  }

  // "ב׳3" – שנה בסמינר + מספר כיתה. כיתה עם שם (לא מספר): "ב׳ חן"
  function classLabel(girl, schoolYear) {
    const grade = gradeOf(girl.entryYear, schoolYear);
    if (grade > 3) return 'בוגרת';
    const cls = String(girl.classNum ?? '').trim();
    if (!cls) return GRADE_LETTERS[grade];
    return /^\d+$/.test(cls) ? GRADE_LETTERS[grade] + cls : `${GRADE_LETTERS[grade]} ${cls}`;
  }

  // '2026-11-11' → שנת הלימודים של התאריך (5787)
  function schoolYearOfDate(iso) {
    const [y, m, d] = iso.split('-').map(Number);
    return currentSchoolYear(new Date(y, m - 1, d));
  }

  const api = { currentSchoolYear, schoolYearOfDate, formatYear, gradeOf, gradeLabel, classLabel };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.Years = api;
})(this);
