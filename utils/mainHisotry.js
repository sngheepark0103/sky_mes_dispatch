import { TABLE } from "../constants/constants.js";
import pool from "../database/connection.js";
import { logError } from "./errorLogger.js";

export async function insertMainHistory(mainId, state) {
  try {
    const query = `INSERT INTO ${TABLE.TB_MIAN_HISTORY} (main_id, state) VALUES (?, ?)`;
    const params = [mainId, state];
    const queryText = `${query} -- params: ${JSON.stringify(params)}`;

    await pool.query(`INSERT INTO ${TABLE.TB_MIAN_HISTORY} (main_id, state) VALUES (?, ?)`, [mainId, state]);
  } catch (error) {
    await logError({
      message: "main table history 등록 오류: " + (error?.message ?? String(error)),
      url: "",
      userName: "",
      ip: "",
      queryText: queryText,
      stack: error.stack,
    });
  }
}
