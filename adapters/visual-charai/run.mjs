import { browserRender, renderSchema } from '../../core/stage.mjs'

export const needs = ['chrome', 'ffprobe', 'ffmpeg']
export const operations = { render: renderSchema }

export async function execute(_op, params, ctx) {
  return browserRender('export_char', params, ctx)
}
