const express = require("express");
const { pool, handleDbError } = require("../db");
const { requireAuth, requireStaff } = require("../auth");

const router = express.Router();

router.get("/", async (req, res) => {
  try {
    const [rows] = await pool.execute(`
      SELECT idServico, nome, descricao, preco, duracaoMin
      FROM Servico
      ORDER BY idServico ASC
    `);
    return res.json(rows);
  } catch (err) {
    return handleDbError(res, err);
  }
});

router.get("/:id", async (req, res) => {
  const idServico = Number(req.params.id);
  if (!idServico) {
    return res.status(400).json({ erro: "ID de serviço inválido." });
  }

  try {
    const [rows] = await pool.execute(
      `SELECT idServico, nome, descricao, preco, duracaoMin FROM Servico WHERE idServico = ?`,
      [idServico]
    );

    if (rows.length === 0) {
      return res.status(404).json({ erro: `Serviço com id ${idServico} não existe.` });
    }

    return res.json(rows[0]);
  } catch (err) {
    return handleDbError(res, err);
  }
});

router.post("/", requireAuth, requireStaff, async (req, res) => {
  const { nome, descricao, preco, duracaoMin } = req.body || {};

  const nomeLimpo = typeof nome === "string" ? nome.trim() : "";
  const descLimpa = typeof descricao === "string" && descricao.trim() ? descricao.trim() : null;
  const precoNum = Number(preco);
  const duracaoNum = Number(duracaoMin);

  if (!nomeLimpo || Number.isNaN(precoNum) || precoNum < 0 || !Number.isInteger(duracaoNum) || duracaoNum <= 0) {
    return res.status(400).json({
      erro: "Informe nome, preço válido (>= 0) e duração em minutos (> 0).",
    });
  }

  try {
    const [resultado] = await pool.execute(
      `INSERT INTO Servico (nome, descricao, preco, duracaoMin) VALUES (?, ?, ?, ?)`,
      [nomeLimpo, descLimpa, precoNum, duracaoNum]
    );

    return res.status(201).json({
      mensagem: "Serviço cadastrado com sucesso!",
      idServico: resultado.insertId,
    });
  } catch (err) {
    return handleDbError(res, err);
  }
});

router.put("/:id", requireAuth, requireStaff, async (req, res) => {
  const idServico = Number(req.params.id);
  const { nome, descricao, preco, duracaoMin } = req.body || {};

  if (!idServico) {
    return res.status(400).json({ erro: "ID de serviço inválido." });
  }

  const nomeLimpo = typeof nome === "string" ? nome.trim() : "";
  const descLimpa = typeof descricao === "string" && descricao.trim() ? descricao.trim() : null;
  const precoNum = Number(preco);
  const duracaoNum = Number(duracaoMin);

  if (!nomeLimpo || Number.isNaN(precoNum) || precoNum < 0 || !Number.isInteger(duracaoNum) || duracaoNum <= 0) {
    return res.status(400).json({
      erro: "Informe nome, preço válido (>= 0) e duração em minutos (> 0).",
    });
  }

  try {
    const [resultado] = await pool.execute(
      `UPDATE Servico SET nome = ?, descricao = ?, preco = ?, duracaoMin = ? WHERE idServico = ?`,
      [nomeLimpo, descLimpa, precoNum, duracaoNum, idServico]
    );

    if (resultado.affectedRows === 0) {
      return res.status(404).json({ erro: `Serviço com id ${idServico} não existe.` });
    }

    return res.json({ mensagem: `Serviço ${idServico} atualizado com sucesso!` });
  } catch (err) {
    return handleDbError(res, err);
  }
});

router.delete("/:id", requireAuth, requireStaff, async (req, res) => {
  const idServico = Number(req.params.id);
  if (!idServico) {
    return res.status(400).json({ erro: "ID de serviço inválido." });
  }

  try {
    const [resultado] = await pool.execute(`DELETE FROM Servico WHERE idServico = ?`, [idServico]);

    if (resultado.affectedRows === 0) {
      return res.status(404).json({ erro: `Serviço com id ${idServico} não existe.` });
    }

    return res.json({ mensagem: `Serviço ${idServico} excluído com sucesso!` });
  } catch (err) {
    if (err && err.code === "ER_ROW_IS_REFERENCED_2") {
      return res.status(409).json({
        erro: `Não é possível excluir o serviço ${idServico} pois ele está vinculado a agendamentos.`,
        codigo: err.code,
      });
    }
    return handleDbError(res, err);
  }
});

module.exports = router;
