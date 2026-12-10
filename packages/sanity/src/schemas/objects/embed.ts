import { defineField } from 'sanity'

import { fileExtension } from '../../file'
import { embedKnobs } from '../../knobs/embed'
import { defineSharedObject } from './defineSharedObject'

/** What every current browser plays. A `.mov` off a phone is usually HEVC, which most do not. */
const VIDEO_EXTENSIONS = ['mp4', 'm4v', 'webm']

/** Sanity serves the upload whole, at one quality, to every visitor who plays it. */
const MAX_VIDEO_MB = 100

type EmbedValue = { url?: string; file?: unknown } | undefined

const hasFile = (parent: unknown) => fileExtension((parent as EmbedValue)?.file) !== null
const withoutFile = ({ parent }: { parent?: unknown }) => !hasFile(parent)

/** One source: a link or an upload. Reported on the link, the first field in the form. */
export function oneVideoSource(url: string | undefined, parent: unknown): true | string {
  if (hasFile(parent)) {
    return url ? 'Remove the link or the file. With both, the file is the one that plays.' : true
  }
  return url ? true : 'Paste a link to the video, or upload a file below.'
}

export function playableVideo(file: unknown): true | string {
  const extension = fileExtension(file)
  if (extension === null || VIDEO_EXTENSIONS.includes(extension)) return true
  return `A .${extension} file does not play in every browser. Export it as an MP4 (H.264) and upload that.`
}

/** Asked only beside a video file: without one the field is hidden, and an editor cannot fix it. */
export function webVttCaptions(file: unknown, parent: unknown): true | string {
  if (!hasFile(parent)) return true
  const extension = fileExtension(file)
  return extension === null || extension === 'vtt' || 'Captions must be a WebVTT file (.vtt).'
}

/**
 * A video in the flow: a link to one, or an uploaded file. The site plays a
 * link in its host's player and a file in the browser's own.
 */
export const embed = defineSharedObject({
  knobs: embedKnobs,
  description:
    'A video in the flow of an article or a column, with an optional line under it. Paste a YouTube or Vimeo link for anything long; upload a file for a short clip.',
  fields: [
    defineField({
      name: 'url',
      title: 'Link',
      type: 'url',
      description: 'Video or oEmbed URL (YouTube, Vimeo, …). Or upload a file below.',
      validation: (rule) => rule.custom((value, { parent }) => oneVideoSource(value, parent)),
    }),
    defineField({
      name: 'file',
      title: 'Video file',
      type: 'file',
      options: { accept: 'video/mp4,video/webm,.m4v' },
      description: `An MP4 or WebM, up to ${MAX_VIDEO_MB} MB. Best for short clips of a few megabytes: the file is served as it is, whatever the visitor’s connection. Put longer videos on YouTube or Vimeo and paste the link.`,
      validation: (rule) =>
        rule.custom(async (value, { getClient }) => {
          const playable = playableVideo(value)
          const ref = value?.asset?._ref
          if (playable !== true || !ref) return playable
          const size = await getClient({ apiVersion: '2026-07-01' }).fetch<number | null>(
            '*[_id == $ref][0].size',
            { ref },
          )
          return (size ?? 0) <= MAX_VIDEO_MB * 1024 * 1024
            ? true
            : `This file is over ${MAX_VIDEO_MB} MB. Compress it, or put it on YouTube or Vimeo and paste the link.`
        }),
    }),
    defineField({
      name: 'poster',
      title: 'Poster image',
      type: 'image',
      options: { hotspot: true },
      description:
        'The still shown before the video plays. Without one, visitors see a blank frame or the first frame.',
      hidden: withoutFile,
    }),
    defineField({
      name: 'closedCaptions',
      title: 'Closed captions',
      type: 'file',
      options: { accept: '.vtt,text/vtt' },
      description:
        'A WebVTT file (.vtt) with the spoken words and important sounds. Add one to any video with speech.',
      hidden: withoutFile,
      validation: (rule) => rule.custom((value, { parent }) => webVttCaptions(value, parent)),
    }),
    defineField({
      name: 'autoplay',
      title: 'Plays by itself, looping, with no controls',
      type: 'boolean',
      initialValue: false,
      description:
        'It starts without sound when it comes on screen, and stops when it leaves. A click pauses it and brings the controls. Off, it has controls and plays when a visitor presses play. It never starts by itself for a visitor who asks for reduced motion.',
      hidden: withoutFile,
    }),
    defineField({
      name: 'caption',
      type: 'string',
      description: 'Shown under the video, and names it for people who use a screen reader.',
    }),
    'size',
  ],
  preview: {
    select: {
      caption: 'caption',
      url: 'url',
      filename: 'file.asset.originalFilename',
      media: 'poster',
    },
    prepare: ({ caption, url, filename, media }) => ({
      title: caption || filename || url || 'Video / embed',
      subtitle: caption ? filename || url : undefined,
      media,
    }),
  },
})
