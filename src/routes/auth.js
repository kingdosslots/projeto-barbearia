const express = require("express");
const { pool, handleDbError } = require("../db");
const { createSession, deleteSession, requireAuth } = require("../auth");

const router = express.Router();

router.post("/register", async (req, res) => {
  const {
    perfil,
    nome,
    email,
    senha,
    telefone,
    dataNascimento,
    observacoes,
    cargo,
    especialidade,
  } = req.body || {};

  const perfilLimpo = typeof perfil === "string" ? perfil.trim().toLowerCase() : "";
  const nomeLimpo = typeof nome === "string" ? nome.trim() : "";
  const emailLimpo = typeof email === "string" ? email.trim().toLowerCase() : "";
  const senhaStr = typeof senha === "string" ? senha : "";
  const telefoneLimpo = typeof telefone === "string" ? telefone.trim() : "";

  if (perfilLimpo !== "cliente" && perfilLimpo !== "barbeiro") {
    return res.status(400).json({ erro: "Escolha um perfil válido: 'cliente' ou 'barbeiro'." });
  }

  if (!nomeLimpo || !emailLimpo || !telefoneLimpo || senhaStr.length < 4) {
    return res.status(400).json({
      erro: "Preencha nome, e-mail, telefone e senha (mínimo 4 caracteres).",
    });
  }

  let conn;
  try {
    conn = await pool.getConnection();
    await conn.beginTransaction();

    if (perfilLimpo === "cliente") {
      const [contaExistente] = await conn.execute(
        `SELECT idConta FROM ContaCliente WHERE email = ? LIMIT 1`,
        [emailLimpo]
      );
      if (contaExistente.length > 0) {
        await conn.rollback();
        return res.status(409).json({ erro: "Já existe uma conta de cliente com este e-mail." });
      }

      const nascLimpo =
        typeof dataNascimento === "string" && dataNascimento.trim() ? dataNascimento.trim() : null;
      const obsLimpa =
        typeof observacoes === "string" && observacoes.trim() ? observacoes.trim() : null;

      const [cliByEmail] = await conn.execute(
        `
        SELECT c.idCliente
        FROM Cliente c
        LEFT JOIN ContaCliente cc ON cc.idCliente = c.idCliente
        WHERE c.email = ? AND cc.idConta IS NULL
        LIMIT 1
        `,
        [emailLimpo]
      );

      let idCliente;
      if (cliByEmail.length > 0) {
        idCliente = cliByEmail[0].idCliente;
        await conn.execute(
          `UPDATE Cliente SET nome = ?, telefone = ?, dataNascimento = COALESCE(?, dataNascimento), observacoes = COALESCE(?, observacoes) WHERE idCliente = ?`,
          [nomeLimpo, telefoneLimpo, nascLimpo, obsLimpa, idCliente]
        );
      } else {
        const [resCli] = await conn.execute(
          `INSERT INTO Cliente (nome, telefone, email, dataNascimento, observacoes) VALUES (?, ?, ?, ?, ?)`,
          [nomeLimpo, telefoneLimpo, emailLimpo, nascLimpo, obsLimpa]
        );
        idCliente = resCli.insertId;
      }

      const [resConta] = await conn.execute(
        `INSERT INTO ContaCliente (idCliente, email, senha, dataCadastro) VALUES (?, ?, ?, CURDATE())`,
        [idCliente, emailLimpo, senhaStr]
      );

      await conn.commit();

      const usuario = {
        idConta: resConta.insertId,
        idCliente,
        nome: nomeLimpo,
        email: emailLimpo,
        telefone: telefoneLimpo,
        tipo: "cliente",
      };
      const token = createSession(usuario);

      return res.status(201).json({
        mensagem: "Conta de cliente criada com sucesso!",
        token,
        usuario,
      });
    }

    const [userExistente] = await conn.execute(
      `SELECT idUsuario FROM Usuario WHERE email = ? LIMIT 1`,
      [emailLimpo]
    );
    if (userExistente.length > 0) {
      await conn.rollback();
      return res.status(409).json({ erro: "Já existe uma conta de barbeiro/equipe com este e-mail." });
    }

    const cargoLimpo =
      typeof cargo === "string" && cargo.trim() ? cargo.trim() : "Barbeiro";
    const espLimpa =
      typeof especialidade === "string" && especialidade.trim() ? especialidade.trim() : null;

    const [resUser] = await conn.execute(
      `
      INSERT INTO Usuario (nome, email, senha, telefone, tipo, dataCadastro)
      VALUES (?, ?, ?, ?, 'funcionario', CURDATE())
      `,
      [nomeLimpo, emailLimpo, senhaStr, telefoneLimpo]
    );

    const [resFunc] = await conn.execute(
      `
      INSERT INTO Funcionario (idUsuario, nome, telefone, cargo, especialidade, dataContratacao)
      VALUES (?, ?, ?, ?, ?, CURDATE())
      `,
      [resUser.insertId, nomeLimpo, telefoneLimpo, cargoLimpo, espLimpa]
    );

    await conn.commit();

    const usuario = {
      idUsuario: resUser.insertId,
      idFuncionario: resFunc.insertId,
      nome: nomeLimpo,
      email: emailLimpo,
      telefone: telefoneLimpo,
      cargo: cargoLimpo,
      especialidade: espLimpa,
      tipo: "funcionario",
    };
    const token = createSession(usuario);

    return res.status(201).json({
      mensagem: "Conta de barbeiro criada com sucesso!",
      token,
      usuario,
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

router.post("/login", async (req, res) => {
  const { email, senha, perfil } = req.body || {};

  if (!email || !senha) {
    return res.status(400).json({ erro: "Informe o e-mail e a senha para entrar." });
  }

  const emailLimpo = String(email).trim().toLowerCase();
  const senhaStr = String(senha);
  const perfilLimpo = typeof perfil === "string" ? perfil.trim().toLowerCase() : "";

  try {
    if (perfilLimpo === "cliente") {
      const [rows] = await pool.execute(
        `
        SELECT cc.idConta, cc.idCliente, cc.email, cc.senha, cc.dataCadastro,
               c.nome, c.telefone, c.dataNascimento, c.observacoes
        FROM ContaCliente cc
        INNER JOIN Cliente c ON c.idCliente = cc.idCliente
        WHERE cc.email = ?
        LIMIT 1
        `,
        [emailLimpo]
      );

      if (rows.length === 0 || rows[0].senha !== senhaStr) {
        return res.status(401).json({ erro: "E-mail ou senha de cliente inválidos." });
      }

      const row = rows[0];
      const usuario = {
        idConta: row.idConta,
        idCliente: row.idCliente,
        nome: row.nome,
        email: row.email,
        telefone: row.telefone,
        dataNascimento: row.dataNascimento,
        observacoes: row.observacoes,
        dataCadastro: row.dataCadastro,
        tipo: "cliente",
      };
      const token = createSession(usuario);
      return res.json({ token, usuario });
    }

    if (perfilLimpo === "barbeiro") {
      const [rows] = await pool.execute(
        `
        SELECT u.idUsuario, u.nome, u.email, u.senha, u.telefone, u.tipo, u.dataCadastro,
               f.idFuncionario, f.cargo, f.especialidade
        FROM Usuario u
        LEFT JOIN Funcionario f ON f.idUsuario = u.idUsuario
        WHERE u.email = ?
        LIMIT 1
        `,
        [emailLimpo]
      );

      if (rows.length === 0 || rows[0].senha !== senhaStr) {
        return res.status(401).json({ erro: "E-mail ou senha de barbeiro/admin inválidos." });
      }

      const row = rows[0];
      const usuario = {
        idUsuario: row.idUsuario,
        idFuncionario: row.idFuncionario || null,
        nome: row.nome,
        email: row.email,
        telefone: row.telefone,
        cargo: row.cargo || null,
        especialidade: row.especialidade || null,
        tipo: row.tipo,
        dataCadastro: row.dataCadastro,
      };
      const token = createSession(usuario);
      return res.json({ token, usuario });
    }

    const [staffRows] = await pool.execute(
      `
      SELECT u.idUsuario, u.nome, u.email, u.senha, u.telefone, u.tipo, u.dataCadastro,
             f.idFuncionario, f.cargo, f.especialidade
      FROM Usuario u
      LEFT JOIN Funcionario f ON f.idUsuario = u.idUsuario
      WHERE u.email = ?
      LIMIT 1
      `,
      [emailLimpo]
    );

    if (staffRows.length > 0 && staffRows[0].senha === senhaStr) {
      const row = staffRows[0];
      const usuario = {
        idUsuario: row.idUsuario,
        idFuncionario: row.idFuncionario || null,
        nome: row.nome,
        email: row.email,
        telefone: row.telefone,
        cargo: row.cargo || null,
        especialidade: row.especialidade || null,
        tipo: row.tipo,
        dataCadastro: row.dataCadastro,
      };
      const token = createSession(usuario);
      return res.json({ token, usuario });
    }

    const [cliRows] = await pool.execute(
      `
      SELECT cc.idConta, cc.idCliente, cc.email, cc.senha, cc.dataCadastro,
             c.nome, c.telefone, c.dataNascimento, c.observacoes
      FROM ContaCliente cc
      INNER JOIN Cliente c ON c.idCliente = cc.idCliente
      WHERE cc.email = ?
      LIMIT 1
      `,
      [emailLimpo]
    );

    if (cliRows.length > 0 && cliRows[0].senha === senhaStr) {
      const row = cliRows[0];
      const usuario = {
        idConta: row.idConta,
        idCliente: row.idCliente,
        nome: row.nome,
        email: row.email,
        telefone: row.telefone,
        dataNascimento: row.dataNascimento,
        observacoes: row.observacoes,
        dataCadastro: row.dataCadastro,
        tipo: "cliente",
      };
      const token = createSession(usuario);
      return res.json({ token, usuario });
    }

    return res.status(401).json({ erro: "E-mail ou senha inválidos." });
  } catch (err) {
    return handleDbError(res, err);
  }
});

router.get("/me", requireAuth, async (req, res) => {
  try {
    if (req.user.tipo === "cliente") {
      const [rows] = await pool.execute(
        `
        SELECT cc.idConta, cc.idCliente, cc.email, cc.dataCadastro,
               c.nome, c.telefone, c.dataNascimento, c.observacoes
        FROM ContaCliente cc
        INNER JOIN Cliente c ON c.idCliente = cc.idCliente
        WHERE cc.idConta = ?
        LIMIT 1
        `,
        [req.user.idConta]
      );

      if (rows.length === 0) {
        return res.status(401).json({ erro: "Conta de cliente não encontrada." });
      }

      const row = rows[0];
      return res.json({
        usuario: {
          idConta: row.idConta,
          idCliente: row.idCliente,
          nome: row.nome,
          email: row.email,
          telefone: row.telefone,
          dataNascimento: row.dataNascimento,
          observacoes: row.observacoes,
          dataCadastro: row.dataCadastro,
          tipo: "cliente",
        },
      });
    }

    const [rows] = await pool.execute(
      `
      SELECT u.idUsuario, u.nome, u.email, u.telefone, u.tipo, u.dataCadastro,
             f.idFuncionario, f.cargo, f.especialidade
      FROM Usuario u
      LEFT JOIN Funcionario f ON f.idUsuario = u.idUsuario
      WHERE u.idUsuario = ?
      LIMIT 1
      `,
      [req.user.idUsuario]
    );

    if (rows.length === 0) {
      return res.status(401).json({ erro: "Usuário da sessão não encontrado." });
    }

    return res.json({ usuario: rows[0] });
  } catch (err) {
    return handleDbError(res, err);
  }
});

router.post("/logout", requireAuth, (req, res) => {
  deleteSession(req.token);
  return res.json({ mensagem: "Sessão encerrada com sucesso." });
});

module.exports = router;
