// controllers/Controller.js
const express = require('express');
const router = express.Router();
const path = require('path');

// ✅ 1. 루트(/) -> 로그인 페이지로 리다이렉트
router.get('/', (req, res) => {
  res.redirect('/pages/로그인/로그인');
});


router.get('/pages/:category/:page', (req, res) => {
  const { category, page } = req.params;
  const viewPath = path.join('pages', category, `${page}.ejs`);
  res.render(viewPath, { title: `${category} - ${page}` });
});

module.exports = router;
