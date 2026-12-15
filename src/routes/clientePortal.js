const express = require("express");
const {
  pool,
  AGENDAMENTO_SERVICOS_JOIN,
  parseServicosIds,
  extractServicosInput,
  normalizeDateTime,
  handleDbError,
} = require("../db");
const { requireAuth, requireCliente } = require("../auth");

const router = express.Router();

const VALID_METHODS = new Set(["pix", "cartao", "dinheiro"]);

router.use(requireAuth, requireCliente);

router.get("/agendamentos", async (req, res) => {
  try {
    const [rows] = await pool.execute(
      `
      SELECT
        a.idAgendamento AS id,
        a.idCliente,
        a.idFuncionario,
        a.idServico,
        f.nome AS funcionario,
        f.cargo AS cargoFuncionario,
        COALESCE(ms.servicosNomes, s.nome) AS servico,
        COALESCE(ms.servicosIds, CAST(a.idServico AS CHAR)) AS servicosIdsRaw,
        COALESCE(ms.valorTotal, s.preco) AS valor,
        COALESCE(ms.duracaoTotal, s.duracaoMin) AS duracaoMin,
        DATE_FORMAT(a.dataHora, '%Y-%m-%d %H:%i:%s') AS dataHora,
        DATE_FORMAT(a.dataHora, '%Y-%m-%d %H:%i') AS data_hora,
        a.status,
        a.observacoes,
        pag.pagamentoStatus,
        pag.pagamentoMetodo,
        pag.idPagamento
      FROM Agendamento a
      INNER JOIN Funcionario f ON f.idFuncionario = a.idFuncionario
      INNER JOIN Servico s ON s.idServico = a.idServico
      ${AGENDAMENTO_SERVICOS_JOIN}
      LEFT JOIN (
        SELECT p1.idAgendamento, p1.idPagamento, p1.status AS pagamentoStatus, p1.metodo AS pagamentoMetodo
        FROM Pagamento p1
        INNER JOIN (
          SELECT idAgendamento, MAX(idPagamento) AS ultimoId
          FROM Pagamento
          GROUP BY idAgendamento
        ) pmax ON pmax.ultimoId = p1.idPagamento
      ) pag ON pag.idAgendamento = a.idAgendamento
      WHERE a.idCliente = ?
      ORDER BY a.dataHora DESC, a.idAgendamento DESC
      `,
      [req.user.idCliente]
    );

    const formatted = rows.map(({ servicosIdsRaw, ...rest }) => ({
      ...rest,
      servicosIds: parseServicosIds(servicosIdsRaw, rest.idServico),
    }));

    return res.json(formatted);
  } catch (err) {
    return handleDbError(res, err);
  }
});

