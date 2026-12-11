const express = require('express');
const Database = require('better-sqlite3');
const crypto = require('crypto');
const fs = require('fs');
const os = require('os');
const path = require('path');

const dbPath = process.env.DB_PATH || path.join(__dirname, 'autoecon.db');
fs.mkdirSync(path.dirname(dbPath), { recursive: true });
const db = new Database(dbPath);
db.pragma('foreign_keys = ON');
db.exec(fs.readFileSync(path.join(__dirname, 'schema.sql'), 'utf8'));

const app = express();
app.use(express.json());
app.use(express.static(path.join(__dirname, 'public')));

/* ---------- utilidades ---------- */
const hashSenha = (senha, salt) => crypto.scryptSync(senha, salt, 64).toString('hex');

function consumoMedio(abastecimentos) {
  // km/l entre o primeiro e o último abastecimento (o primeiro só marca o ponto de partida)
  if (abastecimentos.length < 2) return null;
  const ordenados = [...abastecimentos].sort((a, b) => a.km - b.km);
  const kmRodados = ordenados[ordenados.length - 1].km - ordenados[0].km;
  const litros = ordenados.slice(1).reduce((s, a) => s + a.litros, 0);
  return litros > 0 && kmRodados > 0 ? +(kmRodados / litros).toFixed(2) : null;
}

function resumoVeiculo(v) {
  const abs = db.prepare('SELECT * FROM abastecimentos WHERE veiculo_id = ?').all(v.id);
  const gasto = abs.reduce((s, a) => s + a.valor, 0);
  const litros = abs.reduce((s, a) => s + a.litros, 0);
  return {
    ...v,
    total_gasto: +gasto.toFixed(2),
    total_litros: +litros.toFixed(2),
    consumo_medio: consumoMedio(abs),
    abastecimentos: abs.length,
  };
}

function auth(req, res, next) {
  const token = (req.headers.authorization || '').replace('Bearer ', '');
  const row = db.prepare('SELECT usuario_id FROM sessoes WHERE token = ?').get(token);
  if (!row) return res.status(401).json({ erro: 'Sessão expirada. Entre novamente.' });
  req.usuarioId = row.usuario_id;
  next();
}

function criarSessao(usuarioId) {
  const token = crypto.randomBytes(32).toString('hex');
  db.prepare('INSERT INTO sessoes (token, usuario_id) VALUES (?, ?)').run(token, usuarioId);
  return token;
}

const meuVeiculo = (id, usuarioId) =>
  db.prepare('SELECT * FROM veiculos WHERE id = ? AND usuario_id = ?').get(id, usuarioId);

/* ---------- autenticação ---------- */
app.post('/api/cadastro', (req, res) => {
  const { nome, senha } = req.body || {};
  const email = String((req.body || {}).email || '').trim();
  if (!nome || !email || !senha) return res.status(400).json({ erro: 'Preencha nome, e-mail e senha.' });
  if (senha.length < 6) return res.status(400).json({ erro: 'A senha precisa ter ao menos 6 caracteres.' });
  if (!/^\S+@\S+\.\S+$/.test(email)) return res.status(400).json({ erro: 'E-mail inválido.' });

  const existe = db.prepare('SELECT id FROM usuarios WHERE email = ?').get(email.toLowerCase());
  if (existe) return res.status(409).json({ erro: 'Já existe uma conta com este e-mail.' });

  const salt = crypto.randomBytes(16).toString('hex');
  const info = db
    .prepare('INSERT INTO usuarios (nome, email, salt, senha_hash) VALUES (?, ?, ?, ?)')
    .run(nome.trim(), email.toLowerCase().trim(), salt, hashSenha(senha, salt));
  res.status(201).json({ token: criarSessao(info.lastInsertRowid), nome: nome.trim() });
});

app.post('/api/login', (req, res) => {
  const { email, senha } = req.body || {};
  if (!email || !senha) return res.status(400).json({ erro: 'Informe e-mail e senha.' });

  // aceita e-mail ou nome (nome fantasia)
  const user = db
    .prepare('SELECT * FROM usuarios WHERE email = ? OR nome = ?')
    .get(email.toLowerCase().trim(), email.trim());
  const invalido = () => res.status(401).json({ erro: 'E-mail/nome ou senha incorretos.' });
  if (!user) return invalido();

  const calculado = Buffer.from(hashSenha(senha, user.salt), 'hex');
  const salvo = Buffer.from(user.senha_hash, 'hex');
  if (calculado.length !== salvo.length || !crypto.timingSafeEqual(calculado, salvo)) return invalido();

  res.json({ token: criarSessao(user.id), nome: user.nome });
});

