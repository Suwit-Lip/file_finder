const fs = require('fs');

async function parseFile(filePath, ext, textLimitKb) {
  const limitBytes = (textLimitKb || 500) * 1024;
  try {
    switch (ext) {
      case 'txt':
      case 'csv': {
        const buf = fs.readFileSync(filePath);
        const text = buf.slice(0, limitBytes).toString('utf8');
        return { text, readable: true };
      }
      case 'docx': {
        const mammoth = require('mammoth');
        const result = await mammoth.extractRawText({ path: filePath });
        return { text: result.value.slice(0, limitBytes), readable: true };
      }
      case 'xlsx':
      case 'xls':
      case 'xlsm': {
        const XLSX = require('xlsx');
        const wb = XLSX.readFile(filePath, { sheetRows: 5000 });
        const texts = [];
        for (const sheetName of wb.SheetNames) {
          const ws = wb.Sheets[sheetName];
          const csv = XLSX.utils.sheet_to_csv(ws);
          texts.push(csv);
        }
        const combined = texts.join('\n').slice(0, limitBytes);
        return { text: combined, readable: true };
      }
      case 'pdf': {
        const pdfParse = require('pdf-parse');
        const buf = fs.readFileSync(filePath);
        const data = await pdfParse(buf);
        const text = (data.text || '').slice(0, limitBytes);
        if (isPdfScan(text)) {
          return { text: null, readable: false, reason: 'pdf_scan' };
        }
        return { text, readable: true };
      }
      case 'doc':
        return { text: null, readable: false, reason: 'doc_unsupported' };
      default:
        return { text: null, readable: false, reason: 'unsupported_ext' };
    }
  } catch (err) {
    return { text: null, readable: false, reason: err.message.slice(0, 200) };
  }
}

function isPdfScan(text) {
  return !text || text.trim().length < 50;
}

module.exports = { parseFile };
