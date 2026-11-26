export function hexToRgb(hex: string): [number, number, number] {
  const value = hex.replace('#', '')
  const full = value.length === 3
    ? value.split('').map((char) => char + char).join('')
    : value
  const number = Number.parseInt(full, 16)
  if (Number.isNaN(number)) return [47, 107, 255]
  return [(number >> 16) & 255, (number >> 8) & 255, number & 255]
}

export function rgbToHex(rgb: [number, number, number]): string {
  return `#${rgb.map((value) => value.toString(16).padStart(2, '0')).join('')}`
}

export function applyBrandColor(hex: string): void {
  const [r, g, b] = hexToRgb(hex)
  document.documentElement.style.setProperty('--brand-rgb', `${r} ${g} ${b}`)
  document.querySelector('meta[name="theme-color"]')?.setAttribute('content', hex)
}
