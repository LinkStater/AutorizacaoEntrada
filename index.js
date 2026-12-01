const express = require("express");
const cors = require("cors");
const path = require("path");
const sqlite3 = require("sqlite3").verbose();

const app = express();

app.use(cors());
app.use(express.json());
app.use(express.static(path.join(__dirname, "public")));

// CONEXÃO COM SQLITE
const db = new sqlite3.Database("./autorizacoes.db", (err) => {
    if (err) {
        console.error("Erro ao conectar ao banco:", err.message);
    } else {
        console.log("Banco SQLite conectado!");
    }
});

// CRIA A TABELA
db.run(`
    CREATE TABLE IF NOT EXISTS autorizacoes (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        aluno TEXT NOT NULL,
        curso TEXT NOT NULL,
        instrutor TEXT NOT NULL,
        motivo TEXT NOT NULL,
        token TEXT NOT NULL,
        check_autorizacao INTEGER DEFAULT 0,
        data TEXT NOT NULL
    )
`);

// ROTA: PÁGINA DO ALUNO
app.get("/", (req, res) => {
    res.sendFile(path.join(__dirname, "public", "aluno.html"));
});

// ROTA: CADASTRAR AUTORIZAÇÃO
app.post("/api/autorizacoes", (req, res) => {
    const { aluno, curso, instrutor, motivo } = req.body;

    console.log(req.body);

    if (!aluno || !curso || !instrutor || !motivo) {
        return res.status(400).json({
            erro: "Preencha todos os campos.",
        });
    }

    const token = Math.random().toString(36).substring(2, 10).toUpperCase();

    const data = new Date().toLocaleString("pt-BR");

    // SALVA NO BANCO DE DADOS
    db.run(
        `
        INSERT INTO autorizacoes
        (aluno, curso, instrutor, motivo, token, check_autorizacao, data)
        VALUES (?, ?, ?, ?, ?, ?, ?)
    `,
        [aluno, curso, instrutor, motivo, token, 0, data],
        function (err) {
            if (err) {
                console.error("Erro ao salvar:", err.message);

                return res.status(500).json({
                    erro: "Erro ao salvar autorização.",
                });
            }

            console.log("Autorização salva. ID:", this.lastID);

            res.status(201).json({
                token: token,
            });
        },
    );
});

app.get("/porteiro", (req, res) => {
    res.sendFile(path.join(__dirname, "public", "porteiro.html"));
});

// VALIDAR QR CODE
app.post("/api/porteiro/validar", (req, res) => {
    const { token, data } = req.body;

    if (!token || !data) {
        return res.status(400).json({
            erro: "Token ou data não informado.",
        });
    }

    // PROCURA O TOKEN NO BANCO
    db.get(
        "SELECT * FROM autorizacoes WHERE token = ?",
        [token],
        (err, autorizacao) => {
            if (err) {
                return res.status(500).json({
                    erro: "Erro ao consultar banco.",
                });
            }

            if (!autorizacao) {
                return res.status(404).json({
                    erro: "Autorização não encontrada.",
                });
            }

            if (autorizacao.check_autorizacao === 1) {
                return res.status(409).json({
                    erro: "Esta autorização já foi utilizada.",
                });
            }

            // ATUALIZA CHECK E DATA COM O HORÁRIO DO CELULAR
            db.run(
                `UPDATE autorizacoes
                 SET check_autorizacao = 1, data = ?
                 WHERE token = ? AND check_autorizacao = 0`,
                [data, token],
                function (err) {
                    if (err) {
                        return res.status(500).json({
                            erro: "Erro ao atualizar autorização.",
                        });
                    }

                    if (this.changes === 0) {
                        return res.status(409).json({
                            erro: "Esta autorização já foi utilizada.",
                        });
                    }

                    res.json({
                        sucesso: true,
                        autorizacao: {
                            aluno: autorizacao.aluno,
                            curso: autorizacao.curso,
                            instrutor: autorizacao.instrutor,
                            motivo: autorizacao.motivo,
                            token: autorizacao.token,
                            check: true,
                            data: data,
                        },
                    });
                },
            );
        },
    );
});

// INICIA SERVIDOR
app.listen(3000, () => {
    console.log("API rodando na porta 3000");
});
