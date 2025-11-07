// main.js
// ───────────────────────────────────────────────
// Express + EJS + Static 구성
// ───────────────────────────────────────────────
const express = require('express');
const path = require('path');
const app = express();
const PORT = process.env.PORT || 3200;

// ── 기본 설정 ─────────────────────────────────────────
app.use('/resources', express.static(path.join(__dirname, 'resources')));
app.use('/pages', express.static(path.join(__dirname, 'views/pages')));
app.use(express.json());
app.use(express.urlencoded({ extended: false }));

// EJS 설정
app.set('view engine', 'ejs');
app.set('views', path.join(__dirname, 'views'));

// ── 컨트롤러 연결 ─────────────────────────────────────
const router = require('./controllers/Controller.js');
app.use('/', router);

// ── 서버 시작 ─────────────────────────────────────────
app.listen(PORT, () => {
  console.log(`✅ MES server running at http://localhost:${PORT}`);
});