router.post("/agendamentos", async (req, res) => {
  const { idFuncionario, idServico, servicos, dataHora, observacoes } = req.body || {};

  const funcId = Number(idFuncionario);
  const idsServicos = extractServicosInput(servicos, idServico);
  const dataNormalizada = normalizeDateTime(dataHora);
  const obsLimpa = typeof observacoes === "string" && observacoes.trim() ? observacoes.trim() : null;

  if (!funcId || idsServicos.length === 0 || !dataNormalizada) {
    return res.status(400).json({
      erro: "Selecione pelo menos um serviço, o barbeiro, a data e um horário válido.",
    });
  }

  let conn;
  try {
    conn = await pool.getConnection();
    await conn.beginTransaction();

    const [funcRows] = await conn.execute(
      `SELECT idFuncionario, nome FROM Funcionario WHERE idFuncionario = ? LIMIT 1`,
      [funcId]
    );
    if (funcRows.length === 0) {
      await conn.rollback();
      return res.status(400).json({ erro: "O barbeiro escolhido não existe." });
    }

    const placeholders = idsServicos.map(() => "?").join(",");
    const [servRows] = await conn.execute(
      `
      SELECT idServico, nome, preco, duracaoMin
      FROM Servico
      WHERE idServico IN (${placeholders})
      ORDER BY idServico ASC
      `,
      idsServicos
    );
    if (servRows.length !== idsServicos.length) {
      await conn.rollback();
      return res.status(400).json({ erro: "Um ou mais serviços selecionados não existem." });
    }

    const [conflitos] = await conn.execute(
      `
      SELECT idAgendamento
      FROM Agendamento
      WHERE idFuncionario = ? AND dataHora = ? AND status != 'cancelado'
      LIMIT 1
      `,
      [funcId, dataNormalizada]
    );

    if (conflitos.length > 0) {
      await conn.rollback();
      return res.status(409).json({
        erro: "Este horário já está ocupado para este barbeiro. Escolha outro horário.",
      });
    }

    const [resultado] = await conn.execute(
      `
      INSERT INTO Agendamento (idCliente, idFuncionario, idServico, dataHora, status, observacoes)
      VALUES (?, ?, ?, ?, 'agendado', ?)
      `,
      [req.user.idCliente, funcId, servRows[0].idServico, dataNormalizada, obsLimpa]
    );

    for (const s of servRows) {
      await conn.execute(
        `INSERT INTO AgendamentoServico (idAgendamento, idServico) VALUES (?, ?)`,
        [resultado.insertId, s.idServico]
      );
    }

    await conn.commit();

    const valorTotal = servRows.reduce((acc, s) => acc + Number(s.preco), 0);
    const duracaoTotal = servRows.reduce((acc, s) => acc + Number(s.duracaoMin), 0);

    return res.status(201).json({
      mensagem: "Agendamento confirmado com sucesso!",
      agendamento: {
        idAgendamento: resultado.insertId,
        idCliente: req.user.idCliente,
        cliente: req.user.nome,
        funcionario: funcRows[0].nome,
        servico: servRows.map((s) => s.nome).join(" + "),
        servicos: servRows.map((s) => ({
          idServico: s.idServico,
          nome: s.nome,
          preco: Number(s.preco),
          duracaoMin: Number(s.duracaoMin),
        })),
        servicosIds: servRows.map((s) => s.idServico),
        valor: valorTotal,
        duracaoMin: duracaoTotal,
        dataHora: dataNormalizada,
        status: "agendado",
        observacoes: obsLimpa,
      },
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

router.patch("/agendamentos/:id/cancelar", async (req, res) => {
  const idAgendamento = Number(req.params.id);
  if (!idAgendamento) {
    return res.status(400).json({ erro: "ID de agendamento inválido." });
  }

  try {
    const [resultado] = await pool.execute(
      `
      UPDATE Agendamento
      SET status = 'cancelado'
      WHERE idAgendamento = ? AND idCliente = ? AND status = 'agendado'
      `,
      [idAgendamento, req.user.idCliente]
    );

    if (resultado.affectedRows === 0) {
      return res.status(404).json({
        erro: "Agendamento não encontrado ou não está mais em aberto para cancelamento.",
      });
    }

    return res.json({ mensagem: `Agendamento #${idAgendamento} cancelado com sucesso.` });
  } catch (err) {
    return handleDbError(res, err);
  }
});

router.get("/pagamentos", async (req, res) => {
  try {
    const [rows] = await pool.execute(
      `
      SELECT
        p.idPagamento,
        p.idAgendamento,
        p.metodo,
        p.valor,
        DATE_FORMAT(p.dataPagamento, '%Y-%m-%d %H:%i:%s') AS dataPagamento,
        DATE_FORMAT(p.dataPagamento, '%Y-%m-%d %H:%i') AS data_pagamento,
        p.status,
        f.nome AS funcionario,
        COALESCE(ms.servicosNomes, s.nome) AS servico,
        DATE_FORMAT(a.dataHora, '%Y-%m-%d %H:%i') AS data_agendamento
      FROM Pagamento p
      INNER JOIN Agendamento a ON a.idAgendamento = p.idAgendamento
      INNER JOIN Funcionario f ON f.idFuncionario = a.idFuncionario
      INNER JOIN Servico s ON s.idServico = a.idServico
      ${AGENDAMENTO_SERVICOS_JOIN}
      WHERE a.idCliente = ?
      ORDER BY p.idPagamento DESC
      `,
      [req.user.idCliente]
    );
    return res.json(rows);
  } catch (err) {
    return handleDbError(res, err);
  }
});

router.post("/pagamentos", async (req, res) => {
  const { idAgendamento, metodo } = req.body || {};
  const agId = Number(idAgendamento);
  const metodoFinal = typeof metodo === "string" ? metodo.trim().toLowerCase() : "";

  if (!agId || !VALID_METHODS.has(metodoFinal)) {
    return res.status(400).json({
      erro: "Informe um agendamento válido e uma forma de pagamento (pix, cartao ou dinheiro).",
    });
  }

  let conn;
  try {
    conn = await pool.getConnection();
    await conn.beginTransaction();

    const [agRows] = await conn.execute(
      `
      SELECT
        a.idAgendamento,
        a.status,
        COALESCE(ms.valorTotal, s.preco) AS valorTotal
      FROM Agendamento a
      INNER JOIN Servico s ON s.idServico = a.idServico
      ${AGENDAMENTO_SERVICOS_JOIN}
      WHERE a.idAgendamento = ? AND a.idCliente = ?
      LIMIT 1
      `,
      [agId, req.user.idCliente]
    );

    if (agRows.length === 0) {
      await conn.rollback();
      return res.status(404).json({ erro: "Agendamento não encontrado para esta conta." });
    }

    if (agRows[0].status === "cancelado") {
      await conn.rollback();
      return res.status(400).json({ erro: "Não é possível pagar um agendamento cancelado." });
    }

    const valorReal = Number(agRows[0].valorTotal);
    const statusPagamento = metodoFinal === "dinheiro" ? "pendente" : "pago";

    const [pagExistente] = await conn.execute(
      `
      SELECT idPagamento, status
      FROM Pagamento
      WHERE idAgendamento = ?
      ORDER BY idPagamento DESC
      LIMIT 1
      `,
      [agId]
    );

    if (pagExistente.length > 0 && pagExistente[0].status === "pago") {
      await conn.rollback();
      return res.status(409).json({ erro: "Este agendamento já está pago." });
    }

    let idPagamento;
    if (pagExistente.length > 0) {
      idPagamento = pagExistente[0].idPagamento;
      await conn.execute(
        `
        UPDATE Pagamento
        SET metodo = ?, valor = ?, dataPagamento = NOW(), status = ?
        WHERE idPagamento = ?
        `,
        [metodoFinal, valorReal, statusPagamento, idPagamento]
      );
    } else {
      const [resPag] = await conn.execute(
        `
        INSERT INTO Pagamento (idAgendamento, metodo, valor, dataPagamento, status)
        VALUES (?, ?, ?, NOW(), ?)
        `,
        [agId, metodoFinal, valorReal, statusPagamento]
      );
      idPagamento = resPag.insertId;
    }

    await conn.commit();

    return res.status(201).json({
      mensagem:
        statusPagamento === "pago"
          ? "Pagamento confirmado com sucesso!"
          : "Pagamento na barbearia registrado (status pendente).",
      pagamento: {
        idPagamento,
        idAgendamento: agId,
        metodo: metodoFinal,
        valor: valorReal,
        status: statusPagamento,
      },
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

router.get("/perfil", async (req, res) => {
  try {
    const [rows] = await pool.execute(
      `
      SELECT c.idCliente, c.nome, c.telefone, c.email, c.dataNascimento, c.observacoes, cc.dataCadastro
      FROM Cliente c
      INNER JOIN ContaCliente cc ON cc.idCliente = c.idCliente
      WHERE c.idCliente = ?
      LIMIT 1
      `,
      [req.user.idCliente]
    );

    if (rows.length === 0) {
      return res.status(404).json({ erro: "Perfil do cliente não encontrado." });
    }

    return res.json(rows[0]);
  } catch (err) {
    return handleDbError(res, err);
  }
});

router.put("/perfil", async (req, res) => {
  const { nome, telefone, email, dataNascimento, observacoes } = req.body || {};

  const nomeLimpo = typeof nome === "string" ? nome.trim() : "";
  const telefoneLimpo = typeof telefone === "string" ? telefone.trim() : "";
  const emailLimpo = typeof email === "string" ? email.trim().toLowerCase() : "";
  const nascLimpo = typeof dataNascimento === "string" && dataNascimento.trim() ? dataNascimento.trim() : null;
  const obsLimpa = typeof observacoes === "string" && observacoes.trim() ? observacoes.trim() : null;

  if (!nomeLimpo || !telefoneLimpo || !emailLimpo) {
    return res.status(400).json({ erro: "Nome, telefone e e-mail são obrigatórios." });
  }

  let conn;
  try {
    conn = await pool.getConnection();
    await conn.beginTransaction();

    const [resultado] = await conn.execute(
      `
      UPDATE Cliente
      SET nome = ?, telefone = ?, email = ?, dataNascimento = ?, observacoes = ?
      WHERE idCliente = ?
      `,
      [nomeLimpo, telefoneLimpo, emailLimpo, nascLimpo, obsLimpa, req.user.idCliente]
    );

    if (resultado.affectedRows === 0) {
      await conn.rollback();
      return res.status(404).json({ erro: "Cliente não encontrado." });
    }

    await conn.execute(
      `UPDATE ContaCliente SET email = ? WHERE idCliente = ?`,
      [emailLimpo, req.user.idCliente]
    );

    await conn.commit();

    req.user.nome = nomeLimpo;
    req.user.telefone = telefoneLimpo;
    req.user.email = emailLimpo;

    return res.json({
      mensagem: "Perfil atualizado com sucesso!",
      perfil: {
        idCliente: req.user.idCliente,
        nome: nomeLimpo,
        telefone: telefoneLimpo,
        email: emailLimpo,
        dataNascimento: nascLimpo,
        observacoes: obsLimpa,
      },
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

module.exports = router;
