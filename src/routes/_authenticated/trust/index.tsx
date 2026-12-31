import { createFileRoute } from '@tanstack/react-router'
import { Trust } from '@/features/trust'

export const Route = createFileRoute('/_authenticated/trust/')({
  component: Trust,
})
