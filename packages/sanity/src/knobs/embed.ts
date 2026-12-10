import { defineObjectKnobs, knob } from '@o3/block-spec'

export const embedKnobs = defineObjectKnobs({
  type: 'embed',
  title: 'Video / embed',
  knobs: [
    knob({
      name: 'size',
      title: 'Size',
      description:
        'How wide the video is in an article. Default matches the text. Large and Huge extend past it on screens with room. In a layout column the video always fills the column.',
      options: ['default', 'large', 'huge'],
      initialValue: 'default',
    }),
  ],
})
