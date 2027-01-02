import fs from 'node:fs/promises'
import path from 'node:path'
import { run } from '../../core/system.mjs'
import {
  frameName,
  renderSchema,
  renderSettings,
  renderStageFrames,
  saveRender,
  withFrameDirectory,
} from '../../core/stage.mjs'

export const needs = ['chrome', 'blender', 'ffprobe', 'ffmpeg']
export const operations = { render: renderSchema }

function freezeShot(shot, time, duration) {
  const t = Math.max(0, Math.min(1, (time - shot.t0) / (shot.t1 - shot.t0)))
  const mix = t < 0.5 ? 4 * t ** 3 : 1 - (-2 * t + 2) ** 3 / 2
  const interpolate = (start, end) =>
    start.map((coordinate, i) => coordinate + (end[i] - coordinate) * mix)
  const camera = interpolate(shot.camFrom, shot.camTo)
  const target = interpolate(shot.lookFrom, shot.lookTo)
  return {
    ...shot,
    t0: 0,
    t1: duration,
    camFrom: camera,
    camTo: camera,
    lookFrom: target,
    lookTo: target,
  }
}

export async function execute(_op, params, ctx) {
  const { requireWorker } = await import('../../core/engine.mjs')
  requireWorker(ctx, 'visual-blender', _op, params)
  const settings = await renderSettings(params)
  const { cfg, width, height, frames, format, at } = settings
  return withFrameDirectory(ctx, async (directory) => {
    const actorFrames = path.join(directory, 'characters')
    const blenderFrames = path.join(directory, 'blender')
    await fs.mkdir(actorFrames)
    await renderStageFrames(settings, 'export_char', ctx, (i) =>
      path.join(actorFrames, frameName(i)),
    )

    const duration = frames / cfg.fps
    const selectedShot =
      cfg.shots.find((shot) => at < shot.t1) ?? cfg.shots.at(-1)
    const blenderScene = {
      ...cfg,
      width,
      height,
      duration,
      actors: {
        ...cfg.actors,
        stage: {
          ...cfg.actors.stage,
          ground: (cfg.actors.stage.ground * height) / cfg.height,
        },
      },
      shots:
        format === 'png'
          ? [freezeShot(selectedShot, at, duration)]
          : cfg.shots.filter(
              (shot, index) => index === 0 || shot.t0 < duration,
            ),
    }
    const sceneFile = path.join(directory, 'scene.json')
    await fs.writeFile(sceneFile, JSON.stringify(blenderScene))
    await run(
      'blender',
      [
        '--background',
        '--python-exit-code',
        '1',
        '--python',
        path.join(import.meta.dirname, 'blender_render.py'),
        '--',
        sceneFile,
        actorFrames,
        blenderFrames,
        '--skills=-',
      ],
      { ...ctx, input: JSON.stringify(ctx.exportGrant) },
    )
    return saveRender(settings, path.join(blenderFrames, 'b_%04d.jpg'), ctx, 1)
  })
}
