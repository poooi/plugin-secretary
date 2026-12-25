import { css } from 'styled-components'

// Zero-dependency alpha color helper replacing `polished`'s `rgba()` so the
// plugin bundle drops both `polished` and `@babel/runtime`.
export const withAlpha = (color: string, alpha: number): string => {
  const clamped = Math.min(1, Math.max(0, alpha))
  const value = color.trim()

  if (value.startsWith('#')) {
    const hex = value.slice(1)
    if (hex.length === 3 || hex.length === 4) {
      const r = parseInt(hex[0] + hex[0], 16)
      const g = parseInt(hex[1] + hex[1], 16)
      const b = parseInt(hex[2] + hex[2], 16)
      return `rgba(${r}, ${g}, ${b}, ${clamped})`
    }
    if (hex.length === 6 || hex.length === 8) {
      const r = parseInt(hex.slice(0, 2), 16)
      const g = parseInt(hex.slice(2, 4), 16)
      const b = parseInt(hex.slice(4, 6), 16)
      return `rgba(${r}, ${g}, ${b}, ${clamped})`
    }
  }

  const rgbMatch = /^rgba?\(\s*(\d+)\s*,\s*(\d+)\s*,\s*(\d+)/i.exec(value)
  if (rgbMatch) {
    return `rgba(${rgbMatch[1]}, ${rgbMatch[2]}, ${rgbMatch[3]}, ${clamped})`
  }

  return value
}

// Follows poi's vibrant surface variables (`--poi-background-color` and
// `--bp-surface-background-color-default-*`) with flat theme fallbacks so
// both standard and translucent/vibrant poi windows render cleanly.

export const poiSurface = (fallback: string) => css`
  background-color: var(--poi-background-color, ${fallback});
  backdrop-filter: blur(12px);
`

export const controlSurface = (
  state: 'rest' | 'hover' | 'active',
  fallback: string,
) => css`
  background-color: var(
    --bp-surface-background-color-default-${state},
    ${fallback}
  );
`

export const scrollbarStyle = css`
  &::-webkit-scrollbar {
    width: 8px;
    height: 8px;
  }

  &::-webkit-scrollbar-track {
    background: transparent;
  }

  &::-webkit-scrollbar-thumb {
    background: ${(props) =>
      props.theme.variant === 'light'
        ? props.theme.GRAY4
        : props.theme.GRAY1};
    border-radius: 4px;
    border: 2px solid transparent;
    background-clip: content-box;

    &:hover {
      background: ${(props) =>
        props.theme.variant === 'light'
          ? props.theme.GRAY2
          : props.theme.GRAY3};
      background-clip: content-box;
    }
  }

  scrollbar-width: thin;
  scrollbar-color: ${(props) =>
      props.theme.variant === 'light'
        ? props.theme.GRAY4
        : props.theme.GRAY1}
    transparent;
`
