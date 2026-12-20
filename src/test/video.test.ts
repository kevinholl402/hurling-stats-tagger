import { describe, expect, it } from 'vitest'
import { youtubeId } from '../lib/video'

describe('youtubeId', () => {
  const id = 'VQS4nQRwEss'
  it.each([
    `https://www.youtube.com/watch?v=${id}`,
    `https://www.youtube.com/watch?v=${id}&t=120s`,
    `https://youtu.be/${id}?si=abc`,
    `youtu.be/${id}`,
    `https://m.youtube.com/watch?v=${id}`,
    `https://www.youtube.com/live/${id}`,
    `https://www.youtube.com/embed/${id}`,
    `https://www.youtube.com/shorts/${id}`,
    id,
  ])('reads %s', link => expect(youtubeId(link)).toBe(id))

  it.each(['', 'not a link', 'https://www.hudl.com/video/3/123/abc', 'https://www.youtube.com/channel/UC123'])('rejects %s', link =>
    expect(youtubeId(link)).toBeNull())
})
