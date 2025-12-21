// main.js
// ───────────────────────────────────────────────
// Express + EJS + Static 구성
// ───────────────────────────────────────────────

import dotenv from "dotenv";
import express from "express";
import bodyParser from "body-parser";
import session from "express-session";

import router from "./routes.js";
import { expressHandler } from "./utils/errorLogger.js";

dotenv.config();
const app = express();
const PORT = process.env.APP_PORT || 3200;

// 세션 설정
app.use(
  session({
    secret: process.env.APP_KEY,
    resave: false,
    saveUninitialized: false,
  })
);

// EJS에서 session 데이터 접근할 수 있게 locals에 저장
app.use((req, res, next) => {
  res.locals.title = "MES 시스템";
  res.locals.user = req.session.user || null;
  next();
});

// ── 기본 설정 ─────────────────────────────────────────
app.use(bodyParser.json());
app.use(bodyParser.urlencoded({ extended: true }));
app.use("/resources", express.static("./resources"));
app.use("/pages", express.static("./views/pages"));
app.use("/uploads", express.static("./uploads")); // 업로드 파일 정적 제공

// EJS 설정
app.set("view engine", "ejs");
app.set("views", "./views");

// ── 라우터 연결 ─────────────────────────────────────
app.use("/", router);

// 글로벌에러 로깅 미들웨어
app.use(expressHandler);

// ── 서버 시작 ─────────────────────────────────────────
app.listen(PORT, () => {
  console.log(`✅ MES server running at http://localhost:${PORT}`);
});
