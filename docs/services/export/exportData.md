# Especificação de Exportação dos Dados Extraídos

Este documento descreve o contrato e a operação da funcionalidade de exportação dos dados extraídos a partir de PDFs (endpoint backend e integração frontend).

## Objetivo

Permitir ao usuário baixar os dados extraídos em dois formatos organizados: PDF (`.pdf`) e DOCX (`.docx`).

## Endpoint

- URL: `POST /export-extraction/`
- Autenticação: sim — depende de `get_current_user` (Bearer JWT).
- Query parameter: `format` — aceita `pdf` ou `docs`.
	- `format=pdf` → retorna `application/pdf` (arquivo `extraction.pdf`).
	- `format=docs` → retorna `application/vnd.openxmlformats-officedocument.wordprocessingml.document` (arquivo `extraction.docx`).

### Comportamento

- O endpoint recebe um JSON no corpo da requisição com a estrutura de extração (mesma saída de `/upload-pdf/`).
- Gera um arquivo em memória e retorna como `StreamingResponse` com cabeçalho `Content-Disposition: attachment; filename=extraction.<ext>`.

## Payload esperado (exemplo)

```json
{
	"filename": "amostra.pdf",
	"page_count": 3,
	"bounding_boxes": { /* ... */ },
	"pages": [
		{
			"page_number": 1,
			"areas": {
				"codigo": { "text": "...", "has_content": true, "used_fallback": false },
				"titulo": { "text": "...", "has_content": true, "used_fallback": false },
				"quantidade_metragem": { "text": "...", "has_content": true, "used_fallback": true }
			}
		}
	]
}
```

## Implementação Backend (observações)

- Local atual: `BACKEND/services/export_service.py` com duas funções principais:
	- `export_to_pdf(data: dict) -> bytes` — gera PDF simples usando `reportlab`.
	- `export_to_docx(data: dict) -> bytes` — gera `.docx` usando `python-docx`.
- Dependências necessárias (já adicionadas ao `requirements.txt`): `reportlab`, `python-docx`.

## Implementação Frontend (observações)

- Componente: `TwoInOneButton.tsx` (frontend)
	- Recebe `data` (objeto de extração) e `filename` opcional.
	- Faz `POST /export-extraction/?format=pdf` ou `...?format=docs` com o JSON e `responseType: 'blob'`.
	- Cria `Blob` e usa `URL.createObjectURL` para forçar o download no cliente.

## Exemplos de uso

1) Gerar PDF via curl (salvar em `extraction.pdf`):

```powershell
curl -X POST "http://localhost:8000/export-extraction/?format=pdf" \
	-H "Authorization: Bearer <TOKEN>" \
	-H "Content-Type: application/json" \
	-d @extraction.json --output extraction.pdf
```

2) Gerar DOCX via curl (salvar em `extraction.docx`):

```powershell
curl -X POST "http://localhost:8000/export-extraction/?format=docs" \
	-H "Authorization: Bearer <TOKEN>" \
	-H "Content-Type: application/json" \
	-d @extraction.json --output extraction.docx
```

## Boas práticas e recomendações

- Template: crie templates de documento (PDF e DOCX) se desejar um visual padronizado (logo, cores, tabelas). Armazenar templates em `BACKEND/templates/` facilita editar e versionar.
- Tamanho: se o JSON for muito grande, considere compressão (gzip) ou upload do JSON para um storage temporário e passar apenas um ID para o endpoint de exportação.
- Processamento pesado: para grandes volumes, mova a geração de arquivo para um worker assíncrono e implemente endpoints para checar status e baixar o arquivo final.
- Formatos adicionais: CSV / XLSX — úteis para integração com planilhas. Faço implementação com `openpyxl` se desejar.

## Testes recomendados

- Unit tests para `export_to_pdf` e `export_to_docx` que validem:
	- Recebem um payload de exemplo e retornam bytes não vazios.
	- Para DOCX: validar que o arquivo pode ser aberto por `python-docx` sem erro.
- Testes end-to-end: enviar PDF via `/upload-pdf/` e em seguida enviar o JSON gerado para `/export-extraction/` e verificar o download.

## Próximos passos possíveis

- Adicionar templates prontos com logo e tabela formatada.
- Adicionar export para XLSX.
- Implementar background jobs para geração de arquivos grandes.

---

Se quiser, eu gero os testes unitários e um pequeno script de verificação que faz upload de um PDF de amostra, chama `/upload-pdf/` e em seguida `/export-extraction/` e valida os arquivos gerados.
