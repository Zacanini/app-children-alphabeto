export const quebrarNomeRisco = (nome: string): { arquivo: string, referencia: string | null } => {
  const partes = nome.split(' - ').map((parte) => parte.trim()).filter(Boolean)
  return {
    arquivo: partes[0] || nome,
    referencia: partes.slice(1).join(' - ') || null
  }
}
