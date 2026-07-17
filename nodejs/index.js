/**
 * Exemplo mínimo de consumo da API Externa de Desenvolvedor do UTOPIA (Node.js).
 *
 * Roteiro:
 *   1. Autentica com a API Key (header Authorization: Bearer).
 *   2. Descobre as empresas concedidas à chave (GET /companies).
 *   3. Puxa o histórico OMIE da primeira empresa (com paginação).
 *   4. Puxa o histórico de pagamentos confirmados (formatos grouped e rows).
 *
 * A API é read-only. Nada aqui escreve dados.
 * Usa o `fetch` nativo do Node 18+ — sem cliente HTTP externo.
 *
 * Uso:
 *   cp .env.example .env      # preencha UTOPIA_API_KEY e UTOPIA_BASE_URL
 *   npm install
 *   npm start
 */

import "dotenv/config";

const BASE_URL = (process.env.UTOPIA_BASE_URL || "").replace(/\/+$/, "");
const API_KEY = process.env.UTOPIA_API_KEY || "";

/** Erro retornado pela API (status HTTP != 2xx). */
class UtopiaApiError extends Error {}

/**
 * Cliente fino sobre a API Externa do UTOPIA.
 * Mantém a API Key no header de toda requisição e traduz erros HTTP.
 */
class UtopiaClient {
  constructor(baseUrl, apiKey) {
    if (!baseUrl || !apiKey) {
      throw new Error(
        "Defina UTOPIA_BASE_URL e UTOPIA_API_KEY no .env (copie o .env.example)."
      );
    }
    this.baseUrl = baseUrl.replace(/\/+$/, "");
    this.apiKey = apiKey;
  }

  /** GET genérico: monta a URL com query params e devolve o bloco `data`. */
  async #get(path, params = {}) {
    const url = new URL(this.baseUrl + path);
    for (const [key, value] of Object.entries(params)) {
      if (value !== undefined && value !== null) {
        url.searchParams.set(key, value);
      }
    }

    const resp = await fetch(url, {
      headers: {
        Authorization: `Bearer ${this.apiKey}`,
        Accept: "application/json",
      },
    });

    if (!resp.ok) {
      // A API usa dois formatos de erro: {detail: ...} (auth/validação) e
      // {details: ...} (400/500). Cobrimos ambos.
      let body = {};
      try {
        body = await resp.json();
      } catch {
        body = { detail: await resp.text() };
      }
      const message = body.detail || body.details || resp.statusText;
      throw new UtopiaApiError(`HTTP ${resp.status} em ${path}: ${JSON.stringify(message)}`);
    }

    // Sucesso vem no envelope { status, message, data }.
    const json = await resp.json();
    return json.data || {};
  }

  /** GET /companies — empresas concedidas à chave (não paginado). */
  async listCompanies() {
    const data = await this.#get("/companies");
    return data.items || [];
  }

  /** GET /companies/{id}/omie/logs — uma página. Retorna { items, total }. */
  async listOmieLogs(companyId, filters = {}) {
    const data = await this.#get(`/companies/${companyId}/omie/logs`, filters);
    return { items: data.items || [], total: data.total || 0 };
  }

  /** GET /companies/{id}/payment-confirmations — uma página. Retorna { items, total }. */
  async listPaymentConfirmations(companyId, filters = {}) {
    const data = await this.#get(
      `/companies/${companyId}/payment-confirmations`,
      filters
    );
    return { items: data.items || [], total: data.total || 0 };
  }

  /**
   * Percorre TODAS as páginas do histórico OMIE (padrão de paginação:
   * continua enquanto offset < total).
   */
  async fetchAllOmieLogs(companyId, filters = {}, pageSize = 100) {
    const all = [];
    let offset = 0;
    for (;;) {
      const { items, total } = await this.listOmieLogs(companyId, {
        ...filters,
        limit: pageSize,
        offset,
      });
      all.push(...items);
      offset += pageSize;
      if (offset >= total || items.length === 0) break;
    }
    return all;
  }
}

/** Formata um número como moeda BR (só para exibição). */
function brl(value) {
  const n = Number(value);
  if (Number.isNaN(n)) return String(value);
  return n.toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
}

async function main() {
  let client;
  try {
    client = new UtopiaClient(BASE_URL, API_KEY);
  } catch (e) {
    console.error(`[config] ${e.message}`);
    process.exit(1);
  }

  // 1) Descoberta de empresas -------------------------------------------
  console.log("== Empresas concedidas à chave ==");
  let companies;
  try {
    companies = await client.listCompanies();
  } catch (e) {
    console.error(`Falha ao listar empresas: ${e.message}`);
    process.exit(1);
  }

  if (companies.length === 0) {
    console.log("Nenhuma empresa concedida a esta chave. Peça acesso ao administrador.");
    return;
  }

  for (const c of companies) {
    console.log(`  - ${c.name} (id=${c.id}, cnpj=${c.document_number})`);
  }

  const companyId = companies[0].id;
  console.log(`\nUsando a empresa: ${companies[0].name} (${companyId})\n`);

  // 2) Histórico OMIE (primeira página) ---------------------------------
  console.log("== Histórico OMIE (últimos 5) ==");
  try {
    const { items, total } = await client.listOmieLogs(companyId, { limit: 5 });
    console.log(`Total de registros: ${total}`);
    for (const log of items) {
      console.log(
        `  #${log.id} ${log.operation} ${log.status} ` +
          `-> ${log.recipient_name} (${brl(log.document_value)})`
      );
    }
  } catch (e) {
    // 403 aqui = a chave não tem o escopo omie_history:read (ou a empresa não
    // tem a feature). Esperado se a chave não recebeu esse escopo.
    console.log(`  (indisponível: ${e.message})`);
  }

  // 3) Pagamentos confirmados — agrupado por lote -----------------------
  console.log("\n== Pagamentos confirmados — view=grouped (primeiros 3 lotes) ==");
  try {
    const { items, total } = await client.listPaymentConfirmations(companyId, {
      view: "grouped",
      limit: 3,
    });
    console.log(`Total de lotes: ${total}`);
    for (const g of items) {
      console.log(
        `  Lote ${g.source_snapshot_id} [${g.type}] ` +
          `${g.date_from}..${g.date_to} — ${g.total_items} beneficiários, ${brl(g.total_value)}`
      );
    }
  } catch (e) {
    console.log(`  (indisponível: ${e.message})`);
  }

  // 4) Pagamentos confirmados — flat (1 por beneficiário) ---------------
  console.log("\n== Pagamentos confirmados — view=rows, status=CONFIRMED (primeiros 5) ==");
  try {
    const { items, total } = await client.listPaymentConfirmations(companyId, {
      view: "rows",
      status: "CONFIRMED",
      limit: 5,
    });
    console.log(`Total de linhas: ${total}`);
    for (const r of items) {
      console.log(
        `  ${r.beneficiary_name} (${r.beneficiary_doc}) ` +
          `-> líquido ${brl(r.net)} pago em ${r.payment_date}`
      );
    }
  } catch (e) {
    console.log(`  (indisponível: ${e.message})`);
  }

  console.log("\nPronto.");
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
