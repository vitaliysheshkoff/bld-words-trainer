// Some cells use related letters, for example ЕЖ → ёж and ШД → щедрый.
const letterVariants = { Е: 'ЕЁЭ', И: 'ИЙЫ', Ш: 'ШЩ' }

function findPairLetters(word, pair) {
  const letters = Array.from(word.toUpperCase())
  const positions = []
  for (const letter of pair) {
    const variants = letterVariants[letter] ?? letter
    const previousPosition = positions.at(-1) ?? -1
    const position = letters.findIndex((value, index) => {
      return index > previousPosition && variants.includes(value)
    })
    if (position === -1) return null
    positions.push(position)
  }
  return positions
}

function formatWord(pair, original, form) {
  if (!original) return '-'

  const formPositions = form && findPairLetters(form, pair)
  const word = formPositions ? form : original
  const positions = formPositions || findPairLetters(original, pair)
  if (!positions) return word

  return Array.from(word, (letter, index) => {
    const preserveInitial = index === 0 && /^[А-ЯЁ]/u.test(original)
    return positions.includes(index) || preserveInitial ? letter.toUpperCase() : letter
  }).join('')
}

function inflect(parse, tags) {
  const form = parse?.inflect(tags)
  return form?.word && tags.every((tag) => form.tag[tag]) ? form.word : undefined
}

function changeNounCase(parse, grammaticalCase) {
  const number = parse?.tag.NMbr
  if (number) return inflect(parse, ['NOUN', number, grammaticalCase])
}

function nounAgreement(noun) {
  if (noun?.tag.plur) return ['plur']
  if (noun?.tag.GNdr) return ['sing', noun.tag.GNdr]
  return []
}

function conjugateVerb(parse, agreement) {
  if (!parse || !agreement.length) return undefined

  const tense = parse.tag.TEns ?? 'past'
  const tags = tense === 'past' ? agreement : [agreement[0], '3per']
  return inflect(parse, ['VERB', 'indc', tense, ...tags])
}

export function createAudioEdgesSentenceBuilder(morph) {
  const adverbCache = new Map()

  function parses(word) {
    if (!morph || !word) return []
    // Unknown or invented words should keep their original spelling and form.
    return morph(word.toLowerCase(), { parsers: ['Dictionary'] }).filter((parse) => !parse.typosCnt)
  }

  function noun(word) {
    const candidates = parses(word).filter(({ tag }) => tag.NOUN)
    return candidates.find(({ tag }) => tag.nomn) ?? candidates[0]
  }

  function adjective(word) {
    return parses(word).find(({ tag }) => tag.ADJF)
  }

  function verb(word) {
    const candidates = parses(word)
    return candidates.find(({ tag }) => tag.VERB) ?? candidates.find(({ tag }) => tag.INFN)
  }

  function adverb(word) {
    const key = word?.toLowerCase()
    if (!key || !morph) return undefined
    if (adverbCache.has(key)) return adverbCache.get(key)

    const parse = adjective(key)
    const shortForm = inflect(parse, ['ADJS', 'neut', 'sing'])
    const candidates = [shortForm]
    if (/ск(?:ий|ой)$/u.test(key)) candidates.push(`${key.slice(0, -2)}и`)

    const attested = candidates.find((candidate) => parses(candidate).some(({ tag }) => tag.ADVB))
    // Qualitative adjectives can also use their short neuter form as a manner adverb.
    const form = attested ?? (parse?.tag.Qual ? shortForm : undefined)
    adverbCache.set(key, form)
    return form
  }

  function formatEntry(entry, partOfSpeech, form) {
    return formatWord(entry.pair, entry.words[partOfSpeech], form)
  }

  function hasAudioEdgesAdverb({ pair, words }) {
    const form = adverb(words.adjective)
    return Boolean(form && findPairLetters(form, pair))
  }

  function buildAudioEdgesSentence(round) {
    const [modifier, subject, action, object, concurrentAction, instrument, manner] = round
    const subjectNoun = noun(subject.words.noun)
    const agreement = nounAgreement(subjectNoun)
    const adjectiveForm = agreement.length
      ? inflect(adjective(modifier.words.adjective), ['ADJF', 'nomn', ...agreement])
      : undefined
    const mainClause = [
      formatEntry(modifier, 'adjective', adjectiveForm),
      formatEntry(subject, 'noun', changeNounCase(subjectNoun, 'nomn')),
      formatEntry(action, 'verb', conjugateVerb(verb(action.words.verb), agreement)),
      formatEntry(object, 'noun', changeNounCase(noun(object.words.noun), 'accs'))
    ]
    const gerundVerb = verb(concurrentAction.words.verb)
    const gerund = inflect(gerundVerb, ['GRND', gerundVerb?.tag.impf ? 'pres' : 'past'])
    const gerundClause = [formatEntry(concurrentAction, 'verb', gerund)]
    if (instrument) {
      gerundClause.push(formatEntry(instrument, 'noun', changeNounCase(noun(instrument.words.noun), 'ablt')))
    }
    if (manner) gerundClause.push(formatEntry(manner, 'adjective', adverb(manner.words.adjective)))

    return `${mainClause.join(' ')}, ${gerundClause.join(' ')}`
  }

  return { buildAudioEdgesSentence, hasAudioEdgesAdverb }
}
