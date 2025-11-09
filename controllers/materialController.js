import pool from "../database/connection.js";

const defaultRes = { title: "기준정보 - 자재정보@@" };

// 전체 조회 (리스트 페이지)
export const getAllMaterials = async (req, res) => {
  try {
    const [rows] = await pool.query(
      "SELECT * FROM material_info ORDER BY no DESC"
    );
    res.render("pages/기준정보/자재정보", {
      ...defaultRes,
      materials: rows,
      material_type: "전체",
    });
  } catch (err) {
    console.error(err);
    res.send("DB 조회 실패");
  }
};

export const batchUpdateMaterials = async (req, res) => {
  const action = req.body.action;

  try {
    if (action === "update") {
      // 기존 자료 수정
      const updatePromises = Object.keys(req.body)
        .filter((key) => key.startsWith("material_code_"))
        .map((key) => {
          const no = key.split("_")[2];
          return pool.query(
            `UPDATE material_info SET 
                  material_code=?, material_name=?, material_type=?, unit=?, spec=?, unit_price=? 
                 WHERE no=?`,
            [
              req.body[`material_code_${no}`],
              req.body[`material_name_${no}`],
              req.body[`material_type_${no}`],
              req.body[`unit_${no}`],
              req.body[`spec_${no}`],
              req.body[`unit_price_${no}`] || 0,
              no,
            ]
          );
        });
      await Promise.all(updatePromises);
    } else if (action === "delete") {
      const ids = req.body.delete_ids || [];
      if (ids.length > 0) {
        await pool.query("DELETE FROM material_info WHERE no IN (?)", [ids]);
      }
    } else if (action === "create") {
      const {
        new_material_code,
        new_material_name,
        new_material_type,
        new_unit,
        new_spec,
        new_unit_price,
      } = req.body;
      if (new_material_code && new_material_name) {
        await pool.query(
          `INSERT INTO material_info 
                (material_code, material_name, material_type, unit, spec, unit_price)
               VALUES (?, ?, ?, ?, ?, ?)`,
          [
            new_material_code,
            new_material_name,
            new_material_type,
            new_unit,
            new_spec,
            new_unit_price || 0,
          ]
        );
      }
    }

    // res.redirect("/materials");
    res.send(`
      <script>
        alert('${action} 완료');
        window.location.href='/materials';
      </script>
    `);
  } catch (err) {
    console.error(err);
    res.send("처리 중 오류 발생");
  }
};
