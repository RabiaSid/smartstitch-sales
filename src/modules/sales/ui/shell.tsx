'use client'

import { usePathname, useRouter } from 'next/navigation'
import {
  BarChart3,
  Bell,
  Building2,
  CalendarCheck,
  FileCheck2,
  FileText,
  Inbox,
  KanbanSquare,
  LayoutDashboard,
  LogOut,
  Megaphone,
  MessageSquareText,
  Package,
  Plus,
  Search,
  Settings,
  Shirt,
  Radar,
  Target,
} from 'lucide-react'
import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react'
import { LogoMark } from '@/components/logo'
import { ThemeToggle } from '@/components/theme-toggle'
import { Avatar, AvatarFallback } from '@/components/ui/avatar'
import { Button } from '@/components/ui/button'
import { InputGroup, InputGroupAddon, InputGroupInput } from '@/components/ui/input-group'
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover'
import {
  Sidebar,
  SidebarContent,
  SidebarFooter,
  SidebarGroup,
  SidebarGroupContent,
  SidebarGroupLabel,
  SidebarHeader,
  SidebarInset,
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
  SidebarProvider,
  SidebarTrigger,
} from '@/components/ui/sidebar'
import { cn } from '@/lib/utils'
import { timeAgo } from '../lib/format'
import type { Notification } from '../types'
import { SLink, useHref, useSales } from './context'
import { NewLeadDialog } from './lead-forms'

export const NAV = [
  { group: 'Work', items: [
    { title: 'Today', href: '/', icon: LayoutDashboard },
    { title: 'Leads', href: '/leads', icon: Inbox },
    { title: 'Pipeline', href: '/pipeline', icon: KanbanSquare },
    { title: 'Tasks', href: '/tasks', icon: CalendarCheck },
  ] },
  { group: 'Accounts', items: [
    { title: 'Companies', href: '/companies', icon: Building2 },
    { title: 'Quotes', href: '/quotes', icon: FileText },
    { title: 'Samples', href: '/samples', icon: Shirt },
    { title: 'Orders', href: '/orders', icon: Package },
    { title: 'Proofs', href: '/proofs', icon: FileCheck2 },
  ] },
  { group: 'Marketing', items: [
    { title: 'Campaigns', href: '/marketing', icon: Megaphone },
    { title: 'Templates', href: '/templates', icon: MessageSquareText },
  ] },
  { group: 'Prospecting', adminOnly: true, items: [
    { title: 'Lead engine', href: '/lead-engine', icon: Radar },
  ] },
  { group: 'Performance', items: [
    { title: 'Targets', href: '/targets', icon: Target },
    { title: 'Reports', href: '/reports', icon: BarChart3 },
    { title: 'Settings', href: '/settings', icon: Settings },
  ] },
]

function useActive() {
  const pathname = usePathname()
  const { basePath } = useSales()
  const rel = pathname.slice(basePath.length) || '/'
  return (href: string) => (href === '/' ? rel === '/' : rel === href || rel.startsWith(`${href}/`))
}

function SalesSidebar() {
  const { user } = useSales()
  const isActive = useActive()
  return (
    <Sidebar>
      <SidebarHeader className="p-4">
        <SLink href="/" aria-label="SmartStitch Sales home" className="flex items-center gap-2.5">
          <LogoMark />
          <div className="flex flex-col leading-none">
            <span className="font-serif text-lg font-semibold tracking-tight text-white">SmartStitch</span>
            <span className="text-[0.7rem] font-medium uppercase tracking-[0.18em] text-gold">Sales</span>
          </div>
        </SLink>
      </SidebarHeader>
      <SidebarContent className="px-2">
        {NAV.filter((g) => !('adminOnly' in g) || user.role === 'admin').map((g) => (
          <SidebarGroup key={g.group}>
            <SidebarGroupLabel>{g.group}</SidebarGroupLabel>
            <SidebarGroupContent>
              <SidebarMenu>
                {g.items.map((item) => (
                  <SidebarMenuItem key={item.href}>
                    <SidebarMenuButton
                      isActive={isActive(item.href)}
                      tooltip={item.title}
                      className="transition-shadow data-[active=true]:font-semibold data-[active=true]:shadow-[inset_3px_0_0_var(--gold)] max-md:h-10"
                      render={<SLink href={item.href} />}
                    >
                      <item.icon />
                      <span>{item.title}</span>
                    </SidebarMenuButton>
                  </SidebarMenuItem>
                ))}
              </SidebarMenu>
            </SidebarGroupContent>
          </SidebarGroup>
        ))}
      </SidebarContent>
      <SidebarFooter className="border-t border-sidebar-border p-3">
        <div className="flex items-center gap-3">
          <Avatar className="size-9 border border-sidebar-border">
            <AvatarFallback className="bg-sidebar-accent text-xs font-medium text-sidebar-accent-foreground">{user.initials}</AvatarFallback>
          </Avatar>
          <div className="min-w-0 flex-1">
            <p className="truncate text-sm font-medium text-sidebar-accent-foreground">{user.name}</p>
            <p className="truncate text-xs text-sidebar-foreground/70">
              {user.role === 'admin' ? 'Admin' : user.isSalesManager ? 'Sales manager' : 'Sales'}
            </p>
          </div>
          <Button variant="ghost" size="icon-sm" aria-label="Log out" className="text-sidebar-foreground/70 hover:bg-sidebar-accent hover:text-sidebar-accent-foreground" render={<a href="/api/auth/logout" />}>
            <LogOut />
          </Button>
        </div>
      </SidebarFooter>
    </Sidebar>
  )
}

