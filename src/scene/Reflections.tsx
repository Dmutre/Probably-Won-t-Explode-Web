import { useThree } from '@react-three/fiber'
import { useEffect } from 'react'
import { BackSide, BoxGeometry, Mesh, MeshBasicMaterial, PMREMGenerator, Scene } from 'three'
import { type GradientStop, gradientSphere } from './gradientSphere'

export type ReflectedLight = {
  readonly position: readonly [number, number, number]
  readonly size: readonly [number, number, number]
  readonly color: string
  /** Above 1 it shines on metal like a lamp or a window. */
  readonly brightness: number
}

type ReflectionsProps = {
  readonly stops: readonly GradientStop[]
  readonly lights: readonly ReflectedLight[]
  readonly intensity: number
}

/**
 * Something for metal to reflect: without surroundings, metallic materials render almost black. A tiny
 * painted room is rendered once into an environment map, so there is no HDR file to download. Pass constant
 * `stops` and `lights`: a new array renders the map again.
 */
export function Reflections({ stops, lights, intensity }: ReflectionsProps) {
  const gl = useThree((state) => state.gl)
  const scene = useThree((state) => state.scene)

  useEffect(() => {
    const room = new Scene()
    const walls = new Mesh(
      gradientSphere(stops),
      new MeshBasicMaterial({ vertexColors: true, side: BackSide, toneMapped: false }),
    )
    walls.scale.setScalar(20)
    room.add(walls)
    const lamps = lights.map((light) => {
      const material = new MeshBasicMaterial({ color: light.color, toneMapped: false })
      material.color.multiplyScalar(light.brightness)
      const lamp = new Mesh(new BoxGeometry(...light.size), material)
      lamp.position.set(...light.position)
      room.add(lamp)
      return lamp
    })
    const generator = new PMREMGenerator(gl)
    const target = generator.fromScene(room, 0.03)
    scene.environment = target.texture
    scene.environmentIntensity = intensity
    generator.dispose()
    for (const mesh of [walls, ...lamps]) {
      mesh.geometry.dispose()
      mesh.material.dispose()
    }
    return () => {
      scene.environment = null
      target.dispose()
    }
  }, [gl, scene, stops, lights, intensity])
  return null
}
