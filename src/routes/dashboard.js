const express = require("express");
const { pool, AGENDAMENTO_SERVICOS_JOIN, handleDbError } = require("../db");
const { requireAuth, requireStaff } = require("../auth");

const router = express.Router();

router.get("/", requireAuth, requireStaff, async (req, res) => {
  try {
    const [[agStats]] = await pool.execute(`
      SELECT
        COUNT(*) AS totalAgendamentos,
        SUM(CASE WHEN status = 'agendado' THEN 1 ELSE 0 END) AS agendados,
        SUM(CASE WHEN status = 'realizado' THEN 1 ELSE 0 END) AS realizados,
        SUM(CASE WHEN status = 'cancelado' THEN 1 ELSE 0 END) AS cancelados
      FROM Agendamento
    `);

    const [[totais]] = await pool.execute(`
      SELECT
        (SELECT COUNT(*) FROM Cliente) AS totalClientes,
        (SELECT COUNT(*) FROM Funcionario) AS totalFuncionarios,
        (SELECT COUNT(*) FROM Servico) AS totalServicos,
        (SELECT COUNT(*) FROM Produto) AS totalProdutos
    `);

    const [[pagStats]] = await pool.execute(`
      SELECT
        COALESCE(SUM(CASE WHEN status = 'pago' THEN valor ELSE 0 END), 0) AS faturamentoPago,
        COALESCE(SUM(CASE WHEN status = 'pendente' THEN valor ELSE 0 END), 0) AS faturamentoPendente,
        COUNT(*) AS totalPagamentos
      FROM Pagamento
    `);

    const [proximosAgendamentos] = await pool.execute(`
      SELECT
        a.idAgendamento AS id,
        c.nome AS cliente,
        c.telefone AS telefoneCliente,
        f.nome AS funcionario,
        COALESCE(ms.servicosNomes, s.nome) AS servico,
        COALESCE(ms.valorTotal, s.preco) AS valor,
        DATE_FORMAT(a.dataHora, '%Y-%m-%d %H:%i') AS data_hora,
        a.status,
        a.observacoes
      FROM Agendamento a
      INNER JOIN Cliente c ON c.idCliente = a.idCliente
      INNER JOIN Funcionario f ON f.idFuncionario = a.idFuncionario
      INNER JOIN Servico s ON s.idServico = a.idServico
      ${AGENDAMENTO_SERVICOS_JOIN}
      WHERE a.status = 'agendado'
      ORDER BY a.dataHora ASC
      LIMIT 5
    `);

    return res.json({
      kpis: {
        totalAgendamentos: Number(agStats.totalAgendamentos || 0),
        agendados: Number(agStats.agendados || 0),
        realizados: Number(agStats.realizados || 0),
        cancelados: Number(agStats.cancelados || 0),
        totalClientes: Number(totais.totalClientes || 0),
        totalFuncionarios: Number(totais.totalFuncionarios || 0),
        totalServicos: Number(totais.totalServicos || 0),
        totalProdutos: Number(totais.totalProdutos || 0),
        faturamentoPago: Number(pagStats.faturamentoPago || 0),
        faturamentoPendente: Number(pagStats.faturamentoPendente || 0),
        totalPagamentos: Number(pagStats.totalPagamentos || 0),
      },
      proximosAgendamentos,
    });
  } catch (err) {
    return handleDbError(res, err);
  }
});

module.exports = router;
