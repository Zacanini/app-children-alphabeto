/**
 * Contexto para compartilhar dados extraídos do PDF entre componentes
 */

import React, { createContext, useContext, useState, ReactNode } from 'react'

interface ParsedData {
  M?: string
  COMPRIMENTO?: string
  LARGURA?: string
  NTP?: string
  N?: string
  T?: string
  P?: string
  raw?: string
}

interface PdfDataContextType {
  pdfData: ParsedData | null
  setPdfData: (data: ParsedData | null) => void
  clearPdfData: () => void
}

const PdfDataContext = createContext<PdfDataContextType | undefined>(undefined)

export function PdfDataProvider({ children }: { children: ReactNode }): React.JSX.Element {
  const [pdfData, setPdfData] = useState<ParsedData | null>(null)

  const clearPdfData = (): void => {
    setPdfData(null)
  }

  return (
    <PdfDataContext.Provider value={{ pdfData, setPdfData, clearPdfData }}>
      {children}
    </PdfDataContext.Provider>
  )
}

export function usePdfData(): PdfDataContextType {
  const context = useContext(PdfDataContext)
  if (!context) {
    throw new Error('usePdfData deve ser usado dentro de um PdfDataProvider')
  }
  return context
}
