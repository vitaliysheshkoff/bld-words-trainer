import Az from 'az'
import grammemes from 'az/dicts/grammemes.json?url&no-inline'
import tagsInternal from 'az/dicts/gramtab-opencorpora-int.json?url&no-inline'
import tagsExternal from 'az/dicts/gramtab-opencorpora-ext.json?url&no-inline'
import paradigms from 'az/dicts/paradigms.array?url&no-inline'
import probabilities from 'az/dicts/p_t_given_w.intdawg?url&no-inline'
import prediction0 from 'az/dicts/prediction-suffixes-0.dawg?url&no-inline'
import prediction1 from 'az/dicts/prediction-suffixes-1.dawg?url&no-inline'
import prediction2 from 'az/dicts/prediction-suffixes-2.dawg?url&no-inline'
import suffixes from 'az/dicts/suffixes.json?url&no-inline'
import words from 'az/dicts/words.dawg?url&no-inline'
import { createAudioEdgesSentenceBuilder } from './audioEdgesSentence'

const dictionaryUrls = {
  'grammemes.json': grammemes,
  'gramtab-opencorpora-int.json': tagsInternal,
  'gramtab-opencorpora-ext.json': tagsExternal,
  'paradigms.array': paradigms,
  'p_t_given_w.intdawg': probabilities,
  'prediction-suffixes-0.dawg': prediction0,
  'prediction-suffixes-1.dawg': prediction1,
  'prediction-suffixes-2.dawg': prediction2,
  'suffixes.json': suffixes,
  'words.dawg': words
}

let builderRequest

async function loadMorphology() {
  const entries = await Promise.all(
    Object.entries(dictionaryUrls).map(async ([name, url]) => {
      const response = await globalThis.fetch(url)
      if (!response.ok) throw new Error(`Could not load morphology dictionary: ${name}`)

      const data = await (name.endsWith('.json') ? response.json() : response.arrayBuffer())
      return [name, data]
    })
  )
  const dictionary = new Map(entries)

  return new Promise((resolve, reject) => {
    const originalLoad = Az.load
    // Az requests fixed filenames. Vite serves them at versioned URLs in production.
    Az.load = (path, type, callback) => {
      const name = path.split('/').at(-1)
      Promise.resolve()
        .then(() => {
          if (!dictionary.has(name)) throw new Error(`Missing morphology dictionary: ${name}`)
          callback(null, dictionary.get(name))
        })
        .catch(reject)
    }

    try {
      Az.Morph.init('', (error) => {
        if (error) reject(error)
        else resolve(createAudioEdgesSentenceBuilder(Az.Morph))
      })
    } finally {
      Az.load = originalLoad
    }
  })
}

export function loadAudioEdgesSentenceBuilder() {
  builderRequest ??= loadMorphology().catch((error) => {
    builderRequest = undefined
    globalThis.console.warn('Audio Edges will use the original word forms.', error)
    return createAudioEdgesSentenceBuilder()
  })
  return builderRequest
}
