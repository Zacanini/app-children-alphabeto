# Leitura de PDFs (Backend)

Este documento descreve como o Back-end da aplicação realiza a leitura e extração de texto a partir de arquivos PDF. Explica as bibliotecas usadas, fluxo da requisição, estrutura das "bounding boxes" (áreas de leitura), lógica de fallback, formato de resposta e recomendações práticas.

## Resumo técnico

- Linguagem: Python
- Framework web: FastAPI (endpoint protegido via JWT)
- Biblioteca principal para leitura de PDF: PyMuPDF (`fitz`)
- Local das implementações:
  - Endpoint: `BACKEND/main.py` (rota: `POST /upload-pdf/`)
  - Utilitários de processamento: `BACKEND/utils/pdf_processor.py` (classe `PDFProcessor`)

## Fluxo geral

1. O cliente (front-end) faz `POST /upload-pdf/` com o arquivo PDF (multipart/form-data). A rota é protegida e exige token JWT.
2. No backend (`main.py`) o arquivo é lido em memória: `file_bytes = await file.read()` e aberto com o PyMuPDF via `fitz.open(stream=io.BytesIO(file_bytes), filetype="pdf")`.
3. Conta-se o número de páginas (`page_count = len(pdf_document)`).
4. Define-se um dicionário de bounding boxes (áreas de interesse) — cada entrada tem formato `(x0, y0, x1, y1)` em coordenadas do PDF.
5. Invoca-se o utilitário `PDFProcessor.extract_multiple_bboxes_from_all_pages(...)` que:
   - Itera por todas as páginas;
   - Para cada página, extrai o texto de cada bounding box configurada;
   - Suporta coordenadas alternativas (fallback) para áreas que podem aparecer em posições diferentes entre páginas;
   - Retorna uma lista com os resultados por página e por área.
6. O backend fecha o documento e retorna um JSON estruturado contendo filename, page_count, bounding_boxes (as coordenadas usadas) e `pages` (array com resultados por página).

## `PDFProcessor` — Funções principais

- `extract_text_from_bbox(page, bbox) -> str`
  - Cria um `fitz.Rect(bbox)` e chama `page.get_text("text", clip=rect)`.
  - Retorna o resultado convertido para string e `strip()` para limpeza.

- `extract_multiple_bboxes_from_all_pages(pdf_document, bboxes, fallback_bboxes=None) -> List[Dict[str, Any]]`
  - `bboxes` é um dicionário: `{"nome_area": (x0, y0, x1, y1), ...}`.
  - `fallback_bboxes` é opcional; se informado, para cada área que não retornar conteúdo na caixa primária, tenta a caixa alternativa.
  - Para cada página retorna um objeto com `page_number` e `areas`, onde cada `areas[nome]` tem `{ "text": ..., "has_content": bool, "used_fallback": bool }`.

Exemplo simplificado de resultado de `extract_multiple_bboxes_from_all_pages`:

```json
[
  {
    "page_number": 1,
    "areas": {
      "codigo": {"text": "B62969BER.R01 L:133.48 A:155.00 NTP", "has_content": true, "used_fallback": false},
      "titulo": {"text": "Sarja Denver · Renovatex", "has_content": true, "used_fallback": false},
      "quantidade_metragem": {"text": "121xHortelã 165,77mts", "has_content": true, "used_fallback": true}
    }
  },
  ...
]
```

## Bounding boxes (exemplo atual)

No código atual as áreas definidas em `main.py` são (valores de exemplo):

- `codigo`: `(494.89, 20.10, 511.38, 340.96)`
- `titulo`: `(550.04, 20.16, 600.34, 340.96)`
- `quantidade_metragem` (primária): `(497.33, 350.44, 547.63, 700.0)`
- `quantidade_metragem` (fallback): `(381.74, 205.90, 492.04, 500.0)`

> Observação: coordenadas são em unidades do PDF (normalmente pontos). Ajuste conforme amostras reais.