function GlobalSearch({ inputRef }: { inputRef: React.RefObject<HTMLInputElement | null> }) {
  const { apiBase } = useSales()
  const href = useHref()
  const router = useRouter()
  const [q, setQ] = useState('')
  const [results, setResults] = useState<{ kind: string; label: string; sub: string; href: string }[]>([])
  const [open, setOpen] = useState(false)
  useEffect(() => {
    if (q.trim().length < 2) {
      setResults([])
      return
    }
    const t = setTimeout(async () => {
      const res = await fetch(`${apiBase}/search?q=${encodeURIComponent(q)}`)
      const json = await res.json().catch(() => ({}))
      setResults(json.data ?? [])
      setOpen(true)
    }, 180)
    return () => clearTimeout(t)
  }, [q, apiBase])
  return (
    <div className="relative">
      <InputGroup className="w-full md:w-72">
        <InputGroupAddon>
          <Search />
        </InputGroupAddon>
        <InputGroupInput
          ref={inputRef}
          value={q}
          onChange={(e) => setQ(e.target.value)}
          onFocus={() => results.length && setOpen(true)}
          onBlur={() => setTimeout(() => setOpen(false), 150)}
          onKeyDown={(e) => {
            if (e.key === 'Enter' && results[0]) {
              router.push(href(results[0].href))
              setOpen(false)
            }
            if (e.key === 'Escape') (e.target as HTMLInputElement).blur()
          }}
          placeholder="Search leads, companies, quotes…"
          aria-label="Search"
        />
        <InputGroupAddon align="inline-end" className="hidden md:flex">
          <kbd className="rounded border px-1.5 font-mono text-[0.65rem] text-muted-foreground">/</kbd>
        </InputGroupAddon>
      </InputGroup>
      {open && q.length >= 2 && (
        <div className="absolute right-0 top-10 z-50 w-full min-w-72 overflow-hidden rounded-lg bg-popover shadow-lg ring-1 ring-foreground/10">
          {results.length === 0 ? (
            <p className="px-3 py-4 text-sm text-muted-foreground">No matches</p>
          ) : (
            results.map((r) => (
              <SLink key={r.kind + r.href} href={r.href} className="flex items-center justify-between gap-3 px-3 py-2 text-sm hover:bg-muted">
                <span className="truncate">{r.label}</span>
                <span className="shrink-0 text-xs text-muted-foreground">{r.kind}</span>
              </SLink>
            ))
          )}
        </div>
      )}
    </div>
  )
}

