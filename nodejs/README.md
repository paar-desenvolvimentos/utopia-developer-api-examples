# Exemplo Node.js — Utopia Developer API

Cliente de exemplo em Node.js puro (`fetch` nativo) que autentica, descobre
empresas e puxa os históricos OMIE e de pagamentos.

## Pré-requisitos
- Node.js **18+** (usa o `fetch` nativo — sem axios/node-fetch).
- Uma API Key (`paar_live_...`) e a Base URL do ambiente.

## Passos

```bash
# 1. copie o template de env e preencha
cp .env.example .env
#    edite .env: UTOPIA_API_KEY e UTOPIA_BASE_URL

# 2. instale as dependências (só dotenv)
npm install

# 3. rode
npm start
```

## O que o script faz
1. Lê a chave e a base URL do `.env` (via `dotenv`).
2. `GET /companies` — lista as empresas concedidas e escolhe a primeira.
3. `GET /companies/{id}/omie/logs` — imprime os últimos registros OMIE.
4. `GET /companies/{id}/payment-confirmations` — nos dois formatos (`grouped` e `rows`).

## Destaques do código
- **`UtopiaClient`** — adiciona o header `Authorization: Bearer` em toda
  requisição e monta os query params com `URLSearchParams`.
- **Tratamento de erro** — traduz respostas HTTP (401/403/404/422/400/500) numa
  `UtopiaApiError`. Se a chave não tiver um escopo, o recurso aparece como
  "(indisponível: ...)" em vez de derrubar o programa.
- **`fetchAllOmieLogs`** — mostra o padrão de paginação (continua enquanto
  `offset < total`).
- **ES Modules** — `"type": "module"` no `package.json`; usa `import`.

## Saída esperada (exemplo — dados fictícios)
```
== Empresas concedidas à chave ==
  - Turismo Exemplo LTDA (id=a1b2..., cnpj=12345678000199)

Usando a empresa: Turismo Exemplo LTDA (a1b2...)

== Histórico OMIE (últimos 5) ==
Total de registros: 137
  #123 LAUNCH sent -> TRANSPORTES SILVA LTDA (R$ 1.530,50)
  ...
```
