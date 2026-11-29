-- ============================================================================
-- Tópico 8 - BANCO TRAVADO: um usuário só para o site, com o mínimo de poder.
--
-- Por que? Se o site usa o "root" e alguém conseguir uma brecha, essa pessoa
-- manda no MySQL inteiro (apaga outros bancos, lê arquivos do servidor, cria
-- usuários...). Com este usuário, o estrago máximo fica só dentro do banco "projetos".
--
-- COMO USAR (uma vez só, entrando no MySQL como root/administrador):
--   1) Troque  TROQUE_ESTA_SENHA  por uma senha longa e aleatória (e guarde no .env / painel da hospedagem).
--   2) O nome do banco abaixo (projetos) precisa ser IGUAL ao DB_NAME do seu .env (maiúsculas/minúsculas contam no Linux).
--      Se o banco estiver na MESMA máquina do site, deixe 'localhost'.
--      Se estiver na nuvem, troque 'localhost' por '%' (ou pelo IP do servidor do site, se a hospedagem informar).
--   3) Rode este arquivo. Depois, no .env:  DB_USER=ideiafutura_app   DB_PASSWORD=<a senha>
--   4) Teste:  npm run banco:verificar
-- ============================================================================

CREATE USER IF NOT EXISTS 'ideiafutura_app'@'localhost' IDENTIFIED BY 'TROQUE_ESTA_SENHA';

-- Se o usuário já existia, garante que começa do zero (sem sobras de permissões antigas).
REVOKE ALL PRIVILEGES, GRANT OPTION FROM 'ideiafutura_app'@'localhost';

-- Dia a dia do site: ler, inserir, alterar e apagar linhas. SÓ no banco "projetos".
GRANT SELECT, INSERT, UPDATE, DELETE ON projetos.* TO 'ideiafutura_app'@'localhost';

-- Necessário SÓ enquanto o site cria/ajusta tabelas sozinho ao iniciar (DB_MIGRACAO_AUTOMATICA).
-- Quando o banco estiver pronto, use DB_MIGRACAO_AUTOMATICA=false no .env e rode o bloco
-- "DEPOIS QUE O BANCO ESTIVER PRONTO" abaixo.
GRANT CREATE, ALTER, INDEX, REFERENCES ON projetos.* TO 'ideiafutura_app'@'localhost';

-- Limita quantas conexões simultâneas esse usuário pode abrir (protege o MySQL de sobrecarga).
ALTER USER 'ideiafutura_app'@'localhost' WITH MAX_USER_CONNECTIONS 20;

-- Se o seu banco na nuvem exigir conexão criptografada, descomente:
-- ALTER USER 'ideiafutura_app'@'localhost' REQUIRE SSL;

FLUSH PRIVILEGES;

-- ----------------------------------------------------------------------------
-- DEPOIS QUE O BANCO ESTIVER PRONTO (tabelas criadas), deixe o usuário ainda mais travado:
--   REVOKE CREATE, ALTER, INDEX, REFERENCES ON projetos.* FROM 'ideiafutura_app'@'localhost';
--   FLUSH PRIVILEGES;
-- e coloque DB_MIGRACAO_AUTOMATICA=false no .env.
-- Quando uma atualização futura precisar mudar tabelas, devolva essas 4 permissões, rode o site
-- uma vez, e tire de novo.
--
-- NUNCA dê a este usuário: ALL PRIVILEGES, DROP, FILE, SUPER, PROCESS, GRANT OPTION,
-- CREATE USER, nem permissão em "*.*" (todos os bancos).
-- ----------------------------------------------------------------------------
