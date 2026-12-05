import { SalesPage } from '@sales/mount'

type Props = { params: Promise<{ slug?: string[] }>; searchParams: Promise<Record<string, string | string[] | undefined>> }

export default async function Page({ params, searchParams }: Props) {
  const [{ slug }, sp] = await Promise.all([params, searchParams])
  return <SalesPage slug={slug} searchParams={sp} />
}
