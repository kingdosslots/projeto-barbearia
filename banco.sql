

DROP DATABASE IF EXISTS barbearia_db;
CREATE DATABASE barbearia_db DEFAULT CHARACTER SET utf8mb4;
USE barbearia_db;



CREATE TABLE Usuario (
    idUsuario INT AUTO_INCREMENT PRIMARY KEY,
    nome VARCHAR(100) NOT NULL,
    email VARCHAR(100) NOT NULL UNIQUE,
    senha VARCHAR(100) NOT NULL,
    telefone VARCHAR(20),
    tipo ENUM('admin', 'funcionario') NOT NULL,
    dataCadastro DATE NOT NULL
);

CREATE TABLE Funcionario (
    idFuncionario INT AUTO_INCREMENT PRIMARY KEY,
    idUsuario INT NOT NULL,
    nome VARCHAR(100) NOT NULL,
    telefone VARCHAR(20),
    cargo VARCHAR(50) NOT NULL,
    especialidade VARCHAR(100),
    dataContratacao DATE NOT NULL,
    FOREIGN KEY (idUsuario) REFERENCES Usuario(idUsuario)
);

CREATE TABLE Cliente (
    idCliente INT AUTO_INCREMENT PRIMARY KEY,
    nome VARCHAR(100) NOT NULL,
    telefone VARCHAR(20) NOT NULL,
    email VARCHAR(100),
    dataNascimento DATE,
    observacoes TEXT
);

CREATE TABLE Servico (
    idServico INT AUTO_INCREMENT PRIMARY KEY,
    nome VARCHAR(100) NOT NULL,
    descricao VARCHAR(255),
    preco DECIMAL(10,2) NOT NULL,
    duracaoMin INT NOT NULL
);

CREATE TABLE Produto (
    idProduto INT AUTO_INCREMENT PRIMARY KEY,
    nome VARCHAR(100) NOT NULL,
    descricao VARCHAR(255),
    preco DECIMAL(10,2) NOT NULL,
    estoque INT NOT NULL DEFAULT 0,
    categoria VARCHAR(50) NOT NULL
);

CREATE TABLE Agendamento (
    idAgendamento INT AUTO_INCREMENT PRIMARY KEY,
    idCliente INT NOT NULL,
    idFuncionario INT NOT NULL,
    idServico INT NOT NULL,
    dataHora DATETIME NOT NULL,
    status ENUM('agendado', 'realizado', 'cancelado') NOT NULL DEFAULT 'agendado',
    observacoes VARCHAR(255),
    FOREIGN KEY (idCliente) REFERENCES Cliente(idCliente),
    FOREIGN KEY (idFuncionario) REFERENCES Funcionario(idFuncionario),
    FOREIGN KEY (idServico) REFERENCES Servico(idServico)
);

CREATE TABLE Pagamento (
    idPagamento INT AUTO_INCREMENT PRIMARY KEY,
    idAgendamento INT NOT NULL,
    metodo ENUM('pix', 'cartao', 'dinheiro') NOT NULL,
    valor DECIMAL(10,2) NOT NULL,
    dataPagamento DATETIME NOT NULL,
    status ENUM('pago', 'pendente') NOT NULL DEFAULT 'pendente',
    FOREIGN KEY (idAgendamento) REFERENCES Agendamento(idAgendamento)
);

-- ---------- DADOS DE TESTE ----------

INSERT INTO Usuario (nome, email, senha, telefone, tipo, dataCadastro) VALUES
('Admin Geral',     'admin@barbearia.com',  '123456', '85999990001', 'admin',       '2026-01-10'),
('Carlos Barbeiro', 'carlos@barbearia.com', '123456', '85999990002', 'funcionario', '2026-01-12'),
('Marcos Navalha',  'marcos@barbearia.com', '123456', '85999990003', 'funcionario', '2026-02-01'),
('Rafael Fade',     'rafael@barbearia.com', '123456', '85999990004', 'funcionario', '2026-02-15');

INSERT INTO Funcionario (idUsuario, nome, telefone, cargo, especialidade, dataContratacao) VALUES
(2, 'Carlos Barbeiro', '85999990002', 'Barbeiro Sênior', 'Corte Degradê e Barba', '2026-01-12'),
(3, 'Marcos Navalha',  '85999990003', 'Barbeiro Pleno',  'Barboterapia e Navalhado', '2026-02-01'),
(4, 'Rafael Fade',     '85999990004', 'Barbeiro Júnior', 'Corte Social e Infantil', '2026-02-15');