app.post('/api/logout', auth, (req, res) => {
  const token = (req.headers.authorization || '').replace('Bearer ', '');
  db.prepare('DELETE FROM sessoes WHERE token = ?').run(token);
  res.json({ ok: true });
});

app.get('/api/me', auth, (req, res) => {
  res.json(db.prepare('SELECT id, nome, email FROM usuarios WHERE id = ?').get(req.usuarioId));
});

/* ---------- veículos ---------- */
app.get('/api/veiculos', auth, (req, res) => {
  const lista = db.prepare('SELECT * FROM veiculos WHERE usuario_id = ? ORDER BY id DESC').all(req.usuarioId);
  res.json(lista.map(resumoVeiculo));
});

app.post('/api/veiculos', auth, (req, res) => {
  const { placa, marca, modelo, ano, combustivel, km_atual } = req.body || {};
  if (!placa || !marca || !modelo) return res.status(400).json({ erro: 'Informe placa, marca e modelo.' });
  const info = db
    .prepare('INSERT INTO veiculos (usuario_id, placa, marca, modelo, ano, combustivel, km_atual) VALUES (?, ?, ?, ?, ?, ?, ?)')
    .run(req.usuarioId, placa.toUpperCase().trim(), marca.trim(), modelo.trim(), ano || null, combustivel || 'Flex', km_atual || 0);
  res.status(201).json(resumoVeiculo(db.prepare('SELECT * FROM veiculos WHERE id = ?').get(info.lastInsertRowid)));
});

app.get('/api/veiculos/:id', auth, (req, res) => {
  const v = meuVeiculo(req.params.id, req.usuarioId);
  if (!v) return res.status(404).json({ erro: 'Veículo não encontrado.' });
  const abastecimentos = db.prepare('SELECT * FROM abastecimentos WHERE veiculo_id = ? ORDER BY data DESC, id DESC').all(v.id);
  const manutencoes = db.prepare('SELECT * FROM manutencoes WHERE veiculo_id = ? ORDER BY data DESC, id DESC').all(v.id);
  res.json({ ...resumoVeiculo(v), lista_abastecimentos: abastecimentos, lista_manutencoes: manutencoes });
});

app.delete('/api/veiculos/:id', auth, (req, res) => {
  const v = meuVeiculo(req.params.id, req.usuarioId);
  if (!v) return res.status(404).json({ erro: 'Veículo não encontrado.' });
  db.prepare('DELETE FROM veiculos WHERE id = ?').run(v.id);
  res.json({ ok: true });
});

/* ---------- abastecimentos ---------- */
app.post('/api/veiculos/:id/abastecimentos', auth, (req, res) => {
  const v = meuVeiculo(req.params.id, req.usuarioId);
  if (!v) return res.status(404).json({ erro: 'Veículo não encontrado.' });
  const { data, litros, valor, km } = req.body || {};
  if (!data || !(litros > 0) || !(valor > 0) || !(km >= 0))
    return res.status(400).json({ erro: 'Informe data, litros, valor e km válidos.' });
  db.prepare('INSERT INTO abastecimentos (veiculo_id, data, litros, valor, km) VALUES (?, ?, ?, ?, ?)')
    .run(v.id, data, litros, valor, km);
  if (km > v.km_atual) db.prepare('UPDATE veiculos SET km_atual = ? WHERE id = ?').run(km, v.id);
  res.status(201).json({ ok: true });
});

app.delete('/api/abastecimentos/:id', auth, (req, res) => {
  const r = db
    .prepare(`DELETE FROM abastecimentos WHERE id = ? AND veiculo_id IN (SELECT id FROM veiculos WHERE usuario_id = ?)`)
    .run(req.params.id, req.usuarioId);
  if (!r.changes) return res.status(404).json({ erro: 'Abastecimento não encontrado.' });
  res.json({ ok: true });
});

