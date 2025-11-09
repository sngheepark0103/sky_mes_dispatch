import express from "express";
import {
  getAllMaterials,
  batchUpdateMaterials,
} from "./controllers/materialController.js";
import path from "path";

const router = express.Router();

router.get("/", (req, res) => {
  res.redirect("/pages/로그인/로그인");
});

/**
 * 기준정보 - 자재정보
 */
router.get("/materials", getAllMaterials);
router.post("/materials/batch", batchUpdateMaterials);

router.get("/pages/:category/:page", (req, res) => {
  const { category, page } = req.params;
  const viewPath = path.join("pages", category, `${page}.ejs`);
  res.render(viewPath, { title: `${category} - ${page}` });
});

export default router;
