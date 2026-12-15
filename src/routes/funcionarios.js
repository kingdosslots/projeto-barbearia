const express = require("express");
const { pool, handleDbError } = require("../db");
const { extractBearerToken, getSession, requireAuth, requireAdmin } = require("../auth");

const router = express.Router();

router.get("/", async (req, res) => {
  const session = getSession(extractBearerToken(req));
  try {
    if (session) {
      const [rows] = await pool.execute(`
        SELECT
          f.idFuncionario,
          f.idUsuario,
          f.nome,
          f.telefone,
          f.cargo,
          f.especialidade,
          f.dataContratacao,
          u.email,
          u.tipo
        FROM Funcionario f
        INNER JOIN Usuario u ON u.idUsuario = f.idUsuario
        ORDER BY f.idFuncionario ASC
      `);
      return res.json(rows);
    }

    const [rows] = await pool.execute(`
      SELECT
        idFuncionario,
        nome,
        cargo,
        especialidade,
        dataContratacao
      FROM Funcionario
      ORDER BY idFuncionario ASC
    `);
    return res.json(rows);
  } catch (err) {
    return handleDbError(res, err);
  }
});

router.post("/", requireAuth, requireAdmin, async (req, res) => {
  const { nome, email, senha, telefone, cargo, especialidade, dataContratacao } = req.body || {};

  const nomeLimpo = typeof nome === "string" ? nome.trim() : "";
  const emailLimpo = typeof email === "string" ? email.trim() : "";
  const senhaLimpa = typeof senha === "string" && senha.trim() ? senha.trim() : "123456";
  const telefoneLimpo = typeof telefone === "string" && telefone.trim() ? telefone.trim() : null;
  const cargoLimpo = typeof cargo === "string" ? cargo.trim() : "";
  const espLimpa = typeof especialidade === "string" && especialidade.trim() ? especialidade.trim() : null;
  const dataContr = typeof dataContratacao === "string" && dataContratacao.trim() ? dataContratacao.trim() : null;

  if (!nomeLimpo || !emailLimpo || !cargoLimpo) {
    return res.status(400).json({
      erro: "Informe nome, e-mail e cargo para cadastrar o funcionário.",
    });
  }

  let conn;
  try {
    conn = await pool.getConnection();
    await conn.beginTransaction();

    const [resUser] = await conn.execute(
      `
      INSERT INTO Usuario (nome, email, senha, telefone, tipo, dataCadastro)
      VALUES (?, ?, ?, ?, 'funcionario', CURDATE())
      `,
      [nomeLimpo, emailLimpo, senhaLimpa, telefoneLimpo]
    );

    const [resFunc] = await conn.execute(
      `
      INSERT INTO Funcionario (idUsuario, nome, telefone, cargo, especialidade, dataContratacao)
      VALUES (?, ?, ?, ?, ?, COALESCE(?, CURDATE()))
      `,
      [resUser.insertId, nomeLimpo, telefoneLimpo, cargoLimpo, espLimpa, dataContr]
    );

    await conn.commit();

    return res.status(201).json({
      mensagem: "Funcionário cadastrado com sucesso!",
      idFuncionario: resFunc.insertId,
      idUsuario: resUser.insertId,
    });
  } catch (err) {
    if (conn) {
      try {
        await conn.rollback();
      } catch (_) {}
    }
    return handleDbError(res, err);
  } finally {
    if (conn) conn.release();
  }
});

router.put("/:id", requireAuth, requireAdmin, async (req, res) => {
  const idFuncionario = Number(req.params.id);
  const { nome, telefone, cargo, especialidade, dataContratacao } = req.body || {};

  if (!idFuncionario) {
    return res.status(400).json({ erro: "ID de funcionário inválido." });
  }

  const nomeLimpo = typeof nome === "string" ? nome.trim() : "";
  const telefoneLimpo = typeof telefone === "string" && telefone.trim() ? telefone.trim() : null;
  const cargoLimpo = typeof cargo === "string" ? cargo.trim() : "";
  const espLimpa = typeof especialidade === "string" && especialidade.trim() ? especialidade.trim() : null;
  const dataContr = typeof dataContratacao === "string" && dataContratacao.trim() ? dataContratacao.trim() : null;

  if (!nomeLimpo || !cargoLimpo || !dataContr) {
    return res.status(400).json({
      erro: "Informe nome, cargo e data de contratação.",
    });
  }

  let conn;
  try {
    conn = await pool.getConnection();
    await conn.beginTransaction();

    const [rows] = await conn.execute(
      `SELECT idUsuario FROM Funcionario WHERE idFuncionario = ? LIMIT 1`,
      [idFuncionario]
    );

    if (rows.length === 0) {
      await conn.rollback();
      return res.status(404).json({ erro: `Funcionário com id ${idFuncionario} não existe.` });
    }

    const idUsuario = rows[0].idUsuario;

    await conn.execute(
      `
      UPDATE Funcionario
      SET nome = ?, telefone = ?, cargo = ?, especialidade = ?, dataContratacao = ?
      WHERE idFuncionario = ?
      `,
      [nomeLimpo, telefoneLimpo, cargoLimpo, espLimpa, dataContr, idFuncionario]
    );

    await conn.execute(
      `UPDATE Usuario SET nome = ?, telefone = ? WHERE idUsuario = ?`,
      [nomeLimpo, telefoneLimpo, idUsuario]
    );

    await conn.commit();

    return res.json({ mensagem: `Funcionário ${idFuncionario} atualizado com sucesso!` });
  } catch (err) {
    if (conn) {
      try {
        await conn.rollback();
      } catch (_) {}
    }
    return handleDbError(res, err);
  } finally {
    if (conn) conn.release();
  }
});

router.delete("/:id", requireAuth, requireAdmin, async (req, res) => {
  const idFuncionario = Number(req.params.id);
  if (!idFuncionario) {
    return res.status(400).json({ erro: "ID de funcionário inválido." });
  }

  let conn;
  try {
    conn = await pool.getConnection();
    await conn.beginTransaction();

    const [rows] = await conn.execute(
      `SELECT idUsuario FROM Funcionario WHERE idFuncionario = ? LIMIT 1`,
      [idFuncionario]
    );

    if (rows.length === 0) {
      await conn.rollback();
      return res.status(404).json({ erro: `Funcionário com id ${idFuncionario} não existe.` });
    }

    const idUsuario = rows[0].idUsuario;

    const [resFunc] = await conn.execute(
      `DELETE FROM Funcionario WHERE idFuncionario = ?`,
      [idFuncionario]
    );

    if (resFunc.affectedRows === 0) {
      await conn.rollback();
      return res.status(404).json({ erro: `Funcionário com id ${idFuncionario} não existe.` });
    }

    await conn.execute(`DELETE FROM Usuario WHERE idUsuario = ?`, [idUsuario]);

    await conn.commit();

    return res.json({ mensagem: `Funcionário ${idFuncionario} excluído com sucesso!` });
  } catch (err) {
    if (conn) {
      try {
        await conn.rollback();
      } catch (_) {}
    }
    if (err && err.code === "ER_ROW_IS_REFERENCED_2") {
      return res.status(409).json({
        erro: `Não é possível excluir o funcionário ${idFuncionario} pois ele possui agendamentos vinculados.`,
        codigo: err.code,
      });
    }
    return handleDbError(res, err);
  } finally {
    if (conn) conn.release();
  }
});

module.exports = router;