INSERT INTO Cliente (nome, telefone, email, dataNascimento, observacoes) VALUES
('João Pedro Silva',   '85988881001', 'joao@email.com',    '1998-05-14', 'Prefere máquina 1 na lateral'),
('Lucas Mendes',       '85988881002', 'lucas@email.com',   '2001-08-22', 'Alergia a loção com álcool'),
('Mateus Oliveira',    '85988881003', 'mateus@email.com',  '1995-11-03', 'Cliente VIP'),
('Gabriel Costa',      '85988881004', 'gabriel@email.com', '2003-02-19', NULL),
('Diego Rocha',        '85988881005', 'diego@email.com',   '1992-07-30', 'Gosta de toalha quente'),
('Felipe Almeida',     '85988881006', 'felipe@email.com',  '1999-12-10', NULL),
('Bruno Lima',         '85988881007', 'bruno@email.com',   '1997-04-25', NULL),
('Henrique Dias',      '85988881008', 'henrique@email.com','2000-09-08', 'Barba desenhada'),
('Thiago Nunes',       '85988881009', 'thiago@email.com',  '1994-01-17', NULL),
('Gustavo Pereira',    '85988881010', 'gustavo@email.com', '2002-06-29', NULL);

INSERT INTO Servico (nome, descricao, preco, duracaoMin) VALUES
('Corte Degradê',         'Corte moderno com acabamento na navalha', 45.00, 40),
('Barba Completa',        'Modelagem de barba com toalha quente',    35.00, 30),
('Combo Corte + Barba',   'Corte completo e barboterapia',           70.00, 60),
('Corte Social',          'Corte tradicional na tesoura e máquina',  35.00, 30),
('Sobrancelha na Navalha','Alinhamento e limpeza de sobrancelha',    15.00, 15);

INSERT INTO Produto (nome, descricao, preco, estoque, categoria) VALUES
('Pomada Modeladora Matte', 'Fixação forte efeito seco 120g', 39.90, 25, 'pomada'),
('Shampoo Mentolado 3 em 1','Cabelo, barba e corpo 300ml',    44.90, 18, 'shampoo'),
('Óleo Hidratante para Barba','Hidratação e brilho 30ml',     34.90, 20, 'oleo'),
('Balm Pós-Barba',          'Acalma a pele após o barbear',   29.90, 15, 'balm');

INSERT INTO Agendamento (idCliente, idFuncionario, idServico, dataHora, status, observacoes) VALUES
(1,  1, 3, '2026-11-01 09:00:00', 'realizado', 'Combo padrão'),
(2,  2, 1, '2026-11-01 10:00:00', 'realizado', 'Degradê alto'),
(3,  1, 3, '2026-11-02 14:00:00', 'realizado', 'Atendimento pontual'),
(4,  3, 4, '2026-11-03 15:30:00', 'realizado', 'Toda na tesoura'),
(5,  2, 2, '2026-11-04 16:00:00', 'realizado', 'Toalha quente extra'),
(6,  1, 1, '2026-11-05 11:00:00', 'cancelado', 'Cliente desmarcou por chuva'),
(7,  3, 5, '2026-11-06 17:00:00', 'realizado', 'Acabamento rápido'),
(8,  2, 3, '2026-11-10 09:30:00', 'agendado',  'Primeira vez com Marcos'),
(9,  1, 1, '2026-11-10 11:00:00', 'agendado',  'Disfarçado na zero'),
(10, 3, 4, '2026-11-11 14:00:00', 'agendado',  'Sem observações'),
(1,  1, 2, '2026-11-12 16:00:00', 'agendado',  'Apenas alinhar a barba'),
(3,  2, 3, '2026-11-12 18:00:00', 'agendado',  'Horário do fim do expediente');

INSERT INTO Pagamento (idAgendamento, metodo, valor, dataPagamento, status) VALUES
(1, 'pix',      70.00, '2026-11-01 10:05:00', 'pago'),
(2, 'cartao',   45.00, '2026-11-01 10:45:00', 'pago'),
(3, 'pix',      70.00, '2026-11-02 15:00:00', 'pago'),
(4, 'dinheiro', 35.00, '2026-11-03 16:05:00', 'pago'),
(5, 'pix',      35.00, '2026-11-04 16:35:00', 'pago'),
(7, 'dinheiro', 15.00, '2026-11-06 17:20:00', 'pago');
