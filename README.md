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
