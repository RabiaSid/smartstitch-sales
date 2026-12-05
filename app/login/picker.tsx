'use client'

import { useState } from 'react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'

export function LoginForm() {
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  return (
    <form
      className="space-y-3"
      onSubmit={async (e) => {
        e.preventDefault()
        setBusy(true)
        setError('')
        const res = await fetch('/api/auth/login', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ email, password }) })
        const json = await res.json().catch(() => ({}))
        if (res.ok) {
          const next = new URLSearchParams(window.location.search).get('next')
          window.location.href = next && next.startsWith('/') && !next.startsWith('//') ? next : '/'
        } else {
          setError(json.message ?? 'Sign in failed')
          setBusy(false)
        }
      }}
    >
      <label className="grid gap-1.5">
        <span className="text-xs font-medium text-muted-foreground">Email</span>
        <Input type="email" autoComplete="username" required autoFocus value={email} onChange={(e) => setEmail(e.target.value)} />
      </label>
      <label className="grid gap-1.5">
        <span className="text-xs font-medium text-muted-foreground">Password</span>
        <Input type="password" autoComplete="current-password" required value={password} onChange={(e) => setPassword(e.target.value)} />
      </label>
      {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
      <Button type="submit" className="w-full" disabled={busy}>{busy ? 'Signing in…' : 'Sign in'}</Button>
    </form>
  )
}
