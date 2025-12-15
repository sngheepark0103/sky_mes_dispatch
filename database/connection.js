// src/db/connection.js
import mysql from "mysql2/promise";
import dotenv from "dotenv";
dotenv.config();

const pool = mysql.createPool({
  host: process.env.DB_HOST,
  port: process.env.DB_PORT,
  user: process.env.DB_USER,
  password: process.env.DB_PASS,
  database: process.env.DB_NAME,
  waitForConnections: true,
  connectionLimit: 10,
  queueLimit: 0,
  dateStrings: true,
});

export async function db_query(sql, params = []) {
  try {
    const result = await pool.query(sql, params);

    return result; // [rows, fields]
  } catch (err) {
    err.queryText = `SQL: ${sql}  \n\n||  params: ${JSON.stringify(params)}`;
    throw err;
  }
}

export default pool;
