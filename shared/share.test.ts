import { describe, expect, test } from 'bun:test'
import { referenceRobot, subsystemRobot, swerveRobot } from './engine/fixtures'
import { competitionRobot, kitbotRobot, mechanismRobot, swervePairRobot } from './engine/guideSchematics'
import { emptyProject } from './project'
import { decodeShare, encodeShare, shareData } from './share'

const fixtures = [emptyProject, referenceRobot, swerveRobot, subsystemRobot, kitbotRobot, mechanismRobot, swervePairRobot, competitionRobot]
const turkish = { ...emptyProject(), name: 'Şüpürge İğdesi Çöğ ıı' }
const b64 = (s: string) => btoa(s).replaceAll('+', '-').replaceAll('/', '_').replace(/=+$/, '')

describe('share links', () => {
  test.each([...fixtures.map(f => f()), turkish])('round-trips $name, compressed and not', async (p) => {
    for (const compress of [true, false]) {
      const data = await encodeShare(p, compress)
      expect(data).toMatch(/^\.?[\w-]+$/)
      expect(await decodeShare(data)).toEqual(JSON.parse(JSON.stringify(p)))
    }
  })

  test('compression shortens a real robot', async () => {
    expect((await encodeShare(swerveRobot())).length).toBeLessThan((await encodeShare(swerveRobot(), false)).length / 3)
  })

  test('reads the data out of the hash only', () => {
    expect(shareData('#p=abc')).toBe('abc')
    expect(shareData('#x=1')).toBeUndefined()
    expect(shareData('')).toBeUndefined()
  })

  const bad = (name: string, data: string | Promise<string>) => test(`rejects ${name} with a message`, async () => {
    await expect(decodeShare(await data)).rejects.toThrow(/\S/)
  })
  bad('an empty link', '')
  bad('text that is not base64', '!!!')
  bad('random bytes', 'AAAAAAAAAAAA')
  bad('a truncated link', encodeShare(swerveRobot()).then(s => s.slice(0, s.length / 2)))
  bad('JSON that is not a project', `.${b64('{"version":1}')}`)
  bad('an unknown part', `.${b64(JSON.stringify({ ...emptyProject(), nodes: [{ id: 'a', device: '__proto__', x: 0, y: 0, rotation: 0 }] }))}`)
  bad('a part far off the canvas', encodeShare({ ...emptyProject(), nodes: [{ id: 'a', device: 'rsl', x: 1e9, y: 0, rotation: 0 }] }))
  bad('a decompression bomb', encodeShare({ ...emptyProject(), name: 'a'.repeat(5_000_000) }))
  bad('an oversized link', 'A'.repeat(500_000))
})
