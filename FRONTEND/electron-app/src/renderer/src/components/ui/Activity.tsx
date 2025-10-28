import React from 'react'

interface ActivityProps {
  when: boolean
  children: React.ReactNode
  fallback?: React.ReactNode
}

export default function Activity({ when, children, fallback = null }: ActivityProps): React.JSX.Element {
  // Componente simples de condicionamento reutilizável (sem re-mounts desnecessários)
  return when ? <>{children}</> : <>{fallback}</>
}
