import { useSubjectsInfoQuery } from '@renderer/data/hooks/db/subject'
import { useTopListQuery } from '@renderer/data/hooks/trending-subjects'
import type { Subject } from '@renderer/data/types/subject'
import type { SectionPath, TopList } from '@renderer/data/types/web'
import { useOnline } from '@renderer/hooks/use-online'
import { userIdAtom } from '@renderer/state/session'
import { useAtomValue } from 'jotai'
import { useMemo } from 'react'
import type { HeroSubject } from './hero'

export function useVisibleSubjects(ids: string[] | undefined) {
  const userId = useAtomValue(userIdAtom)
  const query = useSubjectsInfoQuery({ subjectIds: ids, enabled: !!ids })
  const subjects = useMemo(
    () =>
      ids?.length === 0
        ? []
        : query.data?.filter(
            (subject): subject is Subject => !!subject && (!!userId || !subject.nsfw),
          ),
    [ids?.length, query.data, userId],
  )
  return { query, subjects }
}

export function useTrendingSubjects(
  sectionPath: SectionPath,
  heroCount: number,
  { showPreviews = false } = {},
) {
  const online = useOnline()
  const userId = useAtomValue(userIdAtom)
  const topList = useTopListQuery(sectionPath)
  const ids = useMemo(
    () => topList.data?.map((item) => item.SubjectId).filter((id) => id !== undefined),
    [topList.data],
  )
  const { query, subjects } = useVisibleSubjects(ids)
  // Category pages and ID-only cached lists wait for the leading visible details.
  const heroSettled =
    !!query.data &&
    (!query.isFetching || query.data.slice(0, heroCount + 4).every((subject) => subject !== null))
  const previews =
    showPreviews && topList.data?.some((item) => item.subject) ? topList.data : undefined
  return {
    subjects,
    heroSubjects: previews
      ? mergeHeroSubjects(previews, query.data, !!userId).slice(0, heroCount)
      : heroSettled
        ? subjects?.slice(0, heroCount)
        : undefined,
    failed: (topList.data === undefined && (topList.isError || !online)) || query.isError,
    error: topList.error ?? query.error,
    refreshing: topList.isRefreshing,
    refetch: () => {
      void query.refetch()
      return topList.refetch()
    },
  }
}

function mergeHeroSubjects(
  ranked: TopList[],
  details: (Subject | null)[] | undefined,
  signedIn: boolean,
) {
  const detailsById = new Map(
    details?.flatMap((subject) => (subject ? [[subject.id, subject] as const] : [])),
  )
  return ranked.flatMap<HeroSubject>(({ SubjectId, subject }) => {
    const detail = detailsById.get(Number(SubjectId))
    if (!signedIn && (subject?.nsfw || detail?.nsfw)) return []
    if (detail) return [detail]
    if (!subject) return []
    return [
      {
        id: subject.id,
        type: subject.type,
        name: subject.name,
        name_cn: subject.nameCN,
        images: subject.images ?? {},
        rating: subject.rating,
      },
    ]
  })
}
