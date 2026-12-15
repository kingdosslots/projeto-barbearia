const express = require("express");
const {
  pool,
  AGENDAMENTO_SERVICOS_JOIN,
  parseServicosIds,
  extractServicosInput,
  normalizeDateTime,
  handleDbError,
} = require("../db");
const { requireAuth, requireStaff } = require("../auth");

const router = express.Router();

const VALID_STATUS = new Set(["agendado", "realizado", "cancelado"]);

router.get("/horarios-ocupados", async (req, res) => {
  const idFuncionario = Number(req.query.idFuncionario);
  const data = typeof req.query.data === "string" ? req.query.data.trim() : "";

  if (!idFuncionario || !/^\d{4}-\d{2}-\d{2}$/.test(data)) {
    return res.status(400).json({
      erro: "Informe idFuncionario e data no formato YYYY-MM-DD.",
    });
  }

  try {
    const [rows] = await pool.execute(
      `
      SELECT DATE_FORMAT(dataHora, '%H:%i') AS horario
      FROM Agendamento
      WHERE idFuncionario = ?
        AND DATE(dataHora) = ?
        AND status != 'cancelado'
      ORDER BY dataHora ASC
      `,
      [idFuncionario, data]
    );

    return res.json({
      idFuncionario,
      data,
      horariosOcupados: rows.map((r) => r.horario),
    });
  } catch (err) {
    return handleDbError(res, err);
  }
});

