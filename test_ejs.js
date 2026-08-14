import express from "express";
import path from "path";
import { fileURLToPath } from "url";
import { expressHandler } from "./utils/errorLogger.js";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const app = express();
app.set("view engine", "ejs");
app.set("views", "./views");

app.use((req, res, next) => {
  res.locals.title = "Test";
  res.locals.loginUser = { name: "Test", menu_permissions: "배차정보" };
  res.locals.MENU_GROUPS = [];
  next();
});

app.get("/test", (req, res) => {
  res.render("pages/배차관리/배차정보", (err, html) => {
      if (err) {
          console.error("RENDER ERROR:", err);
          res.send("ERROR");
      } else {
          console.log("RENDER SUCCESS");
          res.send("SUCCESS");
      }
  });
});

app.listen(3201, () => {
    console.log("Test server running on 3201");
});