## Lógica de Fallback

- Ao extrair cada área, se o texto retornado for vazio para a caixa primária e houver uma caixa fallback para aquela área, o sistema tenta a caixa alternativa.
- Se o fallback tiver conteúdo, a propriedade `used_fallback` é marcada como `true` no resultado.

## Endpoint `/upload-pdf/` — Resposta esperada

Estrutura JSON retornada pelo endpoint:

```json
{
  "filename": "nome.pdf",
  "page_count": 10,
  "bounding_boxes": {
    "codigo": {"x0": ..., "y0": ..., "x1": ..., "y1": ...},
    "titulo": {"x0": ..., "y0": ..., "x1": ..., "y1": ...},
    "quantidade_metragem": {"x0": ..., "y0": ..., "x1": ..., "y1": ...}
  },
  "pages": [ /* lista retornada por PDFProcessor.extract_multiple_bboxes_from_all_pages */ ]
}
```

## Autenticação e Segurança

- O endpoint `/upload-pdf/` usa a dependência `get_current_user` (veja `BACKEND/middlewares/auth_middleware.py`) para exigir token Bearer JWT.
- O token é gerado pelo serviço `AuthService` (arquivo `BACKEND/services/auth_service.py`).

## Tratamento de erros

- Se o PDF estiver corrompido ou não puder ser aberto, o endpoint retorna `{"error": "Erro ao processar o PDF: <mensagem>"}`.
- A extração de cada área é tolerante: ausência de texto em uma área não interrompe o processamento das demais.

## Limitações conhecidas

- A extração atual usa `page.get_text("text")`, que funciona bem para PDFs baseados em texto (texto selecionável). Para PDFs escaneados (imagens), é necessário OCR (ex.: `pytesseract`) antes da extração.
- Coordenadas de bounding box são sensíveis a escala/rotação do PDF. Se o PDF tiver rotação ou dimensões diferentes, pode ser necessário normalizar ou detectar elementos dinamicamente.

## Recomendações e próximos passos

1. Registrar logs indicando se o fallback foi usado (útil para análise e ajuste de coordenadas).
2. Adicionar testes unitários com PDFs de exemplo (pequenos fixtures) para validar coordenadas e extração.
3. Se houver muitos PDFs grandes, considerar processamento assíncrono / fila (ex.: Celery, RQ) para não bloquear o servidor HTTP.
4. Para PDFs escaneados, adicionar um passo opcional de OCR usando `pytesseract` (recomendado colocar como opção configurável).
5. Adicionar endpoint de administração para ajustar bounding boxes via UI (salvar coordenadas por modelo de documento).

## Como testar localmente

1. Ative o ambiente virtual e rode o backend:

```powershell
cd BACKEND
.\venv\Scripts\Activate.ps1
uvicorn main:app --reload
```

2. No front-end (se estiver rodando) envie o PDF pelo formulário de upload (rota protegida; faça login antes). Ou teste via `curl` ou `httpie` passando o header `Authorization: Bearer <token>`.

Exemplo (sem autenticação real substitua pelo token válido):

```powershell
curl -X POST "http://localhost:8000/upload-pdf/" -H "Authorization: Bearer <TOKEN>" -F "file=@C:\caminho\para\arquivo.pdf"
```

3. Verifique o JSON de resposta com `pages` e as `areas` extraídas.

## Onde alterar as bounding boxes

- Abra `BACKEND/main.py` e edite o dicionário `bounding_boxes` para ajustar coordenadas primárias;
- Opcionalmente adicione/edite `fallback_boxes` para áreas que mudam de posição entre páginas.

----

Se quiser, eu posso:

- gerar um pequeno script de testes (unit) com 2 PDFs de exemplo e asserts básicos;
- adicionar logging no backend para gravar qual bbox foi usada por página;
- implementar um passo opcional de OCR para páginas que não retornam texto (integração com `pytesseract`).

Fim.
