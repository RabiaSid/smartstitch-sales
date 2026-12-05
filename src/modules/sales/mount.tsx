import { notFound, redirect } from 'next/navigation'
import type { ReactNode } from 'react'
import { getSalesUser, HttpError, publicUser, SALES_ROLES } from './server/auth'
import { getStore } from './server/store'
import { SalesProvider } from './ui/context'
import { SalesShell } from './ui/shell'
import { TodayScreen } from './screens/today'
import { LeadDetailScreen, LeadsScreen } from './screens/leads'
import { PipelineScreen } from './screens/pipeline'
import { CompaniesScreen, CompanyDetailScreen } from './screens/companies'
import { QuoteDetailScreen, QuotesScreen } from './screens/quotes'
import { SamplesScreen } from './screens/samples'
import { OrderDetailScreen, OrdersScreen, ProofsScreen } from './screens/orders'
import { TasksScreen } from './screens/tasks'
import { CampaignScreen, MarketingScreen } from './screens/marketing'
import { ReportsScreen, SettingsScreen, TargetsScreen, TemplatesScreen } from './screens/insights'
import { EngineScreen } from './screens/engine'

export interface MountOptions {
  /** URL prefix where the module lives. '' on sales.smartstitch.online, e.g. '/sales' in admin. */
  basePath?: string
  /** API prefix. Defaults to '/api/v1'. */
  apiBase?: string
  /** Render the sales sidebar/top bar. Admin can pass false and use its own shell. */
  chrome?: boolean
}

/** Layout: auth + role guard + providers (+ optional chrome). */
export async function SalesLayout({ children, basePath = '', apiBase = '/api/v1', chrome = true }: MountOptions & { children: ReactNode }) {
  const user = await getSalesUser()
  if (!user) redirect('/api/auth/logout')
  const s = getStore()
  const team = s.users.filter((u) => u.active && SALES_ROLES.includes(u.role) && u.role === 'sales').map((u) => ({ id: u.id, name: u.name, role: u.role, isSalesManager: u.isSalesManager }))
  return (
    <SalesProvider basePath={basePath} apiBase={apiBase} user={publicUser(user)} team={team} settings={s.settings}>
      {chrome ? <SalesShell>{children}</SalesShell> : children}
    </SalesProvider>
  )
}

type SP = Record<string, string | string[] | undefined>

/** Router: maps `/leads/123` style slugs to screens. Used by the catch-all page. */
export async function SalesPage({ slug = [], searchParams = {} }: { slug?: string[]; searchParams?: SP }) {
  const user = await getSalesUser()
  if (!user) redirect('/api/auth/logout')
  const [a, b, ...rest] = slug
  if (rest.length) notFound()
  // Screens are called as functions so their 404s land in this try.
  try {
    switch (a) {
      case undefined:
        return TodayScreen({ user })
      case 'leads':
        return b ? LeadDetailScreen({ user, id: b, sp: searchParams }) : LeadsScreen({ user, sp: searchParams })
      case 'pipeline':
        return b ? notFound() : PipelineScreen({ user })
      case 'companies':
        return b ? CompanyDetailScreen({ user, id: b }) : CompaniesScreen({ user, sp: searchParams })
      case 'quotes':
        return b ? QuoteDetailScreen({ user, id: b }) : QuotesScreen({ user, sp: searchParams })
      case 'samples':
        return b ? notFound() : SamplesScreen({ user, sp: searchParams })
      case 'orders':
        return b ? OrderDetailScreen({ user, id: b }) : OrdersScreen({ user, sp: searchParams })
      case 'proofs':
        return ProofsScreen({ user })
      case 'tasks':
        return TasksScreen({ user, sp: searchParams })
      case 'templates':
        return TemplatesScreen({ user })
      case 'targets':
        return TargetsScreen({ user, sp: searchParams })
      case 'reports':
        return ReportsScreen({ user, sp: searchParams })
      case 'marketing':
        return b ? CampaignScreen({ user, id: b }) : MarketingScreen({ user })
      case 'lead-engine':
        return EngineScreen({ user, sub: b })
      case 'settings':
        return SettingsScreen({ user })
      default:
        notFound()
    }
  } catch (e) {
    // Out-of-scope records surface as 404 (acceptance: no opening another rep's lead by URL).
    if (e instanceof HttpError && e.status === 404) notFound()
    throw e
  }
}
