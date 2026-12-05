import { pipeline } from '../server/services/leads'
import type { SalesUser } from '../types'
import { PageHeader } from '../ui/bits'
import { Kanban } from '../ui/kanban'

export function PipelineScreen({ user }: { user: SalesUser }) {
  const cards = pipeline(user)
  return (
    <div>
      <PageHeader title="Pipeline" description="Drag cards between stages. Moving to Lost asks for a reason." />
      <Kanban initial={cards} />
    </div>
  )
}
