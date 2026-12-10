import { clsx, type ClassValue } from "clsx"
import { twMerge } from "tailwind-merge"

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs))
}

/** Conta palavras igual ao backend (split por whitespace, ignora vazios) */
export function countWords(text: string): number {
  return text.trim().split(/\s+/).filter(Boolean).length
}