router.get("/", requireAuth, requireStaff, async (req, res) => {
  const { status, idFuncionario, busca } = req.query;
  const conditions = [];
  const params = [];

  if (status && VALID_STATUS.has(String(status))) {
    conditions.push("a.status = ?");
    params.push(String(status));
  }

  if (idFuncionario && Number(idFuncionario)) {
    conditions.push("a.idFuncionario = ?");
    params.push(Number(idFuncionario));
  }

  if (busca && String(busca).trim()) {
    const term = `%${String(busca).trim()}%`;
    conditions.push("(c.nome LIKE ? OR f.nome LIKE ? OR s.nome LIKE ? OR ms.servicosNomes LIKE ? OR a.observacoes LIKE ?)");
    params.push(term, term, term, term, term);
  }

  const whereClause = conditions.length > 0 ? `WHERE ${conditions.join(" AND ")}` : "";

  try {
    const [rows] = await pool.execute(
      `
      SELECT
        a.idAgendamento AS id,
        a.idCliente,
        a.idFuncionario,
        a.idServico,
        c.nome AS cliente,
        c.telefone AS telefoneCliente,
        f.nome AS funcionario,
        COALESCE(ms.servicosNomes, s.nome) AS servico,
        COALESCE(ms.servicosIds, CAST(a.idServico AS CHAR)) AS servicosIdsRaw,
        COALESCE(ms.valorTotal, s.preco) AS valor,
        COALESCE(ms.duracaoTotal, s.duracaoMin) AS duracaoMin,
        DATE_FORMAT(a.dataHora, '%Y-%m-%d %H:%i:%s') AS dataHora,
        DATE_FORMAT(a.dataHora, '%Y-%m-%d %H:%i') AS data_hora,
        a.status,
        a.observacoes
      FROM Agendamento a
      INNER JOIN Cliente c ON c.idCliente = a.idCliente
      INNER JOIN Funcionario f ON f.idFuncionario = a.idFuncionario
      INNER JOIN Servico s ON s.idServico = a.idServico
      ${AGENDAMENTO_SERVICOS_JOIN}
      ${whereClause}
      ORDER BY a.idAgendamento DESC
      `,
      params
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

router.post("/publico", async (req, res) => {
  const { nome, telefone, email, idFuncionario, idServico, servicos, dataHora, observacoes } = req.body || {};

  const nomeLimpo = typeof nome === "string" ? nome.trim() : "";
  const telefoneLimpo = typeof telefone === "string" ? telefone.trim() : "";
  const emailLimpo = typeof email === "string" && email.trim() ? email.trim() : null;
  const funcId = Number(idFuncionario);
  const idsServicos = extractServicosInput(servicos, idServico);
  const dataNormalizada = normalizeDateTime(dataHora);
  const obsLimpa = typeof observacoes === "string" && observacoes.trim() ? observacoes.trim() : null;

  if (!nomeLimpo || !telefoneLimpo || !funcId || idsServicos.length === 0 || !dataNormalizada) {
    return res.status(400).json({
      erro: "Preencha nome, telefone, barbeiro, serviço e data/hora válida (YYYY-MM-DD HH:MM).",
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
      return res.status(400).json({ erro: "O barbeiro selecionado não existe no banco de dados." });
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
      return res.status(400).json({ erro: "O serviço selecionado não existe no banco de dados." });
    }

    let idCliente;
    let clienteExistente = [];

    if (emailLimpo) {
      const [rowsByPhoneOrEmail] = await conn.execute(
        `SELECT idCliente, nome FROM Cliente WHERE telefone = ? OR email = ? LIMIT 1`,
        [telefoneLimpo, emailLimpo]
      );
      clienteExistente = rowsByPhoneOrEmail;
    } else {
      const [rowsByPhone] = await conn.execute(
        `SELECT idCliente, nome FROM Cliente WHERE telefone = ? LIMIT 1`,
        [telefoneLimpo]
      );
      clienteExistente = rowsByPhone;
    }

    if (clienteExistente.length > 0) {
      idCliente = clienteExistente[0].idCliente;
    } else {
      const [resCliente] = await conn.execute(
        `INSERT INTO Cliente (nome, telefone, email) VALUES (?, ?, ?)`,
        [nomeLimpo, telefoneLimpo, emailLimpo]
      );
      idCliente = resCliente.insertId;
    }

    const [resAgendamento] = await conn.execute(
      `
      INSERT INTO Agendamento (idCliente, idFuncionario, idServico, dataHora, status, observacoes)
      VALUES (?, ?, ?, ?, 'agendado', ?)
      `,
      [idCliente, funcId, servRows[0].idServico, dataNormalizada, obsLimpa]
    );

    for (const s of servRows) {
      await conn.execute(
        `INSERT INTO AgendamentoServico (idAgendamento, idServico) VALUES (?, ?)`,
        [resAgendamento.insertId, s.idServico]
      );
    }

    await conn.commit();

    return res.status(201).json({
      mensagem: "Agendamento realizado com sucesso!",
      agendamento: {
        idAgendamento: resAgendamento.insertId,
        idCliente,
        cliente: clienteExistente.length > 0 ? clienteExistente[0].nome : nomeLimpo,
        funcionario: funcRows[0].nome,
        servico: servRows.map((s) => s.nome).join(" + "),
        valor: servRows.reduce((acc, s) => acc + Number(s.preco), 0),
        duracaoMin: servRows.reduce((acc, s) => acc + Number(s.duracaoMin), 0),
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

router.get("/:id", requireAuth, requireStaff, async (req, res) => {
  const idAgendamento = Number(req.params.id);
  if (!idAgendamento) {
    return res.status(400).json({ erro: "ID do agendamento inválido." });
  }

  try {
    const [rows] = await pool.execute(
      `
      SELECT
        a.idAgendamento AS id,
        a.idCliente,
        a.idFuncionario,
        a.idServico,
        c.nome AS cliente,
        c.telefone AS telefoneCliente,
        f.nome AS funcionario,
        COALESCE(ms.servicosNomes, s.nome) AS servico,
        COALESCE(ms.servicosIds, CAST(a.idServico AS CHAR)) AS servicosIdsRaw,
        COALESCE(ms.valorTotal, s.preco) AS valor,
        COALESCE(ms.duracaoTotal, s.duracaoMin) AS duracaoMin,
        DATE_FORMAT(a.dataHora, '%Y-%m-%d %H:%i:%s') AS dataHora,
        DATE_FORMAT(a.dataHora, '%Y-%m-%d %H:%i') AS data_hora,
        a.status,
        a.observacoes
      FROM Agendamento a
      INNER JOIN Cliente c ON c.idCliente = a.idCliente
      INNER JOIN Funcionario f ON f.idFuncionario = a.idFuncionario
      INNER JOIN Servico s ON s.idServico = a.idServico
      ${AGENDAMENTO_SERVICOS_JOIN}
      WHERE a.idAgendamento = ?
      `,
      [idAgendamento]
    );

    if (rows.length === 0) {
      return res.status(404).json({ erro: `Agendamento com id ${idAgendamento} não existe.` });
    }

    const { servicosIdsRaw, ...rest } = rows[0];
    return res.json({
      ...rest,
      servicosIds: parseServicosIds(servicosIdsRaw, rest.idServico),
    });
  } catch (err) {
    return handleDbError(res, err);
  }
});

router.post("/", requireAuth, requireStaff, async (req, res) => {
  const { idCliente, idFuncionario, idServico, servicos, dataHora, status, observacoes } = req.body || {};

  const clienteId = Number(idCliente);
  const funcId = Number(idFuncionario);
  const idsServicos = extractServicosInput(servicos, idServico);
  const dataNormalizada = normalizeDateTime(dataHora);
  const statusFinal = status && VALID_STATUS.has(String(status)) ? String(status) : "agendado";
  const obsLimpa = typeof observacoes === "string" && observacoes.trim() ? observacoes.trim() : null;

  if (!clienteId || !funcId || idsServicos.length === 0 || !dataNormalizada) {
    return res.status(400).json({
      erro: "Informe cliente, funcionário, pelo menos um serviço e uma data/hora válida.",
    });
  }

  if (status && !VALID_STATUS.has(String(status))) {
    return res.status(400).json({
      erro: "Status inválido. Use: agendado, realizado ou cancelado.",
    });
  }

  let conn;
  try {
    conn = await pool.getConnection();
    await conn.beginTransaction();

    const [resultado] = await conn.execute(
      `
      INSERT INTO Agendamento (idCliente, idFuncionario, idServico, dataHora, status, observacoes)
      VALUES (?, ?, ?, ?, ?, ?)
      `,
      [clienteId, funcId, idsServicos[0], dataNormalizada, statusFinal, obsLimpa]
    );

    for (const sId of idsServicos) {
      await conn.execute(
        `INSERT INTO AgendamentoServico (idAgendamento, idServico) VALUES (?, ?)`,
        [resultado.insertId, sId]
      );
    }

    await conn.commit();

    return res.status(201).json({
      mensagem: "Agendamento cadastrado com sucesso!",
      idAgendamento: resultado.insertId,
    });
  } catch (err) {
    if (conn) {
      try {
        await conn.rollback();
      } catch (_) {}
    }
    if (err && err.code === "ER_NO_REFERENCED_ROW_2") {
      return res.status(400).json({
        erro: "Erro de chave estrangeira: O Cliente, Funcionário ou Serviço informado não existe no banco de dados.",
        codigo: err.code,
      });
    }
    return handleDbError(res, err);
  } finally {
    if (conn) conn.release();
  }
});

router.put("/:id", requireAuth, requireStaff, async (req, res) => {
  const idAgendamento = Number(req.params.id);
  const { idCliente, idFuncionario, idServico, servicos, dataHora, status, observacoes } = req.body || {};

  if (!idAgendamento) {
    return res.status(400).json({ erro: "ID do agendamento inválido." });
  }

  const clienteId = Number(idCliente);
  const funcId = Number(idFuncionario);
  const idsServicos = extractServicosInput(servicos, idServico);
  const dataNormalizada = normalizeDateTime(dataHora);
  const statusFinal = status ? String(status) : "";
  const obsLimpa = typeof observacoes === "string" && observacoes.trim() ? observacoes.trim() : null;

  if (!clienteId || !funcId || idsServicos.length === 0 || !dataNormalizada || !VALID_STATUS.has(statusFinal)) {
    return res.status(400).json({
      erro: "Dados inválidos. Informe cliente, funcionário, serviço(s), data/hora e status (agendado, realizado ou cancelado).",
    });
  }

  let conn;
  try {
    conn = await pool.getConnection();
    await conn.beginTransaction();

    const [resultado] = await conn.execute(
      `
      UPDATE Agendamento
      SET idCliente = ?, idFuncionario = ?, idServico = ?, dataHora = ?, status = ?, observacoes = ?
      WHERE idAgendamento = ?
      `,
      [clienteId, funcId, idsServicos[0], dataNormalizada, statusFinal, obsLimpa, idAgendamento]
    );

    if (resultado.affectedRows === 0) {
      await conn.rollback();
      return res.status(404).json({ erro: `Agendamento com id ${idAgendamento} não existe.` });
    }

    await conn.execute(`DELETE FROM AgendamentoServico WHERE idAgendamento = ?`, [idAgendamento]);
    for (const sId of idsServicos) {
      await conn.execute(
        `INSERT INTO AgendamentoServico (idAgendamento, idServico) VALUES (?, ?)`,
        [idAgendamento, sId]
      );
    }

    await conn.commit();
    return res.json({ mensagem: `Agendamento ${idAgendamento} atualizado com sucesso!` });
  } catch (err) {
    if (conn) {
      try {
        await conn.rollback();
      } catch (_) {}
    }
    if (err && err.code === "ER_NO_REFERENCED_ROW_2") {
      return res.status(400).json({
        erro: "Erro de chave estrangeira: O Cliente, Funcionário ou Serviço informado não existe no banco de dados.",
        codigo: err.code,
      });
    }
    return handleDbError(res, err);
  } finally {
    if (conn) conn.release();
  }
});

router.patch("/:id/status", requireAuth, requireStaff, async (req, res) => {
  const idAgendamento = Number(req.params.id);
  const { status, dataHora } = req.body || {};

  if (!idAgendamento || !status || !VALID_STATUS.has(String(status))) {
    return res.status(400).json({
      erro: "Informe um ID válido e status (agendado, realizado ou cancelado).",
    });
  }

  try {
    let sql;
    let params;

    if (dataHora) {
      const dataNormalizada = normalizeDateTime(dataHora);
      if (!dataNormalizada) {
        return res.status(400).json({ erro: "Formato de data/hora inválido." });
      }
      sql = `UPDATE Agendamento SET status = ?, dataHora = ? WHERE idAgendamento = ?`;
      params = [String(status), dataNormalizada, idAgendamento];
    } else {
      sql = `UPDATE Agendamento SET status = ? WHERE idAgendamento = ?`;
      params = [String(status), idAgendamento];
    }

    const [resultado] = await pool.execute(sql, params);

    if (resultado.affectedRows === 0) {
      return res.status(404).json({ erro: `Agendamento com id ${idAgendamento} não existe.` });
    }

    return res.json({ mensagem: `Status do agendamento ${idAgendamento} atualizado para '${status}'.` });
  } catch (err) {
    return handleDbError(res, err);
  }
});

router.delete("/:id", requireAuth, requireStaff, async (req, res) => {
  const idAgendamento = Number(req.params.id);
  if (!idAgendamento) {
    return res.status(400).json({ erro: "ID do agendamento inválido." });
  }

  try {
    const [resultado] = await pool.execute(
      `DELETE FROM Agendamento WHERE idAgendamento = ?`,
      [idAgendamento]
    );

    if (resultado.affectedRows === 0) {
      return res.status(404).json({ erro: `Agendamento com id ${idAgendamento} não existe.` });
    }

    return res.json({ mensagem: `Agendamento ${idAgendamento} excluído com sucesso!` });
  } catch (err) {
    if (err && err.code === "ER_ROW_IS_REFERENCED_2") {
      return res.status(409).json({
        erro: `Não é possível excluir o agendamento ${idAgendamento} pois ele possui pagamentos registrados na tabela Pagamento.`,
        codigo: err.code,
      });
    }
    return handleDbError(res, err);
  }
});

module.exports = router;
