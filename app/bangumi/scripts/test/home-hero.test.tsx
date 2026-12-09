// @vitest-environment jsdom

import { act, cleanup, render, screen } from '@testing-library/react'
import { createStore, Provider } from 'jotai'
import { createContext, useContext, type ReactNode } from 'react'
import { createMemoryRouter, Link, RouterProvider } from 'react-router-dom'
import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import { SubjectType, type Subject } from '../../src/renderer/src/data/types/subject'
import type { SectionPath, TopList } from '../../src/renderer/src/data/types/web'
import { HomeHero } from '../../src/renderer/src/modules/main/home/home-hero'
import { otherCache } from '../../src/renderer/src/state/global-var'
import { userIdAtom } from '../../src/renderer/src/state/session'

type HeroData = {
  lists: Partial<Record<SectionPath, TopList[]>>
  details?: Subject[]
}
const HeroDataContext = createContext<HeroData>({ lists: {} })

vi.mock('../../src/renderer/src/data/hooks/trending-subjects', () => ({
  useTopListQuery: (section: SectionPath) => ({
    data: useContext(HeroDataContext).lists[section],
  }),
}))

vi.mock('../../src/renderer/src/data/hooks/db/subject', () => ({
  useSubjectsInfoQuery: ({ subjectIds }: { subjectIds?: string[] }) => {
    const { details } = useContext(HeroDataContext)
    const data = subjectIds?.map(
      (id) => details?.find((subject) => String(subject.id) === id) ?? null,
    )
    return { data, isFetching: data?.includes(null) ?? true }
  },
}))

vi.mock('../../src/renderer/src/components/my-link', () => ({
  MyLink: ({ children, to, tabIndex }: { children: ReactNode; to: string; tabIndex: number }) => (
    <Link to={to} tabIndex={tabIndex}>
      {children}
    </Link>
  ),
}))

beforeEach(() => {
  vi.useFakeTimers()
  vi.spyOn(Element.prototype, 'clientWidth', 'get').mockReturnValue(900)
  vi.stubGlobal(
    'ResizeObserver',
    vi.fn(() => ({ observe: vi.fn(), disconnect: vi.fn() })),
  )
  vi.stubGlobal(
    'IntersectionObserver',
    vi.fn(() => ({ observe: vi.fn(), unobserve: vi.fn(), disconnect: vi.fn() })),
  )
  vi.stubGlobal(
    'Image',
    class {
      decode() {
        return new Promise<void>(() => {})
      }
    },
  )
})

afterEach(() => {
  cleanup()
  vi.useRealTimers()
  vi.unstubAllGlobals()
  otherCache.clear()
  localStorage.clear()
})

function subject(id: number): Subject {
  return {
    id,
    name: `Subject ${id}`,
    name_cn: '',
    type: SubjectType.anime,
    images: {
      large: `/cover-${id}.jpg`,
      small: `/backdrop-${id}.jpg`,
      grid: '',
      medium: '',
      common: '',
    },
    date: null,
    platform: '',
    summary: '',
    infobox: [],
    ratingCount: { 1: 0, 2: 0, 3: 0, 4: 0, 5: 0, 6: 0, 7: 0, 8: 0, 9: 0, 10: 0 },
    rating: { rank: 0, total: 0, score: 0 },
    tags: [],
    total_episodes: 0,
    collection: { on_hold: 0, dropped: 0, wish: 0, collect: 0, doing: 0 },
    eps: 0,
    volumes: 0,
    series: false,
    locked: false,
    nsfw: false,
    last_update_at: new Date(),
  }
}

function preview(item: Subject): TopList {
  const { id, name, name_cn, type, images, rating, nsfw } = item
  return {
    SubjectId: String(id),
    subject: { id, name, nameCN: name_cn, type, images, rating, nsfw },
  }
}

function fixture(data: HeroData, userId: string | null = null) {
  const store = createStore()
  store.set(userIdAtom, userId)
  const router = createMemoryRouter([{ path: '/', element: <HomeHero /> }])
  const page = (data: HeroData) => (
    <Provider store={store}>
      <HeroDataContext.Provider value={data}>
        <RouterProvider router={router} />
      </HeroDataContext.Provider>
    </Provider>
  )
  const view = render(page(data))
  return { ...view, store, setData: (data: HeroData) => view.rerender(page(data)) }
}

const carouselRole = { name: '热门条目' }

test('shows the first rankings while other categories, details, and covers are still loading', () => {
  const first = subject(1)
  const game = { ...subject(2), type: SubjectType.game }
  const { setData } = fixture({ lists: { anime: [preview(first)] } })

  const banner = screen.getByRole('region', carouselRole)
  const slide = banner.querySelector('a[href="/subject/1"]')
  expect(slide?.textContent).toContain('动画热门 #1')
  expect(slide?.querySelector('img')?.getAttribute('src')).toBe(first.images.large)

  setData({
    lists: { anime: [preview(first)], game: [preview(game)] },
    details: [{ ...first, summary: 'Details after the first paint' }],
  })
  expect(screen.getByRole('region', carouselRole)).toBe(banner)
  expect(banner.querySelector('a[href="/subject/1"]')).toBe(slide)
  expect(slide?.textContent).toContain('Details after the first paint')
  expect(banner.querySelector('a[href="/subject/2"]')?.textContent).toContain('游戏热门 #1')
})

test('recovers previews from old ID-only caches as details arrive', () => {
  const item = subject(3)
  const lists = { anime: [{ SubjectId: '3' }] }
  const { setData } = fixture({ lists })

  expect(screen.queryByRole('region', carouselRole)).toBeNull()
  setData({ lists, details: [item] })
  expect(screen.getByRole('region', carouselRole).querySelector('img')?.getAttribute('src')).toBe(
    item.images.large,
  )
})

test('retains the banner during refresh and clears it when the account changes', () => {
  const item = { ...subject(5), nsfw: true }
  const { setData, store } = fixture({ lists: { anime: [preview(item)] } }, '123')
  const banner = screen.getByRole('region', carouselRole)
  setData({ lists: {} })
  expect(screen.getByRole('region', carouselRole)).toBe(banner)

  act(() => store.set(userIdAtom, null))
  expect(screen.queryByRole('region', carouselRole)).toBeNull()
  setData({ lists: { anime: [preview(item)] } })
  expect(screen.queryByRole('region', carouselRole)).toBeNull()
})
