import { useEffect, useMemo } from 'react'
import { CanvasTexture, SRGBColorSpace } from 'three'
import { palette } from '../ui/palette'

const TEXTURE_PX = { width: 256, height: 160 } as const

type SignProps = {
  readonly position: readonly [number, number, number]
  /** Numbers and units only: the same in every language. */
  readonly text: string
  readonly color: string
  readonly textColor: string
}

/** A roadside board on two legs, readable for a driver coming along +z. */
export function Sign({ position, text, color, textColor }: SignProps) {
  const texture = useMemo(() => {
    const canvas = document.createElement('canvas')
    Object.assign(canvas, TEXTURE_PX)
    const pen = canvas.getContext('2d')
    if (pen) {
      pen.fillStyle = color
      pen.fillRect(0, 0, canvas.width, canvas.height)
      pen.strokeStyle = textColor
      pen.lineWidth = 8
      pen.strokeRect(10, 10, canvas.width - 20, canvas.height - 20)
      pen.fillStyle = textColor
      pen.font = '800 96px system-ui, sans-serif'
      pen.textAlign = 'center'
      pen.textBaseline = 'middle'
      pen.fillText(text, canvas.width / 2, canvas.height / 2 + 6)
    }
    const result = new CanvasTexture(canvas)
    result.colorSpace = SRGBColorSpace
    result.anisotropy = 4
    return result
  }, [text, color, textColor])
  useEffect(() => () => texture.dispose(), [texture])

  return (
    <group position={[...position]}>
      {[-0.6, 0.6].map((x) => (
        <mesh key={x} position={[x, 0.8, 0.05]} castShadow>
          <boxGeometry args={[0.08, 1.6, 0.08]} />
          <meshStandardMaterial color={palette.wallTrim} flatShading />
        </mesh>
      ))}
      <mesh position={[0, 2, 0.05]} castShadow>
        <boxGeometry args={[1.9, 1.2, 0.08]} />
        <meshStandardMaterial color={palette.wallTrim} flatShading />
      </mesh>
      <mesh position={[0, 2, 0]} rotation={[0, Math.PI, 0]}>
        <planeGeometry args={[1.8, 1.1]} />
        <meshStandardMaterial map={texture} roughness={0.8} />
      </mesh>
    </group>
  )
}
