<script setup lang="ts">
/**
 * 等距柱状全景查看器：拖拽旋转视角，滚轮缩放 FOV。
 * 纯 WebGL，无 three.js 依赖。
 */
import { onBeforeUnmount, onMounted, ref, watch } from 'vue'

const props = defineProps<{
  imageUrl: string
}>()

const rootRef = ref<HTMLElement | null>(null)
const canvasRef = ref<HTMLCanvasElement | null>(null)

let gl: WebGLRenderingContext | null = null
let program: WebGLProgram | null = null
let texture: WebGLTexture | null = null
let anim = 0
let dragging = false
let lastX = 0
let lastY = 0
let yaw = 0
let pitch = 0
let fov = 75 * (Math.PI / 180)
let resizeObs: ResizeObserver | null = null
let imageLoaded = false

const VERT = `
attribute vec2 a_pos;
varying vec2 v_uv;
void main() {
  v_uv = a_pos * 0.5 + 0.5;
  gl_Position = vec4(a_pos, 0.0, 1.0);
}
`

const FRAG = `
precision mediump float;
varying vec2 v_uv;
uniform sampler2D u_tex;
uniform vec2 u_resolution;
uniform float u_yaw;
uniform float u_pitch;
uniform float u_fov;
const float PI = 3.14159265359;

void main() {
  vec2 ndc = (v_uv * 2.0 - 1.0);
  ndc.x *= u_resolution.x / u_resolution.y;
  float tanHalf = tan(u_fov * 0.5);
  vec3 dir = normalize(vec3(ndc.x * tanHalf, ndc.y * tanHalf, -1.0));

  float cy = cos(u_yaw);
  float sy = sin(u_yaw);
  float cp = cos(u_pitch);
  float sp = sin(u_pitch);
  // pitch then yaw
  vec3 d1 = vec3(dir.x, dir.y * cp - dir.z * sp, dir.y * sp + dir.z * cp);
  vec3 d = vec3(d1.x * cy - d1.z * sy, d1.y, d1.x * sy + d1.z * cy);

  float lon = atan(d.x, -d.z);
  float lat = asin(clamp(d.y, -1.0, 1.0));
  vec2 uv = vec2(lon / (2.0 * PI) + 0.5, lat / PI + 0.5);
  gl_FragColor = texture2D(u_tex, uv);
}
`

function createShader(type: number, source: string) {
  if (!gl) return null
  const shader = gl.createShader(type)
  if (!shader) return null
  gl.shaderSource(shader, source)
  gl.compileShader(shader)
  if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) {
    console.error(gl.getShaderInfoLog(shader))
    gl.deleteShader(shader)
    return null
  }
  return shader
}

function initGl() {
  const canvas = canvasRef.value
  if (!canvas) return false
  gl = canvas.getContext('webgl', { antialias: true, alpha: false })
  if (!gl) return false

  const vs = createShader(gl.VERTEX_SHADER, VERT)
  const fs = createShader(gl.FRAGMENT_SHADER, FRAG)
  if (!vs || !fs) return false

  program = gl.createProgram()
  if (!program) return false
  gl.attachShader(program, vs)
  gl.attachShader(program, fs)
  gl.linkProgram(program)
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
    console.error(gl.getProgramInfoLog(program))
    return false
  }
  gl.useProgram(program)

  const buf = gl.createBuffer()
  gl.bindBuffer(gl.ARRAY_BUFFER, buf)
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW)
  const loc = gl.getAttribLocation(program, 'a_pos')
  gl.enableVertexAttribArray(loc)
  gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0)

  texture = gl.createTexture()
  gl.bindTexture(gl.TEXTURE_2D, texture)
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE)
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE)
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR)
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR)
  // placeholder pixel until image loads
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, 1, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array([20, 22, 28, 255]))
  return true
}

