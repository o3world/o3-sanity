import { describe, expect, it } from 'vitest'

import { oneVideoSource, playableVideo, webVttCaptions } from './embed'

const upload = (extension: string) => ({
  _type: 'file',
  asset: { _type: 'reference', _ref: `file-02d4451aea1340dd1514ec3c6322bfa40e2b5f87-${extension}` },
})
const LINK = 'https://youtu.be/aqz-KE-bpKQ'

describe('oneVideoSource', () => {
  it('passes a link alone and an upload alone', () => {
    expect(oneVideoSource(LINK, { url: LINK })).toBe(true)
    expect(oneVideoSource(undefined, { file: upload('mp4') })).toBe(true)
  })

  it('asks for a source when there is none, an emptied file field included', () => {
    expect(oneVideoSource(undefined, {})).toMatch(/upload a file/)
    expect(oneVideoSource(undefined, { file: { _type: 'file' } })).toMatch(/upload a file/)
  })

  it('asks for one to go when both are filled', () => {
    expect(oneVideoSource(LINK, { url: LINK, file: upload('mp4') })).toMatch(/Remove/)
  })
})

describe('playableVideo', () => {
  it('takes what every browser plays and names the fix for the rest', () => {
    expect(playableVideo(undefined)).toBe(true)
    for (const extension of ['mp4', 'm4v', 'webm']) {
      expect(playableVideo(upload(extension))).toBe(true)
    }
    expect(playableVideo(upload('mov'))).toMatch(/\.mov .*MP4/)
    expect(playableVideo(upload('pdf'))).toMatch(/MP4/)
  })
})

describe('webVttCaptions', () => {
  const beside = { file: upload('mp4') }

  it('takes only a .vtt beside a video', () => {
    expect(webVttCaptions(undefined, beside)).toBe(true)
    expect(webVttCaptions(upload('vtt'), beside)).toBe(true)
    expect(webVttCaptions(upload('srt'), beside)).toMatch(/WebVTT/)
  })

  it('never blocks on a leftover the form is hiding', () => {
    expect(webVttCaptions(upload('srt'), { url: LINK })).toBe(true)
  })
})
