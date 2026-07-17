# Utopia Developer API — Exemplos de uso

Exemplos mínimos de como consumir a **API Externa de Desenvolvedor do UTOPIA** em
**Python** e **Node.js**. A API é REST, **read-only** e autenticada por **API Key**.

> Cada exemplo faz o mesmo roteiro: autentica com a chave, descobre as empresas
> concedidas (`GET /companies`), e então puxa o **histórico OMIE** e o
> **histórico de pagamentos confirmados** de uma empresa — incluindo paginação.

> ⚠️ **Dados fictícios:** todos os valores concretos neste repositório — URLs,
> nomes de empresas, CNPJs, IDs e cifras — são **ilustrativos**. A Base URL e a
> API Key reais do seu ambiente são fornecidas pelo administrador do UTOPIA
> (veja a seção 2).

| Linguagem | Pasta | Dependências |
|-----------|-------|--------------|
| Python 3.9+ | [`python/`](./python) | `requests`, `python-dotenv` |
| Node.js 18+ | [`nodejs/`](./nodejs) | `dotenv` (usa `fetch` nativo) |

---

## 1. O que você precisa

1. Uma **API Key** no formato `paar_live_...`, emitida por um administrador do
   UTOPIA (Configurações → aba **"Chaves de API"**). A chave é exibida **uma única
   vez** na criação — guarde em local seguro.
2. A **Base URL** do ambiente (fornecida junto com a chave).

Cada chave concede acesso a **empresas** e **escopos** específicos:

| Escopo | Recurso liberado |
|--------|------------------|
| `omie_history:read` | Histórico de integrações OMIE |
| `payment_history:read` | Histórico de pagamentos confirmados |

> O endpoint de descoberta `GET /companies` **não** exige escopo — funciona com
> qualquer chave válida.

---

## 2. Base URL

A Base URL do seu ambiente é **fornecida pelo administrador junto com a API
Key** — ela **não** é publicada neste repositório. Em toda a documentação e nos
`.env.example` usamos uma URL **fictícia** no lugar:

```
https://utopia.example.com/api/external/v1
```

Ao preencher o seu `.env`, substitua pela URL real que você recebeu.

Documentação interativa (Swagger): **`<base URL>/docs`**
Especificação OpenAPI: **`<base URL>/openapi.json`**

---

## 3. Autenticação

Envie a chave no header `Authorization` em **toda** requisição:

```
Authorization: Bearer paar_live_...
```

Teste rápido com `curl`:

```bash
curl -H "Authorization: Bearer paar_live_SEU_TOKEN" \
  "https://utopia.example.com/api/external/v1/companies"
```

---

## 4. Endpoints usados nos exemplos

### `GET /companies` — descoberta de empresas
Sempre disponível (só exige chave válida). Lista as empresas concedidas à chave,
com o `id` usado nos demais paths. Não paginado.

### `GET /companies/{company_id}/omie/logs` — histórico OMIE
Escopo `omie_history:read`. Filtros: `module`, `status`, `operation`,
`date_from`, `date_to`, `search`, `limit`, `offset`.

### `GET /companies/{company_id}/payment-confirmations` — pagamentos confirmados
Escopo `payment_history:read`. Dois formatos via `view`:
- `view=grouped` (padrão) — 1 item por **lote**, com beneficiários aninhados.
- `view=rows` — 1 item por **beneficiário** (flat, ideal para ETL).

Filtros: `view`, `type`, `date_from`, `date_to`, `beneficiary`, `status`
(⚠ `status` só é aceito com `view=rows`), `limit`, `offset`.

---

## 5. Convenções da API

### Envelope de resposta
Toda resposta de sucesso vem embrulhada:

```json
{ "status": 200, "message": "Success", "data": { ... } }
```

Listas usam `data = { "items": [...], "total": N, "limit": N, "offset": N }`,
onde `total` é a contagem **antes** da paginação. (`GET /companies` não pagina:
`data = { "items", "total" }`.)

### Paginação
`limit` (padrão 100, máx. 500) e `offset`. Há mais páginas enquanto
`offset + limit < total`.

### Datas
Filtros usam `YYYY-MM-DD`; timestamps de resposta são ISO-8601.

### Erros

| HTTP | Significado | Corpo |
|------|-------------|-------|
| 401 | Chave ausente, inválida, expirada ou revogada | `{"detail": "..."}` |
| 403 | Chave sem o escopo, ou empresa sem a funcionalidade | `{"detail": "..."}` |
| 404 | Empresa não concedida à chave | `{"detail": "..."}` |
| 422 | Parâmetro inválido (enum/data malformada) | `{"detail": [...]}` |
| 400 | Combinação inválida de parâmetros | `{"status", "error": true, "details"}` |
| 500 | Erro interno | `{"status", "error": true, "details"}` |

---

## 6. Rodando os exemplos

Cada pasta tem seu próprio `README.md` com os passos. Em resumo:

**Python**
```bash
cd python
cp .env.example .env      # edite com sua chave e base URL
pip install -r requirements.txt
python utopia_example.py
```

**Node.js**
```bash
cd nodejs
cp .env.example .env      # edite com sua chave e base URL
npm install
npm start
```

---

## 7. Segurança

- **Nunca** faça commit da sua API Key. O `.env` está no `.gitignore`; versione
  apenas o `.env.example`.
- Em produção, injete a chave via variável de ambiente / secret manager.
- Se a chave vazar, peça a um administrador para **revogá-la** e gerar outra.
