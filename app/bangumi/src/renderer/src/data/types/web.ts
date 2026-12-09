import { type SubjectId } from '@renderer/data/types/bgm'
import type { P1SlimSubject } from './subject'

/** 主要分区 */
export type SectionPath = 'anime' | 'book' | 'music' | 'game' | 'real'

/** Top 关注列表，分区右下角 */
export type TopList = {
  SubjectId: SubjectId | undefined
  subject?: Pick<P1SlimSubject, 'id' | 'type' | 'name' | 'nameCN' | 'images' | 'rating' | 'nsfw'>
}
