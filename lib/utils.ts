import { clsx, type ClassValue } from "clsx"
import { twMerge } from "tailwind-merge"

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs))
}

/** Select a committed zero after mouseup so the next keystroke replaces it. */
export function selectZeroDraft(el: HTMLInputElement) {
  const run = () => {
    if (el.value === "0" || el.value === "0.0" || el.value === "0.00") el.select()
  }
  run()
  requestAnimationFrame(run)
}