function loadTexture(url: string) {
  if (!gl || !texture) return
  imageLoaded = false
  const img = new Image()
  img.crossOrigin = 'anonymous'
  img.onload = () => {
    if (!gl || !texture) return
    gl.bindTexture(gl.TEXTURE_2D, texture)
    gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, 1)
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, img)
    imageLoaded = true
    draw()
  }
  img.onerror = () => {
    console.error('[panorama] failed to load', url)
  }
  img.src = url
}

function resize() {
  const canvas = canvasRef.value
  const root = rootRef.value
  if (!canvas || !root || !gl) return
  const dpr = Math.min(window.devicePixelRatio || 1, 2)
  const w = Math.max(1, Math.floor(root.clientWidth * dpr))
  const h = Math.max(1, Math.floor(root.clientHeight * dpr))
  if (canvas.width !== w || canvas.height !== h) {
    canvas.width = w
    canvas.height = h
  }
  gl.viewport(0, 0, w, h)
}

function draw() {
  if (!gl || !program) return
  resize()
  gl.useProgram(program)
  gl.uniform2f(gl.getUniformLocation(program, 'u_resolution'), gl.drawingBufferWidth, gl.drawingBufferHeight)
  gl.uniform1f(gl.getUniformLocation(program, 'u_yaw'), yaw)
  gl.uniform1f(gl.getUniformLocation(program, 'u_pitch'), pitch)
  gl.uniform1f(gl.getUniformLocation(program, 'u_fov'), fov)
  gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4)
}

function loop() {
  draw()
  anim = requestAnimationFrame(loop)
}

function onPointerDown(ev: PointerEvent) {
  dragging = true
  lastX = ev.clientX
  lastY = ev.clientY
  canvasRef.value?.setPointerCapture(ev.pointerId)
}

function onPointerMove(ev: PointerEvent) {
  if (!dragging) return
  const dx = ev.clientX - lastX
  const dy = ev.clientY - lastY
  lastX = ev.clientX
  lastY = ev.clientY
  const sens = fov / (canvasRef.value?.clientHeight || 400)
  yaw -= dx * sens
  pitch = Math.max(-Math.PI / 2 + 0.05, Math.min(Math.PI / 2 - 0.05, pitch + dy * sens))
}

function onPointerUp(ev: PointerEvent) {
  dragging = false
  try {
    canvasRef.value?.releasePointerCapture(ev.pointerId)
  } catch {
    /* ignore */
  }
}

function onWheel(ev: WheelEvent) {
  ev.preventDefault()
  const next = fov * (ev.deltaY > 0 ? 1.06 : 0.94)
  fov = Math.max(30 * (Math.PI / 180), Math.min(100 * (Math.PI / 180), next))
}

onMounted(() => {
  if (!initGl()) return
  loadTexture(props.imageUrl)
  resizeObs = new ResizeObserver(() => draw())
  if (rootRef.value) resizeObs.observe(rootRef.value)
  anim = requestAnimationFrame(loop)
})

watch(
  () => props.imageUrl,
  (url) => {
    yaw = 0
    pitch = 0
    fov = 75 * (Math.PI / 180)
    loadTexture(url)
  },
)

onBeforeUnmount(() => {
  cancelAnimationFrame(anim)
  resizeObs?.disconnect()
  if (gl && texture) gl.deleteTexture(texture)
  if (gl && program) gl.deleteProgram(program)
  gl = null
})
</script>

<template>
  <div ref="rootRef" class="ff-pano-viewer">
    <canvas
      ref="canvasRef"
      class="ff-pano-canvas"
      @pointerdown="onPointerDown"
      @pointermove="onPointerMove"
      @pointerup="onPointerUp"
      @pointercancel="onPointerUp"
      @wheel="onWheel"
    />
  </div>
</template>

<style scoped>
.ff-pano-viewer {
  position: relative;
  width: 100%;
  height: 100%;
  min-height: 240px;
  overflow: hidden;
  background: #0b0d12;
  touch-action: none;
  cursor: grab;
}
.ff-pano-viewer:active {
  cursor: grabbing;
}
.ff-pano-canvas {
  width: 100%;
  height: 100%;
  display: block;
}
</style>
