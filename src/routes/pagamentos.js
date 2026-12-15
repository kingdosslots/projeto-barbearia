const express = require("express");
const { pool, AGENDAMENTO_SERVICOS_JOIN, normalizeDateTime, handleDbError } = require("../db");
const { requireAuth, requireStaff } = require("../auth");

const router = express.Router();

const VALID_METHODS = new Set(["pix", "cartao", "dinheiro"]);
const VALID_STATUS = new Set(["pago", "pendente"]);

router.use(requireAuth, requireStaff);

router.get("/", async (req, res) => {
  try {
    const [rows] = await pool.execute(`
      SELECT
        p.idPagamento,
        p.idAgendamento,
        p.metodo,
        p.valor,
        DATE_FORMAT(p.dataPagamento, '%Y-%m-%d %H:%i:%s') AS dataPagamento,
        DATE_FORMAT(p.dataPagamento, '%Y-%m-%d %H:%i') AS data_pagamento,
        p.status,
        c.nome AS cliente,
        f.nome AS funcionario,
        COALESCE(ms.servicosNomes, s.nome) AS servico,
        DATE_FORMAT(a.dataHora, '%Y-%m-%d %H:%i') AS data_agendamento
      FROM Pagamento p
      INNER JOIN Agendamento a ON a.idAgendamento = p.idAgendamento
      INNER JOIN Cliente c ON c.idCliente = a.idCliente
      INNER JOIN Funcionario f ON f.idFuncionario = a.idFuncionario
      INNER JOIN Servico s ON s.idServico = a.idServico
      ${AGENDAMENTO_SERVICOS_JOIN}
      ORDER BY p.idPagamento DESC
    `);
    return res.json(rows);
  } catch (err) {
    return handleDbError(res, err);
  }
});

router.post("/", async (req, res) => {
  const { idAgendamento, metodo, valor, dataPagamento, status } = req.body || {};

  const agId = Number(idAgendamento);
  const metodoFinal = metodo ? String(metodo) : "";
  const valorNum = Number(valor);
  const dataNormalizada = normalizeDateTime(dataPagamento);
  const statusFinal = status && VALID_STATUS.has(String(status)) ? String(status) : "pago";

  if (
    !agId ||
    !VALID_METHODS.has(metodoFinal) ||
    Number.isNaN(valorNum) ||
    valorNum <= 0 ||
    !dataNormalizada
  ) {
    return res.status(400).json({
      erro: "Informe agendamento, método (pix, cartao, dinheiro), valor (> 0) e data/hora válida.",
    });
  }

  try {
    const [resultado] = await pool.execute(
      `
      INSERT INTO Pagamento (idAgendamento, metodo, valor, dataPagamento, status)
      VALUES (?, ?, ?, ?, ?)
      `,
      [agId, metodoFinal, valorNum, dataNormalizada, statusFinal]
    );

    return res.status(201).json({
      mensagem: "Pagamento registrado com sucesso!",
      idPagamento: resultado.insertId,
    });
  } catch (err) {
    if (err && err.code === "ER_NO_REFERENCED_ROW_2") {
      return res.status(400).json({
        erro: "Erro de chave estrangeira: O Agendamento informado não existe no banco de dados.",
        codigo: err.code,
      });
    }
    return handleDbError(res, err);
  }
});

router.put("/:id", async (req, res) => {
  const idPagamento = Number(req.params.id);
  const { idAgendamento, metodo, valor, dataPagamento, status } = req.body || {};

  if (!idPagamento) {
    return res.status(400).json({ erro: "ID de pagamento inválido." });
  }

  const agId = Number(idAgendamento);
  const metodoFinal = metodo ? String(metodo) : "";
  const valorNum = Number(valor);
  const dataNormalizada = normalizeDateTime(dataPagamento);
  const statusFinal = status ? String(status) : "";

  if (
    !agId ||
    !VALID_METHODS.has(metodoFinal) ||
    Number.isNaN(valorNum) ||
    valorNum <= 0 ||
    !dataNormalizada ||
    !VALID_STATUS.has(statusFinal)
  ) {
    return res.status(400).json({
      erro: "Dados inválidos. Verifique agendamento, método, valor, data e status (pago ou pendente).",
    });
  }

  try {
    const [resultado] = await pool.execute(
      `
      UPDATE Pagamento
      SET idAgendamento = ?, metodo = ?, valor = ?, dataPagamento = ?, status = ?
      WHERE idPagamento = ?
      `,
      [agId, metodoFinal, valorNum, dataNormalizada, statusFinal, idPagamento]
    );

    if (resultado.affectedRows === 0) {
      return res.status(404).json({ erro: `Pagamento com id ${idPagamento} não existe.` });
    }

    return res.json({ mensagem: `Pagamento ${idPagamento} atualizado com sucesso!` });
  } catch (err) {
    if (err && err.code === "ER_NO_REFERENCED_ROW_2") {
      return res.status(400).json({
        erro: "Erro de chave estrangeira: O Agendamento informado não existe no banco de dados.",
        codigo: err.code,
      });
    }
    return handleDbError(res, err);
  }
});

router.delete("/:id", async (req, res) => {
  const idPagamento = Number(req.params.id);
  if (!idPagamento) {
    return res.status(400).json({ erro: "ID de pagamento inválido." });
  }

  try {
    const [resultado] = await pool.execute(`DELETE FROM Pagamento WHERE idPagamento = ?`, [idPagamento]);

    if (resultado.affectedRows === 0) {
      return res.status(404).json({ erro: `Pagamento com id ${idPagamento} não existe.` });
    }

    return res.json({ mensagem: `Pagamento ${idPagamento} excluído com sucesso!` });
  } catch (err) {
    return handleDbError(res, err);
  }
});

module.exports = router;
