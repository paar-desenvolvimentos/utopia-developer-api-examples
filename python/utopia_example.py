"""
Exemplo mínimo de consumo da API Externa de Desenvolvedor do UTOPIA (Python).

Roteiro:
  1. Autentica com a API Key (header Authorization: Bearer).
  2. Descobre as empresas concedidas à chave (GET /companies).
  3. Puxa o histórico OMIE da primeira empresa (com paginação).
  4. Puxa o histórico de pagamentos confirmados (formatos grouped e rows).

A API é read-only. Nada aqui escreve dados.

Uso:
    cp .env.example .env      # preencha UTOPIA_API_KEY e UTOPIA_BASE_URL
    pip install -r requirements.txt
    python utopia_example.py
"""

import os
import sys

import requests
from dotenv import load_dotenv

load_dotenv()

BASE_URL = os.environ.get("UTOPIA_BASE_URL", "").rstrip("/")
API_KEY = os.environ.get("UTOPIA_API_KEY", "")


class UtopiaApiError(Exception):
    """Erro retornado pela API (status HTTP != 2xx)."""


class UtopiaClient:
    """Cliente fino sobre a API Externa do UTOPIA.

    Mantém a API Key no header de toda requisição e traduz erros HTTP
    (401/403/404/422/400/500) numa exceção legível.
    """

    def __init__(self, base_url: str, api_key: str):
        if not base_url or not api_key:
            raise ValueError(
                "Defina UTOPIA_BASE_URL e UTOPIA_API_KEY no .env "
                "(copie o .env.example)."
            )
        self.base_url = base_url.rstrip("/")
        self.session = requests.Session()
        self.session.headers.update(
            {
                "Authorization": f"Bearer {api_key}",
                "Accept": "application/json",
            }
        )

    def _get(self, path: str, params: dict | None = None) -> dict:
        url = f"{self.base_url}{path}"
        resp = self.session.get(url, params=params, timeout=30)

        if not resp.ok:
            # A API usa dois formatos de erro: {"detail": ...} (auth/validação)
            # e {"details": ...} (400/500). Cobrimos ambos.
            try:
                body = resp.json()
            except ValueError:
                body = {"detail": resp.text}
            message = body.get("detail") or body.get("details") or resp.reason
            raise UtopiaApiError(f"HTTP {resp.status_code} em {path}: {message}")

        # Sucesso vem no envelope {"status", "message", "data"}.
        return resp.json().get("data", {})

    # ---- Endpoints -------------------------------------------------------

    def list_companies(self) -> list[dict]:
        """GET /companies — empresas concedidas à chave (não paginado)."""
        data = self._get("/companies")
        return data.get("items", [])

    def list_omie_logs(self, company_id: str, **filters) -> tuple[list[dict], int]:
        """GET /companies/{id}/omie/logs — uma página do histórico OMIE.

        Retorna (items, total). Filtros aceitos: module, status, operation,
        date_from, date_to, search, limit, offset.
        """
        data = self._get(f"/companies/{company_id}/omie/logs", params=filters)
        return data.get("items", []), data.get("total", 0)

    def list_payment_confirmations(
        self, company_id: str, **filters
    ) -> tuple[list[dict], int]:
        """GET /companies/{id}/payment-confirmations — uma página.

        Retorna (items, total). Filtros: view (grouped|rows), type, date_from,
        date_to, beneficiary, status (só com view=rows), limit, offset.
        """
        data = self._get(
            f"/companies/{company_id}/payment-confirmations", params=filters
        )
        return data.get("items", []), data.get("total", 0)

    def iter_all_omie_logs(self, company_id: str, page_size: int = 100, **filters):
        """Gerador que percorre TODAS as páginas do histórico OMIE.

        Demonstra o padrão de paginação: continua enquanto offset < total.
        """
        offset = 0
        while True:
            items, total = self.list_omie_logs(
                company_id, limit=page_size, offset=offset, **filters
            )
            for item in items:
                yield item
            offset += page_size
            if offset >= total or not items:
                break


def brl(value) -> str:
    """Formata um número como moeda BR (só para exibição)."""
    try:
        return f"R$ {float(value):,.2f}".replace(",", "X").replace(".", ",").replace("X", ".")
    except (TypeError, ValueError):
        return str(value)


def main() -> int:
    try:
        client = UtopiaClient(BASE_URL, API_KEY)
    except ValueError as e:
        print(f"[config] {e}")
        return 1

    # 1) Descoberta de empresas ------------------------------------------
    print("== Empresas concedidas à chave ==")
    try:
        companies = client.list_companies()
    except UtopiaApiError as e:
        print(f"Falha ao listar empresas: {e}")
        return 1

    if not companies:
        print("Nenhuma empresa concedida a esta chave. Peça acesso ao administrador.")
        return 0

    for c in companies:
        print(f"  - {c['name']} (id={c['id']}, cnpj={c.get('document_number')})")

    company_id = companies[0]["id"]
    print(f"\nUsando a empresa: {companies[0]['name']} ({company_id})\n")

    # 2) Histórico OMIE (primeira página) --------------------------------
    print("== Histórico OMIE (últimos 5) ==")
    try:
        logs, total = client.list_omie_logs(company_id, limit=5)
        print(f"Total de registros: {total}")
        for log in logs:
            print(
                f"  #{log['id']} {log['operation']} {log['status']} "
                f"-> {log.get('recipient_name')} ({brl(log.get('document_value'))})"
            )
    except UtopiaApiError as e:
        # 403 aqui = a chave não tem o escopo omie_history:read (ou a empresa
        # não tem a feature). É esperado se a chave não recebeu esse escopo.
        print(f"  (indisponível: {e})")

    # 3) Pagamentos confirmados — agrupado por lote ----------------------
    print("\n== Pagamentos confirmados — view=grouped (primeiros 3 lotes) ==")
    try:
        groups, total = client.list_payment_confirmations(
            company_id, view="grouped", limit=3
        )
        print(f"Total de lotes: {total}")
        for g in groups:
            print(
                f"  Lote {g.get('source_snapshot_id')} [{g.get('type')}] "
                f"{g.get('date_from')}..{g.get('date_to')} — "
                f"{g.get('total_items')} beneficiários, {brl(g.get('total_value'))}"
            )
    except UtopiaApiError as e:
        print(f"  (indisponível: {e})")

    # 4) Pagamentos confirmados — flat (1 por beneficiário) --------------
    print("\n== Pagamentos confirmados — view=rows, status=CONFIRMED (primeiros 5) ==")
    try:
        rows, total = client.list_payment_confirmations(
            company_id, view="rows", status="CONFIRMED", limit=5
        )
        print(f"Total de linhas: {total}")
        for r in rows:
            print(
                f"  {r.get('beneficiary_name')} ({r.get('beneficiary_doc')}) "
                f"-> líquido {brl(r.get('net'))} pago em {r.get('payment_date')}"
            )
    except UtopiaApiError as e:
        print(f"  (indisponível: {e})")

    print("\nPronto.")
    return 0


if __name__ == "__main__":
    sys.exit(main())
