/**
 * Utilitário para compor o "nome final" usado para identificar uma média ou
 * distribuição quando o usuário trabalha com múltiplas cores em cima do mesmo
 * risco de corte.
 *
 * Regra acordada com o cliente:
 *   - Se o usuário informa um prefixo (ex.: "amarelo"), o nome final é
 *     `${prefixo}_${nomeArquivoSemExtensao}`.
 *   - Se não informa, o nome final é apenas o filename original (sem .pdf),
 *     preservando o comportamento atual do sistema.
 *
 * Exemplos:
 *   montarNomeFinal('amarelo', '63737_2ref.pdf')   -> 'amarelo_63737_2ref'
 *   montarNomeFinal('  azul  ', '63346.PDF')       -> 'azul_63346'
 *   montarNomeFinal('', '63619_bugDe3.pdf')        -> '63619_bugDe3'
 *   montarNomeFinal('   ', '63352AB.pdf')          -> '63352AB'
 */
export function montarNomeFinal(nomeInput: string, nomeArquivo: string): string {
  const semExtensao = removerExtensaoPdf(nomeArquivo)
  const prefixo = (nomeInput ?? '').trim()
  return prefixo ? `${prefixo}_${semExtensao}` : semExtensao
}

/**
 * Remove a extensão `.pdf` (case-insensitive) do final do filename.
 * Mantém o restante exatamente como veio (incluindo sufixos alfanuméricos
 * como "63352AB" ou separadores internos).
 */
export function removerExtensaoPdf(nomeArquivo: string): string {
  if (!nomeArquivo) return ''
  return nomeArquivo.replace(/\.pdf$/i, '')
}

/**
 * Sanitiza o input do nome customizado: remove espaços extras nas pontas,
 * colapsa espaços internos para `_`, e remove caracteres que não fazem
 * sentido em identificadores de arquivo (mantém letras, números, `_` e `-`).
 *
 * Útil para normalizar antes de exibir ou enviar pro backend.
 */
export function sanitizarNomeCustom(nomeInput: string): string {
  if (!nomeInput) return ''
  return nomeInput
    .trim()
    .replace(/\s+/g, '_')
    .replace(/[^a-zA-Z0-9_\-]/g, '')
}
