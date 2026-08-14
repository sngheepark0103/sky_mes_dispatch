// main.js
// ───────────────────────────────────────────────
// Express + EJS + Static 구성
// ───────────────────────────────────────────────

import dotenv from "dotenv";
import express from "express";
import bodyParser from "body-parser";
import session from "express-session";

// AG그리드추가
import path from "path";
import { fileURLToPath } from "url";
const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

import router from "./routes.js";
import { expressHandler } from "./utils/errorLogger.js";
import { MENU_GROUPS } from "./constants/menuGroups.js";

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
  res.locals.title = "아인스스카이 배차관리메뉴";

  // ✅ 로그인 사용자 (권한 / 사이드바 / 상단바 기준)
  res.locals.loginUser = { name: "관리자", menu_permissions: "배차정보/배차등록/배차이력관리" };

  // (선택) 기존 user 변수 쓰는 페이지가 있다면 유지 가능
  res.locals.user = res.locals.loginUser;

  res.locals.MENU_GROUPS = MENU_GROUPS;
  next();
});


// ── 기본 설정 ─────────────────────────────────────────
app.use(bodyParser.json());
app.use(bodyParser.urlencoded({ extended: true }));

// AG그리드추가
app.use("/resources", express.static(path.join(__dirname, "resources")));
app.use("/pages", express.static(path.join(__dirname, "views/pages")));
app.use("/uploads", express.static(path.join(__dirname, "uploads")));
app.use("/manuals", express.static(path.join(__dirname, "manuals")));

// EJS 설정
app.set("view engine", "ejs");
app.set("views", "./views");

// ── 라우터 연결 ─────────────────────────────────────
app.use("/", router);

// 글로벌에러 로깅 미들웨어
app.use(expressHandler);

// 정적파일
app.use(express.static("public"));

// ── 서버 시작 ─────────────────────────────────────────
app.listen(PORT, () => {
  console.log(`✅ MES server running at http://localhost:${PORT}`);
});
