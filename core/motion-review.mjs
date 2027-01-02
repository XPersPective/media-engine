import { spawn } from 'node:child_process'

// Diagnostics, not an aesthetic score. Compare decoded adjacent frames only
// inside a shot. A cut, a static hold and a fast gesture have different intent.
export function motionReview(shots, pixels) {
  let frame = 0,
    index = 0,
    previous,
    quiet = 0
  const results = shots.map(({ id, start, end }) => ({
    id,
    start,
    end,
    pairs: 0,
    largestChange: 0,
    at: null,
    longestQuietFrames: 1,
  }))
  return {
    add(gray) {
      if (gray.length !== pixels) throw Error('Eksik kare')
      if (frame === results[index]?.end) {
        index++
        previous = undefined
        quiet = 0
      }
      const shot = results[index]
      if (!shot || frame < shot.start || frame >= shot.end)
        throw Error('Plan aralığı dışında kare')
      if (previous) {
        let total = 0
        for (let i = 0; i < pixels; i++)
          total += Math.abs(gray[i] - previous[i])
        const delta = total / pixels
        shot.pairs++
        if (delta > shot.largestChange) {
          shot.largestChange = delta
          shot.at = frame
        }
        // Average 8-bit luma delta <=1 is a cue to inspect a possible hold.
        quiet = delta <= 1 ? quiet + 1 : 0
        shot.longestQuietFrames = Math.max(shot.longestQuietFrames, quiet + 1)
      }
      previous = gray
      frame++
    },
    finish() {
      if (frame !== results.at(-1)?.end)
        throw Error('Çözülen kare sayısı uyuşmuyor')
      return results
    },
  }
}

export async function inspectMotion(file, plan) {
  const width = 160,
    height = Math.max(1, Math.round((width * plan.height) / plan.width))
  const pixels = width * height
  const review = motionReview(plan.shots, pixels)
  const child = spawn(
    'ffmpeg',
    [
      '-nostdin',
      '-v',
      'error',
      '-i',
      file,
      '-map',
      '0:v:0',
      '-vf',
      'scale=' + width + ':' + height + ':flags=area',
      '-fps_mode',
      'passthrough',
      '-pix_fmt',
      'gray',
      '-f',
      'rawvideo',
      'pipe:1',
    ],
    { windowsHide: true, stdio: ['ignore', 'pipe', 'inherit'] },
  )
  const done = new Promise((resolve) => {
    child.once('error', () => resolve(-1))
    child.once('close', resolve)
  })
  let rest = Buffer.alloc(0)
  try {
    for await (const chunk of child.stdout) {
      rest = Buffer.concat([rest, chunk])
      while (rest.length >= pixels) {
        review.add(rest.subarray(0, pixels))
        rest = rest.subarray(pixels)
      }
    }
    if ((await done) !== 0 || rest.length)
      throw Error('Hareket taraması tamamlanamadı')
    return { width, height, shots: review.finish() }
  } finally {
    if (child.exitCode === null) child.kill()
  }
}
