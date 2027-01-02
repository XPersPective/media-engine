import { browserRender, renderSchema } from '../../core/stage.mjs'

export const needs = ['chrome', 'ffprobe', 'ffmpeg']
export const operations = { render: renderSchema }

export async function execute(_op, params, ctx) {
  const { requireWorker } = await import('../../core/engine.mjs')
  requireWorker(ctx, 'visual-charai', _op, params)
  const hasBackdrop =
    params.scene?.backdrop && params.scene.backdrop !== 'none'
      ? true
      : Boolean(params.scene?.world)
  return browserRender(hasBackdrop ? 'char_scene' : 'export_char', params, ctx)
}
