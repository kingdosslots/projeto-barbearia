
const mysql = require("mysql2/promise");

async function main() {
  const conexao = await mysql.createConnection({
    host: "localhost",
    user: "root",
    password: "admin",
    database: "barbearia_db",
  });

  const [agendamentos] = await conexao.execute(
    `
    SELECT 
      a.idAgendamento AS id,
      c.nome AS cliente,
      f.nome AS funcionario,
      s.nome AS servico,
      s.preco AS valor,
      DATE_FORMAT(a.dataHora, '%Y-%m-%d %H:%i') AS data_hora,
      a.status
    FROM Agendamento a
    INNER JOIN Cliente c ON c.idCliente = a.idCliente
    INNER JOIN Funcionario f ON f.idFuncionario = a.idFuncionario
    INNER JOIN Servico s ON s.idServico = a.idServico
    ORDER BY a.idAgendamento
  `
  );

  if (agendamentos.length === 0) {
    console.log("Nenhum agendamento cadastrado.");
  } else {
    console.table(agendamentos);
  }

  await conexao.end();
}

main().catch((erro) => {
  if (erro.code === "ECONNREFUSED" || (erro.errors && erro.errors.some((e) => e.code === "ECONNREFUSED"))) {
    console.error("Erro de conexão: Não foi possível conectar ao MySQL na porta 3306. Verifique se o servidor MySQL está rodando.");
  } else {
    console.error("Erro:", erro.message || erro.code || erro);
  }
});
