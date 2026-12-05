import { LoginForm } from './picker'
import { LogoMark } from '@/components/logo'
import { loadStore } from '@sales/server/store'

export const dynamic = 'force-dynamic'

export default async function LoginPage() {
  const s = await loadStore()
  const noUsers = s.users.length === 0
  return (
    <div className="login-bg relative flex min-h-svh items-center justify-center overflow-hidden px-4 py-10">
      <div aria-hidden="true" className="pointer-events-none absolute inset-0">
        <div className="login-glow login-glow-a" />
        <div className="login-glow login-glow-b" />
        <div className="login-grid absolute inset-0" />
        <svg className="absolute inset-0 size-full" preserveAspectRatio="none" viewBox="0 0 1440 900">
          <path className="login-stitch" d="M-50 720 C 300 600, 520 860, 820 700 S 1300 560, 1500 640" />
        </svg>
      </div>
      <div className="login-card relative w-full max-w-md rounded-3xl bg-card p-8 shadow-2xl shadow-black/40 ring-1 ring-white/10">
        <div className="mb-6 flex items-center gap-3">
          <LogoMark className="size-11 rounded-xl" />
          <div className="leading-none">
            <p className="font-serif text-lg font-semibold">SmartStitch</p>
            <p className="mt-1 text-[0.7rem] font-medium uppercase tracking-[0.2em] text-gold">Sales</p>
          </div>
        </div>
        <h1 className="text-2xl tracking-tight">Sign in</h1>
        {noUsers ? (
          <div className="mt-4 space-y-2 rounded-xl border border-warning/40 bg-warning/10 p-4 text-sm">
            <p className="font-medium">No accounts yet</p>
            <p className="text-muted-foreground">Add <code className="text-xs">ADMIN_EMAIL</code> and <code className="text-xs">ADMIN_PASSWORD</code> to <code className="text-xs">.env.local</code>, restart the app, then sign in with them. The admin adds the rest of the team in Settings.</p>
          </div>
        ) : (
          <>
            <p className="mb-5 mt-1 text-sm text-muted-foreground">Use the email and password your admin gave you.</p>
            <LoginForm />
          </>
        )}
      </div>
    </div>
  )
}
