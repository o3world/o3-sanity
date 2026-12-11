import { describe, expect, it } from 'vitest'

import { clientConfig } from './client'
import { fileExtension, fileUrl } from './file'

const HASH = '02d4451aea1340dd1514ec3c6322bfa40e2b5f87'
const aFile = (ref: string) => ({ _type: 'file', asset: { _type: 'reference', _ref: ref } })

describe('fileUrl', () => {
  it('builds the CDN address from the reference', () => {
    expect(fileUrl(aFile(`file-${HASH}-mp4`))).toBe(
      `https://cdn.sanity.io/files/${clientConfig.projectId}/${clientConfig.dataset}/${HASH}.mp4`,
    )
  })

  it('is null without an uploaded file', () => {
    for (const source of [null, undefined, {}, { asset: null }, aFile('image-abc-10x10-png')]) {
      expect(fileUrl(source)).toBeNull()
    }
  })
})

describe('fileExtension', () => {
  it('reads the extension off the id', () => {
    expect(fileExtension(aFile(`file-${HASH}-MP4`))).toBe('mp4')
    expect(fileExtension(null)).toBeNull()
  })
})
