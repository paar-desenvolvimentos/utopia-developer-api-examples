# Exemplo Python — Utopia Developer API

Cliente de exemplo em Python puro (`requests`) que autentica, descobre empresas e
puxa os históricos OMIE e de pagamentos.

## Pré-requisitos
- Python 3.9+
- Uma API Key (`paar_live_...`) e a Base URL do ambiente.

## Passos

```bash
# 1. copie o template de env e preencha
cp .env.example .env
#    edite .env: UTOPIA_API_KEY e UTOPIA_BASE_URL

# 2. (opcional) crie um virtualenv
python -m venv .venv
source .venv/bin/activate        # Windows: .venv\Scripts\activate

# 3. instale as dependências
pip install -r requirements.txt

# 4. rode
python utopia_example.py
```

## O que o script faz
1. Lê a chave e a base URL do `.env`.
2. `GET /companies` — lista as empresas concedidas e escolhe a primeira.
3. `GET /companies/{id}/omie/logs` — imprime os últimos registros OMIE.
4. `GET /companies/{id}/payment-confirmations` — nos dois formatos (`grouped` e `rows`).

## Destaques do código
- **`UtopiaClient`** — mantém o header `Authorization: Bearer` em toda requisição
  via `requests.Session`.
- **Tratamento de erro** — traduz respostas HTTP (401/403/404/422/400/500) numa
  exceção `UtopiaApiError` com a mensagem da API. Se a chave não tiver um escopo,
  o recurso correspondente aparece como "(indisponível: ...)" em vez de derrubar
  o programa.
- **`iter_all_omie_logs`** — gerador que mostra o padrão de paginação (continua
  enquanto `offset < total`).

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
