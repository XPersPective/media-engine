import { z } from 'zod'

// Physical design size is independent of projected screen size. Invisible
// items keep their last state. No assumption about species, age or art style.
const label = z.string().trim().min(1).max(240)
const observation = z
  .object({
    size: z.number().finite().positive(),
    state: label,
    change: z.string().trim().min(4).max(500).optional(),
  })
  .strict()
export const ledgerSchema = z
  .array(
    z
      .object({
        id: label,
        unit: label,
        reference: label,
        byShot: z.array(observation).min(1).max(1000),
      })
      .strict(),
  )
  .min(1)
  .max(500)

export function checkContinuity(ledger, count) {
  if (count < 2 && ledger === undefined) return
  if (!ledger) throw Error('Çok planlı video için continuityLedger gerekli')
  const ids = new Set()
  for (const item of ledgerSchema.parse(ledger)) {
    if (ids.has(item.id)) throw Error('Yinelenen varlık: ' + item.id)
    ids.add(item.id)
    if (item.byShot.length !== count)
      throw Error(item.id + ': her plan için tam bir kayıt gerekli')
    for (let i = 1; i < count; i++) {
      const previous = item.byShot[i - 1],
        current = item.byShot[i]
      if (
        (previous.size !== current.size || previous.state !== current.state) &&
        !current.change
      )
        throw Error(
          item.id +
            ' / plan ' +
            (i + 1) +
            ': gerekçesiz dünya ölçüsü veya durum değişimi',
        )
    }
  }
}
