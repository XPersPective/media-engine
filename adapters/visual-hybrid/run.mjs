import { browserRender, renderSchema } from '../../core/stage.mjs'

export const needs = ['chrome', 'ffprobe', 'ffmpeg']
export const operations = { render: renderSchema }

export async function execute(_op, params, ctx) {
  const { requireWorker } = await import('../../core/engine.mjs')
  requireWorker(ctx, 'visual-hybrid', _op, params)
  return browserRender('hybrid', params, ctx)
}