function Notifications() {
  const { apiBase } = useSales()
  const [items, setItems] = useState<Notification[]>([])
  const load = useCallback(async () => {
    try {
      const res = await fetch(`${apiBase}/notifications`)
      const json = await res.json().catch(() => ({}))
      setItems(json.data ?? [])
    } catch {
      // Server restarting or offline: keep what we have, try again next poll.
    }
  }, [apiBase])
  useEffect(() => {
    load()
    const t = setInterval(load, 30_000)
    return () => clearInterval(t)
  }, [load])
  const unread = items.filter((n) => !n.read).length
  return (
    <Popover>
      <PopoverTrigger render={<Button variant="ghost" size="icon" aria-label={`Notifications${unread ? ` (${unread} unread)` : ''}`} className="relative" />}>
        <Bell />
        {unread > 0 && <span className="absolute right-1.5 top-1.5 flex size-4 items-center justify-center rounded-full bg-gold text-[0.6rem] font-bold text-gold-foreground">{unread}</span>}
      </PopoverTrigger>
      <PopoverContent align="end" className="w-80 p-0">
        <div className="flex items-center justify-between border-b px-4 py-3">
          <p className="text-sm font-semibold">Notifications</p>
          <Button
            variant="ghost"
            size="xs"
            onClick={async () => {
              await fetch(`${apiBase}/notifications/read`, { method: 'POST' })
              load()
            }}
          >
            Mark all read
          </Button>
        </div>
        <div className="max-h-96 divide-y overflow-y-auto">
          {items.length === 0 && <p className="px-4 py-6 text-center text-sm text-muted-foreground">You are all caught up</p>}
          {items.map((n) => (
            <SLink key={n.id} href={n.link} className="flex gap-3 px-4 py-3 hover:bg-muted/50">
              <span className={cn('mt-1.5 size-2 shrink-0 rounded-full', n.read ? 'bg-muted' : 'bg-gold')} />
              <div className="min-w-0">
                <p className="text-sm leading-snug">{n.text}</p>
                <p className="mt-0.5 text-xs text-muted-foreground">{timeAgo(n.createdAt)}</p>
              </div>
            </SLink>
          ))}
        </div>
      </PopoverContent>
    </Popover>
  )
}

function TopNav({ onNewLead, searchRef }: { onNewLead: () => void; searchRef: React.RefObject<HTMLInputElement | null> }) {
  const isActive = useActive()
  const title = NAV.flatMap((g) => g.items).find((i) => isActive(i.href))?.title ?? 'Sales'
  return (
    <header className="sticky top-0 z-30 flex h-16 items-center gap-2 border-b bg-background/80 px-3 backdrop-blur-md md:gap-3 md:px-6">
      <SidebarTrigger className="max-md:size-10 md:hidden" />
      <h1 className="hidden text-lg leading-tight tracking-tight sm:block md:text-xl">{title}</h1>
      <div className="ml-auto flex flex-1 items-center justify-end gap-1.5 md:gap-2">
        <div className="min-w-0 flex-1 md:flex-none">
          <GlobalSearch inputRef={searchRef} />
        </div>
        <Button onClick={onNewLead} className="max-md:size-10 max-md:px-0" aria-label="New lead">
          <Plus />
          <span className="hidden md:inline">New lead</span>
          <kbd className="ml-1 hidden rounded bg-primary-foreground/15 px-1 font-mono text-[0.65rem] md:inline">N</kbd>
        </Button>
        <ThemeToggle />
        <Notifications />
      </div>
    </header>
  )
}

function Backdrop() {
  return (
    <div aria-hidden="true" className="pointer-events-none absolute inset-0 z-0 overflow-hidden">
      <div className="app-glow app-glow-a" />
      <div className="app-glow app-glow-b" />
      <div className="app-grid absolute inset-0" />
      <svg className="absolute inset-x-0 top-24 h-64 w-full" preserveAspectRatio="none" viewBox="0 0 1440 260">
        <path className="app-stitch" d="M-40 200 C 280 80, 560 260, 860 140 S 1280 40, 1480 120" />
      </svg>
    </div>
  )
}

/** Full sales chrome. The admin dashboard can skip this and render screens inside its own shell. */
export function SalesShell({ children }: { children: ReactNode }) {
  const [newLead, setNewLead] = useState(false)
  const searchRef = useRef<HTMLInputElement>(null)

  // Desktop shortcuts: `n` new lead, `/` search.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const t = e.target as HTMLElement
      if (e.metaKey || e.ctrlKey || e.altKey || t.isContentEditable || ['INPUT', 'TEXTAREA', 'SELECT'].includes(t.tagName)) return
      if (e.key === 'n') {
        e.preventDefault()
        setNewLead(true)
      } else if (e.key === '/') {
        e.preventDefault()
        searchRef.current?.focus()
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [])

  return (
    <SidebarProvider>
      <SalesSidebar />
      <SidebarInset className="app-shell min-w-0">
        <Backdrop />
        <TopNav onNewLead={() => setNewLead(true)} searchRef={searchRef} />
        <div className="relative z-10 min-w-0 flex-1 px-3 py-5 md:px-6 md:py-8">{children}</div>
      </SidebarInset>
      <NewLeadDialog open={newLead} onOpenChange={setNewLead} />
    </SidebarProvider>
  )
}
