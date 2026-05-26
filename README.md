# File Finder

Local offline web app สำหรับ index และค้นหาไฟล์เอกสารบนเครื่อง

> ใช้คนเดียว · ไม่ต้องการ internet · ไม่มี AI

---

## Tech Stack

- **Backend:** Node.js + Express + better-sqlite3
- **Parsers:** mammoth (docx), SheetJS (xlsx/xls/xlsm), pdf-parse (pdf)
- **Frontend:** Vanilla HTML + CSS + JS (ไม่มี build step)
- **Fonts:** IBM Plex Sans, IBM Plex Mono, Noto Sans Thai (`.ttf` local)

---

## วิธีรัน

```bash
npm install       # ครั้งแรกครั้งเดียว (ต้องมี internet)
node server.js    # รัน server
```

เปิด browser → [http://localhost:3000](http://localhost:3000)

หยุด server: **Ctrl + C**

---

## หน้าต่างๆ

| หน้า | URL | คำอธิบาย |
|---|---|---|
| Dashboard | `/` | ภาพรวม stats + chart แยกตาม drive/extension |
| Files | `/files.html` | ตารางไฟล์ทั้งหมด filter/sort/tag/note ได้ |
| Search | `/search.html` | ค้นหา keyword ใน filename, content, หรือ tag |
| Starred | `/starred.html` | ไฟล์ที่ bookmark ไว้ |
| Sync | `/sync.html` | สแกนและ index ไฟล์ (Smart Sync / Full Index) |
| Settings | `/settings.html` | ตั้งค่า extensions, tags, exclude paths |

---

## การใช้งานครั้งแรก

1. รัน `node server.js`
2. เปิด [http://localhost:3000/sync.html](http://localhost:3000/sync.html)
3. ใส่ path ที่ต้องการ index เช่น `D:\` หรือ `D:\Projects`
4. เลือก mode **Smart Sync** → กด **Start Sync**
5. รอจนเสร็จ → ไปหน้า Files หรือ Search ได้เลย

---

## File Types ที่รองรับ

| Extension | Parser | หมายเหตุ |
|---|---|---|
| `.docx` | mammoth | extract text ได้ดี |
| `.xlsx` / `.xls` / `.xlsm` | SheetJS | ทุก Excel format |
| `.pdf` | pdf-parse | เฉพาะ text layer (PDF scan → tag "อ่านไม่ได้") |
| `.txt` / `.csv` | Node fs | built-in |
| `.doc` | ❌ ข้าม | auto-tag "อ่านไม่ได้" |

---

## ล้างข้อมูลทั้งหมด

```bash
# หยุด server ก่อน แล้วรัน:
del db\index.db
node server.js   # DB ใหม่ถูกสร้างอัตโนมัติ
```

---

## ข้อจำกัด

- `.doc` อ่านไม่ได้ (ไม่มี Node library ที่ reliable)
- PDF แบบ scan/image อ่านไม่ได้ (ต้องการ OCR)
- ค้นหาด้วย SQLite `LIKE` — ไม่รองรับ fuzzy match / typo
