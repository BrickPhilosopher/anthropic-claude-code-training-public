import { randomInt } from "node:crypto"
import { CARD_BIN } from "@/data/cards"

/**
 * Card number generation. Server only: a number produced in the browser is a
 * bug. Every number uses the 4242 test BIN and carries a valid Luhn digit.
 */

const CARD_LENGTH = 16

/** The Luhn check digit to append to a string of digits. */
export function luhnCheckDigit(partial: string): string {
  let sum = 0
  for (let i = 0; i < partial.length; i++) {
    let digit = Number(partial[partial.length - 1 - i])
    if (i % 2 === 0) {
      digit *= 2
      if (digit > 9) digit -= 9
    }
    sum += digit
  }
  return String((10 - (sum % 10)) % 10)
}

/** True when the string is all digits and its last digit is a valid Luhn check. */
export function isLuhnValid(number: string): boolean {
  if (number.length < 2 || !/^\d+$/.test(number)) return false
  return luhnCheckDigit(number.slice(0, -1)) === number.slice(-1)
}

/** A fresh 16-digit test number: BIN, crypto-random body, Luhn check digit. */
export function generateCardNumber(): string {
  let partial = CARD_BIN
  while (partial.length < CARD_LENGTH - 1) {
    partial += String(randomInt(10))
  }
  return partial + luhnCheckDigit(partial)
}