/* ---------- manutenções ---------- */
const TIPOS_MANUTENCAO = [
  'Troca de óleo',
  'Troca de pastilha de freio dianteira',
  'Troca de lona de freio traseira',
  'Troca de pneu',
];

app.post('/api/veiculos/:id/manutencoes', auth, (req, res) => {
  const v = meuVeiculo(req.params.id, req.usuarioId);
  if (!v) return res.status(404).json({ erro: 'Veículo não encontrado.' });
  const { tipo, data, valor, observacao } = req.body || {};
  if (!TIPOS_MANUTENCAO.includes(tipo)) return res.status(400).json({ erro: 'Escolha um tipo de manutenção válido.' });
  if (!data || !/^\d{4}-\d{2}-\d{2}$/.test(data) || !(valor >= 0))
    return res.status(400).json({ erro: 'Informe data e valor válidos.' });
  db.prepare('INSERT INTO manutencoes (veiculo_id, tipo, data, valor, observacao) VALUES (?, ?, ?, ?, ?)')
    .run(v.id, tipo, data, valor, String(observacao || '').trim().slice(0, 500));
  res.status(201).json({ ok: true });
});

app.delete('/api/manutencoes/:id', auth, (req, res) => {
  const r = db
    .prepare(`DELETE FROM manutencoes WHERE id = ? AND veiculo_id IN (SELECT id FROM veiculos WHERE usuario_id = ?)`)
    .run(req.params.id, req.usuarioId);
  if (!r.changes) return res.status(404).json({ erro: 'Manutenção não encontrada.' });
  res.json({ ok: true });
});

/* ---------- dashboard ---------- */
app.get('/api/dashboard', auth, (req, res) => {
  const veiculos = db.prepare('SELECT * FROM veiculos WHERE usuario_id = ?').all(req.usuarioId).map(resumoVeiculo);
  const recentes = db
    .prepare(`SELECT a.*, v.modelo, v.placa FROM abastecimentos a
              JOIN veiculos v ON v.id = a.veiculo_id
              WHERE v.usuario_id = ? ORDER BY a.data DESC, a.id DESC LIMIT 5`)
    .all(req.usuarioId);
  const mensal = db
    .prepare(`SELECT substr(a.data, 1, 7) AS mes, SUM(a.valor) AS total FROM abastecimentos a
              JOIN veiculos v ON v.id = a.veiculo_id
              WHERE v.usuario_id = ? GROUP BY mes ORDER BY mes DESC LIMIT 6`)
    .all(req.usuarioId)
    .reverse();
  const consumos = veiculos.map((v) => v.consumo_medio).filter(Boolean);
  res.json({
    total_veiculos: veiculos.length,
    total_gasto: +veiculos.reduce((s, v) => s + v.total_gasto, 0).toFixed(2),
    total_litros: +veiculos.reduce((s, v) => s + v.total_litros, 0).toFixed(2),
    consumo_medio: consumos.length ? +(consumos.reduce((s, c) => s + c, 0) / consumos.length).toFixed(2) : null,
    por_veiculo: veiculos.map((v) => ({ id: v.id, modelo: v.modelo, placa: v.placa, total_gasto: v.total_gasto, consumo_medio: v.consumo_medio })),
    recentes,
    mensal,
  });
});

/* ---------- erros ---------- */
app.use('/api', (req, res) => res.status(404).json({ erro: 'Rota não encontrada.' }));
app.use((err, req, res, next) => {
  if (err && err.type === 'entity.parse.failed') return res.status(400).json({ erro: 'Requisição inválida.' });
  console.error(err);
  res.status(500).json({ erro: 'Erro interno do servidor.' });
});

/* ---------- início ---------- */
const PORT = process.env.PORT || 3000;
app.listen(PORT, '0.0.0.0', () => {
  console.log(`\nAuto Econ rodando!`);
  console.log(`  No computador:  http://localhost:${PORT}`);
  for (const lista of Object.values(os.networkInterfaces())) {
    for (const i of lista || []) {
      if (i.family === 'IPv4' && !i.internal) console.log(`  No celular (mesmo Wi-Fi):  http://${i.address}:${PORT}`);
    }
  }
  console.log('');
});
