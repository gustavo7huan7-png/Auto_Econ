# Auto Econ

App de controle de veículos e economia, para usar no celular e no computador (mesmo servidor, mesmo cadastro).

## Como rodar

1. Instale o Node.js (versão 18 ou mais nova).
2. Na pasta do projeto, rode:

```
npm install
npm start
```

3. O terminal mostra dois endereços:
   - **No computador:** `http://localhost:3000`
   - **No celular (mesmo Wi-Fi):** `http://192.168.x.x:3000`

Abra o endereço do celular no navegador do telefone. Os dados ficam no arquivo `autoecon.db`, então o que você cadastra no celular aparece no computador e vice-versa.

## Estrutura

- `server.js`: API (cadastro, login, veículos, abastecimentos, dashboard) e servidor do site
- `schema.sql`: tabelas do banco (SQLite)
- `public/`: telas (`index.html` = login, `cadastrar.html`, `veiculos.html`, `detalhes.html`, `dashboard.html`), `css/style.css` e `js/app.js`

## Para usar fora de casa

Para acessar de qualquer lugar (não só no mesmo Wi-Fi), publique o projeto em um serviço que rode Node.js (Render, Railway, Fly.io etc.). Em hospedagens, a variável `PORT` é definida automaticamente.
