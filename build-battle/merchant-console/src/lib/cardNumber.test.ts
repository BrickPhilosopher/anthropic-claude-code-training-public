import { describe, expect, it } from "vitest"
import { generateCardNumber, isLuhnValid, luhnCheckDigit } from "./cardNumber"

/**
 * Every generated number uses the 4242 test BIN and a valid Luhn digit.
 * Nothing here may resemble a real PAN, so the only fixed vectors below are
 * the 4242 test number and the textbook Luhn example.
 */

describe("luhnCheckDigit", () => {
  it("computes the check digit for known vectors", () => {
    expect(luhnCheckDigit("424242424242424")).toBe("2")
    expect(luhnCheckDigit("7992739871")).toBe("3")
  })
})

describe("isLuhnValid", () => {
  it("accepts numbers with a correct check digit", () => {
    expect(isLuhnValid("4242424242424242")).toBe(true)
    expect(isLuhnValid("79927398713")).toBe(true)
  })

  it("rejects a number whose last digit was changed", () => {
    expect(isLuhnValid("4242424242424243")).toBe(false)
    expect(isLuhnValid("79927398710")).toBe(false)
  })

  it("rejects non-digit input", () => {
    expect(isLuhnValid("4242 4242 4242 4242")).toBe(false)
    expect(isLuhnValid("424242424242424a")).toBe(false)
    expect(isLuhnValid("")).toBe(false)
  })
})

describe("generateCardNumber", () => {
  const numbers = Array.from({ length: 200 }, () => generateCardNumber())

  it("always produces 16 digits on the 4242 test BIN", () => {
    for (const n of numbers) expect(n).toMatch(/^4242\d{12}$/)
  })

  it("always carries a valid Luhn check digit", () => {
    for (const n of numbers) expect(isLuhnValid(n)).toBe(true)
  })

  it("is random, not a constant", () => {
    expect(new Set(numbers).size).toBeGreaterThan(1)
  })
})
