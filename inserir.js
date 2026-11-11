
const mysql = require("mysql2/promise");

async function main() {
  const idCliente = Number(process.argv[2]);
  const idFuncionario = Number(process.argv[3]);
  const idServico = Number(process.argv[4]);
  const dataHora = process.argv[5];
  const observacoes = process.argv[6] || null;

  if (!idCliente || !idFuncionario || !idServico || !dataHora) {
    console.log(
      'Uso: node inserir.js <idCliente> <idFuncionario> <idServico> "<YYYY-MM-DD HH:MM:SS>" "[observacoes]"'
    );
    console.log(
      'Exemplo: node inserir.js 1 2 3 "2026-11-15 14:30:00" "Corte para formatura"'
    );
    return;
  }

  const conexao = await mysql.createConnection({
    host: "localhost",
    user: "root",
    password: "admin",
    database: "barbearia_db",
  });

  try {
    const [resultado] = await conexao.execute(
      `
      INSERT INTO Agendamento (idCliente, idFuncionario, idServico, dataHora, status, observacoes)
      VALUES (?, ?, ?, ?, 'agendado', ?)
    `,
      [idCliente, idFuncionario, idServico, dataHora, observacoes]
    );

    console.log(
      `Agendamento cadastrado com sucesso! ID gerado: ${resultado.insertId}`
    );
  } catch (erro) {
    if (erro.code === "ER_NO_REFERENCED_ROW_2") {
      console.log(
        "Erro de chave estrangeira: O Cliente, Funcionário ou Serviço informado não existe no banco de dados."
      );
    } else {
      console.error("Erro ao inserir:", erro.message);
    }
  } finally {
    await conexao.end();
  }
}

main().catch((erro) => {
  if (erro.code === "ECONNREFUSED" || (erro.errors && erro.errors.some((e) => e.code === "ECONNREFUSED"))) {
    console.error("Erro de conexão: Não foi possível conectar ao MySQL na porta 3306. Verifique se o servidor MySQL está rodando.");
  } else {
    console.error("Erro:", erro.message || erro.code || erro);
  }
});
