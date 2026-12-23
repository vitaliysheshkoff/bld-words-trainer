const spreadsheet = 'https://docs.google.com/spreadsheets/d/15a9tiRira4ma0gJK1PbWJIBuuQRH36kYaaIMn7zGVzI'
const sheetId = '2113355355'

export const AUDIO_EDGES_SHEET_URL = `${spreadsheet}/edit?gid=${sheetId}#gid=${sheetId}`
export const AUDIO_EDGES_CSV_URL = `${spreadsheet}/export?format=csv&gid=${sheetId}`

const rowHeader = 'X \\ Y'
const letter = /^[А-ЯЁ]$/u
const partsOfSpeech = ['adjective', 'noun', 'verb']

function parseWords(cell) {
  const words = {}
  for (const [, number, word] of cell.matchAll(/^\s*([1-3])\.[ \t]*([^\r\n]*)/gm)) {
    const value = word.trim()
    if (value && value !== '-') words[partsOfSpeech[Number(number) - 1]] = value
  }
  return words
}

export function parseAudioEdges(rows) {
  const pairs = []
  for (const row of rows) {
    const firstLetter = row[rowHeader]?.trim()
    if (!letter.test(firstLetter)) continue

    for (const [heading, value] of Object.entries(row)) {
      const secondLetter = heading.trim()
      if (!letter.test(secondLetter) || secondLetter === firstLetter) continue

      const cell = value?.trim() ?? ''
      if (cell === '-') continue

      pairs.push({
        pair: firstLetter + secondLetter,
        firstLetter,
        secondLetter,
        words: parseWords(cell)
      })
    }
  }
  return pairs
}

export function drawAudioEdgesRound(pairs, { hasAdverb, random = Math.random } = {}) {
  const lengthRoll = random()
  const size = lengthRoll < 0.1 ? 5 : lengthRoll < 0.9 ? 6 : 7
  const round = []
  let available = pairs

  while (round.length < size && available.length) {
    let candidates = available
    if (round.length === 6 && hasAdverb) {
      const withAdverb = available.filter(hasAdverb)
      if (withAdverb.length) candidates = withAdverb
    }

    const chosen = candidates[Math.floor(random() * candidates.length)]
    round.push(chosen)

    const usedLetters = new Set([chosen.firstLetter, chosen.secondLetter])
    available = available.filter(({ firstLetter, secondLetter }) => {
      return !usedLetters.has(firstLetter) && !usedLetters.has(secondLetter)
    })
  }

  return round.length === size ? round : null
}
