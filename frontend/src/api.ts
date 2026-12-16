import { QueryClient, MutationCache, useMutation, useQuery } from '@tanstack/react-query'

export type Status = 'occupied' | 'dirty' | 'ready'
export type Staff = { id: number; name: string }
export type RoomSummary = {
  number: string
  status: Status
  arriving_today: boolean
  cleaning_task: { id: number; assignee: Staff | null } | null
  open_task_count: number
  note_count: number
}
export type Task = {
  id: number; kind: 'cleaning' | 'guest_request'; description: string
  status: string; assignee: Staff | null; created_at: string
}
export type Note = { id: number; text: string; created_at: string }
export type RoomDetail = { number: string; status: Status; arriving_today: boolean; tasks: Task[]; notes: Note[] }
export type GuestRequest = {
  id: number; room_number: string; text: string
  status: 'pending' | 'processed' | 'needs_review' | 'resolved' | 'dismissed'
  review_reason: string | null; created_at: string; tasks: Task[]; notes: Note[]
}
export type Item = { kind: 'task' | 'note'; text: string }

export class ApiError extends Error {}

async function api<T>(path: string, init?: { method?: string; body?: unknown }): Promise<T> {
  let res: Response
  try {
    res = await fetch(`/api${path}`, {
      method: init?.method ?? 'GET',
      headers: init?.body ? { 'Content-Type': 'application/json' } : undefined,
      body: init?.body ? JSON.stringify(init.body) : undefined,
    })
  } catch {
    throw new ApiError("Couldn't reach the server. Check your connection.")
  }
  if (res.status === 204) return undefined as T
  const data = await res.json().catch(() => null)
  if (!res.ok) throw new ApiError(data?.error?.message ?? "The server didn't respond properly. Try again in a moment.")
  return data as T
}

// Failed actions surface as a toast; the board listens for this event.
export const queryClient = new QueryClient({
  defaultOptions: { queries: { retry: 1, refetchOnWindowFocus: true } },
  mutationCache: new MutationCache({
    onError: (e) => window.dispatchEvent(new CustomEvent('toast', { detail: e.message })),
  }),
})

// ---------- queries ----------

// The poll pauses while an action is saving, so it can't overwrite the optimistic board with
// the server's not-yet-updated one. The refresh after the action restarts it.
export const useRooms = () =>
  useQuery({
    queryKey: ['rooms'],
    queryFn: () => api<RoomSummary[]>('/rooms'),
    refetchInterval: () => (queryClient.isMutating() ? false : 5000),
  })

export const useRoom = (number: string | null) =>
  useQuery({ queryKey: ['room', number], queryFn: () => api<RoomDetail>(`/rooms/${number}`), enabled: !!number })

export const useStaff = () =>
  useQuery({ queryKey: ['staff'], queryFn: () => api<Staff[]>('/staff'), staleTime: Infinity })

export const useReviewInbox = () =>
  useQuery({
    queryKey: ['review'],
    queryFn: () => api<GuestRequest[]>('/guest-requests?status=needs_review'),
    refetchInterval: 10000,
  })

// ---------- mutations ----------

const refresh = () => queryClient.invalidateQueries()

/** Change one room in the cached board, and return a function that undoes it. */
async function patchRoom(number: string, change: (r: RoomSummary) => RoomSummary) {
  await queryClient.cancelQueries({ queryKey: ['rooms'] })
  const before = queryClient.getQueryData<RoomSummary[]>(['rooms'])
  queryClient.setQueryData<RoomSummary[]>(['rooms'], (rooms) =>
    rooms?.map((r) => (r.number === number ? change(r) : r)))
  return () => queryClient.setQueryData(['rooms'], before)
}

type Undo = (() => void) | undefined
const rollback = (_e: unknown, _v: unknown, undo: Undo) => undo?.()

export const useRoomAction = () =>
  useMutation({
    mutationFn: ({ number, action }: { number: string; action: 'checkout' | 'checkin' }) =>
      api<RoomDetail>(`/rooms/${number}/${action}`, { method: 'POST' }),
    onMutate: ({ number, action }) =>
      patchRoom(number, (r) => ({ ...r, status: action === 'checkout' ? 'dirty' : 'occupied' })),
    onError: rollback,
    onSettled: refresh,
  })

export const useCompleteCleaning = () =>
  useMutation({
    mutationFn: ({ taskId }: { taskId: number; number: string }) =>
      api<RoomDetail>(`/tasks/${taskId}/complete`, { method: 'POST' }),
    onMutate: ({ number }) => patchRoom(number, (r) => ({ ...r, status: 'ready', cleaning_task: null })),
    onError: rollback,
    onSettled: refresh,
  })

export const useAssign = () =>
  useMutation({
    mutationFn: ({ taskId, staff }: { taskId: number; staff: Staff | null; number: string }) =>
      api<Task>(`/tasks/${taskId}`, { method: 'PATCH', body: { assignee_id: staff?.id ?? null } }),
    onMutate: ({ number, staff }) =>
      patchRoom(number, (r) => ({ ...r, cleaning_task: r.cleaning_task && { ...r.cleaning_task, assignee: staff } })),
    onError: rollback,
    onSettled: refresh,
  })

export const useSendRequest = () =>
  useMutation({
    mutationFn: (body: { room_number: string; text: string }) =>
      api<GuestRequest>('/guest-requests', { method: 'POST', body }),
    onSettled: refresh,
  })

export const useResolve = () =>
  useMutation({
    mutationFn: ({ id, items }: { id: number; items: Item[] }) =>
      api<GuestRequest>(`/guest-requests/${id}/resolve`, { method: 'POST', body: { items } }),
    onSettled: refresh,
  })

export const useDismiss = () =>
  useMutation({
    mutationFn: (id: number) => api<GuestRequest>(`/guest-requests/${id}/dismiss`, { method: 'POST' }),
    onSettled: refresh,
  })

export const useResetDemo = () =>
  useMutation({ mutationFn: () => api<void>('/demo/reset', { method: 'POST' }), onSettled: refresh })
