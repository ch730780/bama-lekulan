// קריאת קובץ רשימת בנות (אקסל או CSV) לטבלה פשוטה: מערך של שורות, כל שורה מערך של טקסטים.
// ההבנה של העמודות (מה שם פרטי, מה שנתון...) נעשית במסך, לא כאן.
const fs = require('fs');
const path = require('path');
const ExcelJS = require('exceljs');

async function readTable(file) {
  const ext = path.extname(file).toLowerCase();
  if (ext === '.xlsx') return readXlsx(file);
  if (ext === '.csv') return readCsv(file);
  if (ext === '.xls') throw new Error('קובץ xls ישן לא נתמך. פתחי אותו באקסל ושמרי בשם כ-"חוברת עבודה של Excel (‎.xlsx)"');
  throw new Error('אפשר לייבא רק קבצי xlsx או csv');
}

async function readXlsx(file) {
  const wb = new ExcelJS.Workbook();
  await wb.xlsx.readFile(file);
  const sheet = wb.worksheets.find((s) => s.actualRowCount > 0) || wb.worksheets[0];
  if (!sheet) return [];
  const rows = [];
  const width = sheet.columnCount;
  sheet.eachRow({ includeEmpty: false }, (row) => {
    const cells = [];
    for (let c = 1; c <= width; c++) cells.push(String(row.getCell(c).text ?? '').trim());
    rows.push(cells);
  });
  return dropEmpty(rows);
}

// CSV שנשמר מאקסל בעברית יכול להיות UTF-8 או windows-1255 – בודקים מה עובד
function readCsv(file) {
  const buf = fs.readFileSync(file);
  let text = new TextDecoder('utf-8').decode(buf);
  if (text.includes('�')) text = new TextDecoder('windows-1255').decode(buf);
  text = text.replace(/^﻿/, '');
  const sep = (text.split('\n')[0].match(/;/g) || []).length > (text.split('\n')[0].match(/,/g) || []).length ? ';' : ',';
  return dropEmpty(parseCsv(text, sep));
}

// מפרק CSV כולל שדות במרכאות ("כהן, רחל")
function parseCsv(text, sep) {
  const rows = [];
  let row = [], field = '', quoted = false;
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (quoted) {
      if (ch === '"' && text[i + 1] === '"') { field += '"'; i++; }
      else if (ch === '"') quoted = false;
      else field += ch;
    } else if (ch === '"' && field === '') quoted = true;
    else if (ch === sep) { row.push(field.trim()); field = ''; }
    else if (ch === '\n' || ch === '\r') {
      if (ch === '\r' && text[i + 1] === '\n') i++;
      row.push(field.trim()); rows.push(row); row = []; field = '';
    } else field += ch;
  }
  if (field || row.length) { row.push(field.trim()); rows.push(row); }
  return rows;
}

function dropEmpty(rows) {
  return rows.filter((r) => r.some((c) => c !== ''));
}

module.exports = { readTable };
