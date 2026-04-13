import React from 'react'

interface MessageBannerProps {
  successMessage: string
  errorMessage: string
}

export function MessageBanner({ successMessage, errorMessage }: MessageBannerProps): React.JSX.Element | null {
  if (!successMessage && !errorMessage) return null

  return (
    <>
      {successMessage && (
        <div className="success-message fade-in">
          {successMessage}
        </div>
      )}
      {errorMessage && (
        <div className="error-message shake">
          <strong>⚠️ Erro:</strong> {errorMessage}
        </div>
      )}
    </>
  )
}
