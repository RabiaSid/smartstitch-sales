import { notFound } from 'next/navigation'
import { COUNTRY_LABEL } from '../engine/config'
import { getStore, type StoredUser } from '../server/store'
import { PageHeader } from '../ui/bits'
import { SLink } from '../ui/context'
import { CompaniesList, CompanyDetail, EngineHome, EngineSettingsForm, RunDetail } from '../ui/engine-ui'

/** Admin-only lead discovery: /lead-engine, /lead-engine/companies, /lead-engine/settings, /lead-engine/<run|company id>. */
export function EngineScreen({ user, sub }: { user: StoredUser; sub?: string }) {
  if (user.role !== 'admin') notFound()
  const tabs = (
    <nav className="flex gap-1 text-sm">
      {[['/lead-engine', 'Find leads'], ['/lead-engine/companies', 'Companies'], ['/lead-engine/settings', 'Settings']].map(([h, t]) => (
        <SLink key={h} href={h!} className="whitespace-nowrap rounded-md px-3 py-1.5 hover:bg-muted">{t}</SLink>
      ))}
    </nav>
  )
  if (!sub) return <div className="space-y-6"><PageHeader title="Lead engine" description="Finds clothing brands from public websites, scores them on evidence, and lets you review before anything reaches Leads.">{tabs}</PageHeader><EngineHome /></div>
  if (sub === 'companies') return <div className="space-y-6"><PageHeader title="Discovered companies" description="Every company the engine has checked, de-duplicated by domain.">{tabs}</PageHeader><CompaniesList /></div>
  if (sub === 'settings') return <div className="space-y-6"><PageHeader title="Lead engine settings">{tabs}</PageHeader><EngineSettingsForm /></div>
  const s = getStore()
  const run = s.engineRuns.find((r) => r.id === sub)
  if (run) return <div className="space-y-6"><PageHeader title={`${run.city ? `${run.city}, ` : run.excludeCity ? 'Rest of ' : ''}${COUNTRY_LABEL[run.country]}`} description="Search run">{tabs}</PageHeader><RunDetail id={run.id} /></div>
  const company = s.engineCompanies.find((c) => c.id === sub)
  if (company) return <div className="space-y-6"><PageHeader title={company.name} description="Discovered company">{tabs}</PageHeader><CompanyDetail id={company.id} /></div>
  notFound()
}
