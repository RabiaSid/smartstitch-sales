import type { ReactNode } from 'react'
import { SalesLayout } from '@sales/mount'

export const dynamic = 'force-dynamic'

// sales.smartstitch.online mounts the module at the root.
// The admin dashboard does the same with basePath="/sales" (see src/modules/sales/README.md).
export default function Layout({ children }: { children: ReactNode }) {
  return <SalesLayout basePath="">{children}</SalesLayout>
}
