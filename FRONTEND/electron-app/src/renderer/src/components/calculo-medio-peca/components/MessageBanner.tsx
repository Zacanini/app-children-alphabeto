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
        <div className="success-message" style={{ background: 'var(--color-success-bg, #d4edda)', color: 'var(--color-success-text, #155724)', padding: '12px 16px', borderRadius: '8px', marginBottom: '16px', fontWeight: 500 }}>
          {successMessage}
        </div>
      )}
      {errorMessage && (
        <div className="error-message">
          {errorMessage}
        </div>
      )}
    </>
  )
}
