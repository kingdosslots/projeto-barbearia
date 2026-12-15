# Projeto Final – CRUD Sistema de Barbearia

**Curso:** Análise e Desenvolvimento de Sistemas / Engenharia de Software  
**Disciplina:** Modelagem e Banco de Dados  
**Nome do Banco:** `barbearia_db`  
**Tabela Principal do CRUD:** `Agendamento` (relacionada com `Cliente`, `Funcionario`, `Servico` e referenciada por `Pagamento`)  

## Integrantes do Grupo
- Ian Alves dos Anjos
- richarlisson 
- arthur
- yuri

---

## Como preparar o ambiente

1. Execute o script `banco.sql` no MySQL para criar o banco `barbearia_db` e inserir os registros de teste.
2. No terminal, dentro da pasta do projeto, instale a dependência:
   ```bash
   npm install
   ```
3. Verifique se o usuário (`root`) e a senha (`admin`) nos arquivos `.js` correspondem ao seu servidor MySQL local.

## Comandos de Execução (Ordem da Apresentação)

| Arquivo | Operação | Comando de Exemplo |
| :--- | :--- | :--- |
| `listar.js` | Read (Todos com JOIN) | `node listar.js` |
| `inserir.js` | Create | `node inserir.js 1 2 3 "2026-11-15 14:30:00" "Corte para formatura"` |
| `buscar.js` | Read (Por ID) | `node buscar.js 13` |
| `atualizar.js` | Update | `node atualizar.js 13 realizado` |
| `excluir.js` | Delete | `node excluir.js 13` |

## Testes de Tratamento de Erros (Requisito Obrigatório)

- **Inserir com chave estrangeira inexistente (`ER_NO_REFERENCED_ROW_2`):**
  ```bash
  node inserir.js 999 1 1 "2026-11-20 10:00:00"
  ```
- **Excluir registro que é usado na tabela Pagamento (`ER_ROW_IS_REFERENCED_2`):**
  ```bash
  node excluir.js 1
  ```
- **Buscar, atualizar ou excluir um ID que não existe (`affectedRows === 0`):**
  ```bash
  node buscar.js 999
  node atualizar.js 999 cancelado
  node excluir.js 999
  ```
- **Falta de argumentos no terminal (Mensagem de uso):**
  ```bash
  node inserir.js
  ```

---

## Site Completo e API REST (Express + MySQL)

Além dos scripts de terminal acima, o projeto inclui um servidor HTTP em Node.js (`server.js`) que expõe uma API REST e serve o site público e o painel administrativo.

### Como iniciar o servidor Web + API

1. Certifique-se de que o servidor MySQL/MariaDB está ativo na porta `3306` com o banco `barbearia_db` criado (`banco.sql`).
2. Na pasta do projeto, execute:
   ```bash
   npm start
   ```
3. Acesse no navegador:
   - **Site Público (Vitrine e acesso):** `http://localhost:3000`
   - **Tela de Login (Cliente ou Barbeiro/Admin):** `http://localhost:3000/login.html`
   - **Tela de Cadastro (Criar Conta Cliente ou Barbeiro):** `http://localhost:3000/cadastro.html`
   - **Portal do Cliente (Escolher serviço, barbeiro, data e horário):** `http://localhost:3000/cliente.html`
     - Cliente demo: `joao@email.com` / `123456`
   - **Painel Administrativo / Barbeiro (CRUD completo):** `http://localhost:3000/admin.html`
     - Admin padrão (`banco.sql`): `admin@barbearia.com` / `123456`
     - Barbeiro padrão (`banco.sql`): `carlos@barbearia.com` / `123456`

### Endpoints da API

| Rota | Acesso | Descrição |
| :--- | :--- | :--- |
| `GET /api/health` | Público | Verifica conexão com o banco `barbearia_db` |
| `POST /api/auth/register` | Público | Cria conta de `cliente` ou `barbeiro` |
| `POST /api/auth/login` | Público | Autentica usuário (`cliente` ou `barbeiro`) e retorna token Bearer |
| `GET /api/auth/me` | Autenticado | Retorna dados do usuário logado |
| `POST /api/auth/logout` | Autenticado | Encerra a sessão atual |
| `GET /api/agendamentos/horarios-ocupados` | Público | Lista horários já reservados para barbeiro/data |
| `GET /api/cliente/agendamentos` / `POST` / `PATCH /:id/cancelar` | Cliente | Portal do cliente (marcar, listar e cancelar) |
| `GET / PUT /api/cliente/perfil` | Cliente | Consulta e atualiza dados do cliente |
| `GET /api/dashboard` | Barbeiro / Admin | KPIs e próximos agendamentos |
| `GET /api/servicos` / `GET /api/servicos/:id` | Público | Lista ou busca serviços |
| `POST / PUT / DELETE /api/servicos` | Barbeiro / Admin | Cria, edita ou exclui serviços |
| `GET /api/produtos` / `GET /api/produtos/:id` | Público | Lista ou busca produtos (filtro `?categoria=`) |
| `POST / PUT / DELETE /api/produtos` | Barbeiro / Admin | Cria, edita ou exclui produtos |
| `GET /api/funcionarios` | Público | Lista barbeiros (sem expor senhas) |
| `POST / PUT / DELETE /api/funcionarios` | Admin | Cadastra, edita ou exclui barbeiro e usuário |
| `POST /api/agendamentos/publico` | Público | Cria cliente (se novo) e agendamento rápido |
| `GET / POST / PUT / PATCH / DELETE /api/agendamentos` | Barbeiro / Admin | CRUD completo de agendamentos com JOIN |
| `GET / POST / PUT / DELETE /api/clientes` | Barbeiro / Admin | CRUD completo de clientes |
| `GET / POST / PUT / DELETE /api/pagamentos` | Barbeiro / Admin | CRUD completo de pagamentos |

