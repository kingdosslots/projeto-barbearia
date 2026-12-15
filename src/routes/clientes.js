const express = require("express");
const { pool, handleDbError } = require("../db");
const { requireAuth, requireStaff } = require("../auth");

const router = express.Router();

router.use(requireAuth, requireStaff);

router.get("/", async (req, res) => {
  const { busca } = req.query;
  try {
    if (busca && String(busca).trim()) {
      const term = `%${String(busca).trim()}%`;
      const [rows] = await pool.execute(
        `
        SELECT idCliente, nome, telefone, email, dataNascimento, observacoes
        FROM Cliente
        WHERE nome LIKE ? OR telefone LIKE ? OR email LIKE ?
        ORDER BY idCliente DESC
        `,
        [term, term, term]
      );
      return res.json(rows);
    }

    const [rows] = await pool.execute(`
      SELECT idCliente, nome, telefone, email, dataNascimento, observacoes
      FROM Cliente
      ORDER BY idCliente DESC
    `);
    return res.json(rows);
  } catch (err) {
    return handleDbError(res, err);
  }
});

router.get("/:id", async (req, res) => {
  const idCliente = Number(req.params.id);
  if (!idCliente) {
    return res.status(400).json({ erro: "ID de cliente inválido." });
  }

  try {
    const [rows] = await pool.execute(
      `
      SELECT idCliente, nome, telefone, email, dataNascimento, observacoes
      FROM Cliente
      WHERE idCliente = ?
      `,
      [idCliente]
    );

    if (rows.length === 0) {
      return res.status(404).json({ erro: `Cliente com id ${idCliente} não existe.` });
    }

    return res.json(rows[0]);
  } catch (err) {
    return handleDbError(res, err);
  }
});

router.post("/", async (req, res) => {
  const { nome, telefone, email, dataNascimento, observacoes } = req.body || {};

  const nomeLimpo = typeof nome === "string" ? nome.trim() : "";
  const telefoneLimpo = typeof telefone === "string" ? telefone.trim() : "";
  const emailLimpo = typeof email === "string" && email.trim() ? email.trim() : null;
  const nascLimpo = typeof dataNascimento === "string" && dataNascimento.trim() ? dataNascimento.trim() : null;
  const obsLimpa = typeof observacoes === "string" && observacoes.trim() ? observacoes.trim() : null;

  if (!nomeLimpo || !telefoneLimpo) {
    return res.status(400).json({ erro: "Nome e telefone são obrigatórios." });
  }

  try {
    const [resultado] = await pool.execute(
      `
      INSERT INTO Cliente (nome, telefone, email, dataNascimento, observacoes)
      VALUES (?, ?, ?, ?, ?)
      `,
      [nomeLimpo, telefoneLimpo, emailLimpo, nascLimpo, obsLimpa]
    );

    return res.status(201).json({
      mensagem: "Cliente cadastrado com sucesso!",
      idCliente: resultado.insertId,
    });
  } catch (err) {
    return handleDbError(res, err);
  }
});

router.put("/:id", async (req, res) => {
  const idCliente = Number(req.params.id);
  const { nome, telefone, email, dataNascimento, observacoes } = req.body || {};

  if (!idCliente) {
    return res.status(400).json({ erro: "ID de cliente inválido." });
  }

  const nomeLimpo = typeof nome === "string" ? nome.trim() : "";
  const telefoneLimpo = typeof telefone === "string" ? telefone.trim() : "";
  const emailLimpo = typeof email === "string" && email.trim() ? email.trim() : null;
  const nascLimpo = typeof dataNascimento === "string" && dataNascimento.trim() ? dataNascimento.trim() : null;
  const obsLimpa = typeof observacoes === "string" && observacoes.trim() ? observacoes.trim() : null;

  if (!nomeLimpo || !telefoneLimpo) {
    return res.status(400).json({ erro: "Nome e telefone são obrigatórios." });
  }

  try {
    const [resultado] = await pool.execute(
      `
      UPDATE Cliente
      SET nome = ?, telefone = ?, email = ?, dataNascimento = ?, observacoes = ?
      WHERE idCliente = ?
      `,
      [nomeLimpo, telefoneLimpo, emailLimpo, nascLimpo, obsLimpa, idCliente]
    );

    if (resultado.affectedRows === 0) {
      return res.status(404).json({ erro: `Cliente com id ${idCliente} não existe.` });
    }

    return res.json({ mensagem: `Cliente ${idCliente} atualizado com sucesso!` });
  } catch (err) {
    return handleDbError(res, err);
  }
});

router.delete("/:id", async (req, res) => {
  const idCliente = Number(req.params.id);
  if (!idCliente) {
    return res.status(400).json({ erro: "ID de cliente inválido." });
  }

  try {
    const [resultado] = await pool.execute(`DELETE FROM Cliente WHERE idCliente = ?`, [idCliente]);

    if (resultado.affectedRows === 0) {
      return res.status(404).json({ erro: `Cliente com id ${idCliente} não existe.` });
    }

    return res.json({ mensagem: `Cliente ${idCliente} excluído com sucesso!` });
  } catch (err) {
    if (err && err.code === "ER_ROW_IS_REFERENCED_2") {
      return res.status(409).json({
        erro: `Não é possível excluir o cliente ${idCliente} pois ele possui agendamentos vinculados.`,
        codigo: err.code,
      });
    }
    return handleDbError(res, err);
  }
});

module.exports = router;
