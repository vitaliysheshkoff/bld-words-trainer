<script setup>
import { computed, onMounted, ref, watch } from 'vue'
import { MODE_CONFIG, MODES } from '@/constants/modes'
import { useTrainingData } from '@/composables/useTrainingData'
import { useTheme } from '@/composables/useTheme'
import { useSettings } from '@/composables/useSettings'
import { useImageSearch } from '@/composables/useImageSearch'
import { drawAudioEdgesRound } from '@/training/audioEdgesData'
import MoonLightIcon from '@/components/icons/MoonLightIcon.vue'
import MoonDarkIcon from '@/components/icons/MoonDarkIcon.vue'
import FileExcelDarkIcon from '@/components/icons/FileExcelDarkIcon.vue'
import FileExcelLightIcon from '@/components/icons/FileExcelLightIcon.vue'
import SettingsIcon from '@/components/icons/SettingsIcon.vue'
import SettingsModal from '@/components/SettingsModal.vue'

// Theme management
const { currentTheme, toggleTheme } = useTheme()

// Settings management
const { settings } = useSettings()
const isSettingsOpen = ref(false)

// Training data management
const { loadData, getRandomPair, parseValue } = useTrainingData()

// Image search
const { fetchImageForWord, cancelFetch } = useImageSearch()
const currentImageUrls = ref([])
const imagesLoaded = ref([])
const imagesPreloaded = ref(false)

// Main container ref for focus management
const mainContainer = ref(null)

// State
const dataRequests = new Map()
let trainingData = []
let wordsData = []
let audioEdgesSentence
const isLoading = ref(true)
const loadError = ref('')
const currentPair = ref('')
const currentRound = ref(null)
const currentWord = ref('')
const currentAlgorithm = ref('')
const showAnswer = ref(false)

// Computed
const currentMode = computed(() => settings.value.currentMode)
const currentConfig = computed(() => MODE_CONFIG[currentMode.value])
const isAudioEdges = computed(() => currentMode.value === MODES.AUDIO_EDGES)
const hasAlgorithm = computed(() => currentConfig.value.hasAlgorithm)
const shouldShowAlgorithm = computed(() => hasAlgorithm.value && showAnswer.value && currentAlgorithm.value)
const shouldShowWord = computed(() => currentWord.value && showAnswer.value)
const currentSentence = computed(() => {
  return showAnswer.value && currentRound.value
    ? audioEdgesSentence.buildAudioEdgesSentence(currentRound.value)
    : ''
})
const shouldShowImage = computed(
  () => settings.value.showImages && shouldShowWord.value && currentImageUrls.value.length > 0
)
const displayImageUrls = computed(() => {
  const quality = settings.value.imageQuality || 'high'
  return currentImageUrls.value.map((img) => img[quality])
})

/**
 * Preloads images for the given quality
 */
const preloadImages = async (quality) => {
  if (!currentImageUrls.value.length) return

  imagesLoaded.value = new Array(currentImageUrls.value.length).fill(false)
  const imageUrls = currentImageUrls.value.map((img) => img[quality])

  await Promise.all(
    imageUrls.map((url, index) => {
      return new Promise((resolve) => {
        const img = new globalThis.Image()
        img.onload = () => {
          imagesLoaded.value[index] = true
          resolve()
        }
        img.onerror = () => {
          imagesLoaded.value[index] = true
          resolve()
        }
        img.src = url
      })
    })
  )
}

// Watch for word, showImages changes to fetch and preload images
watch(
  [() => currentWord.value, () => settings.value.showImages],
  async ([word, showImages]) => {
    cancelFetch()
    currentImageUrls.value = []
    imagesLoaded.value = []
    imagesPreloaded.value = false

    if (showImages && word) {
      const urls = await fetchImageForWord(word)
      currentImageUrls.value = urls
      await preloadImages(settings.value.imageQuality || 'high')
      imagesPreloaded.value = true
    }
  }
)

// Watch for quality changes to preload new quality images
watch(
  () => settings.value.imageQuality,
  async (quality) => {
    if (settings.value.showImages && currentImageUrls.value.length) {
      await preloadImages(quality || 'high')
    }
  }
)

const loadModeData = (mode) => {
  const { csvUrl } = MODE_CONFIG[mode]
  if (mode === MODES.AUDIO_EDGES) return loadData(mode, csvUrl)

  if (!dataRequests.has(mode)) {
    const request = loadData(mode, csvUrl).catch((error) => {
      dataRequests.delete(mode)
      throw error
    })
    dataRequests.set(mode, request)
  }
  return dataRequests.get(mode)
}

/**
 * Starts the next round in the current mode
 */
const showNextRound = () => {
  showAnswer.value = false

  if (isAudioEdges.value) {
    currentRound.value = drawAudioEdgesRound(trainingData, {
      hasAdverb: audioEdgesSentence.hasAudioEdgesAdverb
    })
    if (!currentRound.value) loadError.value = 'The sheet has too few compatible letter pairs.'
    return
  }

  const randomPair = getRandomPair(trainingData, currentMode.value)
  if (!randomPair) return

  const { pair, value, firstLetter, secondLetter } = randomPair
  const { word, algorithm } = parseValue(value, hasAlgorithm.value)

  // For edges/corners mode, get word from words table
  // Pair is displayed as: secondLetter (from column) + firstLetter (from row)
  // For word lookup: find row with secondLetter, get column firstLetter
  let wordFromWordsTable = word
  if (hasAlgorithm.value) {
    const wordRow = wordsData.find((row) => row['first/second'] === secondLetter)
    if (wordRow && wordRow[firstLetter]) {
      wordFromWordsTable = wordRow[firstLetter]
    }
  }

  currentPair.value = pair
  currentWord.value = wordFromWordsTable
  currentAlgorithm.value = algorithm
}

/**
 * Handles click/keypress to toggle answer or show next pair
 */
const handleInteraction = (event) => {
  if (event.target.closest('button, a') || event.repeat || isLoading.value || loadError.value) return

  if (!showAnswer.value) {
    showAnswer.value = true
  } else {
    showNextRound()
  }
}

/**
 * Handles theme toggle click
 */
const handleThemeToggle = (event) => {
  event.stopPropagation()
  toggleTheme()
  event.currentTarget.blur()
  focusTrainer()
}

/**
 * Handles settings button click
 */
const handleSettingsClick = (event) => {
  event.stopPropagation()
  isSettingsOpen.value = true
}

const focusTrainer = () => mainContainer.value?.focus()
const restoreTrainerFocus = () => globalThis.requestAnimationFrame(focusTrainer)

/**
 * Handles external link click
 */
const handleLinkClick = (event) => {
  event.stopPropagation()
}

watch(currentMode, async (mode, _, onCleanup) => {
  let active = true
  onCleanup(() => {
    active = false
  })

  isLoading.value = true
  loadError.value = ''
  showAnswer.value = false
  currentPair.value = ''
  currentRound.value = null
  currentWord.value = ''
  currentAlgorithm.value = ''

  try {
    const [data, words, sentenceBuilder] = await Promise.all([
      loadModeData(mode),
      MODE_CONFIG[mode].hasAlgorithm ? loadModeData(MODES.WORDS) : [],
      mode === MODES.AUDIO_EDGES
        ? import('@/training/audioEdgesMorphology').then(({ loadAudioEdgesSentenceBuilder }) => {
            return loadAudioEdgesSentenceBuilder()
          })
        : null
    ])
    if (!active) return

    trainingData = data
    wordsData = words
    audioEdgesSentence = sentenceBuilder
    showNextRound()
  } catch (error) {
    if (active) loadError.value = error.message
  } finally {
    if (active) isLoading.value = false
  }
}, { immediate: true })

onMounted(focusTrainer)
</script>

<template>
  <div
    ref="mainContainer"
    class="trainer safe-area-padding relative flex flex-col items-center justify-center cursor-pointer text-neutral-900 dark:text-neutral-100 transition-colors duration-300 focus:outline-none [--content-padding:2rem]"
    tabindex="0"
    @click="handleInteraction"
    @keydown.space.prevent="handleInteraction"
    @keydown.enter.prevent="handleInteraction"
  >
    <!-- Main Content -->
    <div class="flex flex-col items-center justify-center gap-8 max-w-full">
      <div v-if="isLoading" class="text-2xl opacity-70">Loading...</div>
      <p v-else-if="loadError" role="alert" class="m-0 text-center text-xl">{{ loadError }}</p>
      <template v-else>
        <!-- Letter Pair -->
        <h1
          v-if="currentRound"
          :aria-label="currentRound.map((entry) => entry.pair).join(' ')"
          class="m-0 flex flex-wrap justify-center gap-x-5 gap-y-2 text-4xl font-bold sm:text-6xl"
        >
          <span v-for="entry in currentRound" :key="entry.pair">{{ entry.pair }}</span>
        </h1>
        <h1 v-else class="text-7xl sm:text-8xl font-bold transition-colors duration-300 m-0">
          {{ currentPair }}
        </h1>

        <h2
          v-if="currentSentence"
          class="m-0 max-w-3xl break-words text-center text-2xl font-semibold sm:text-4xl"
        >
          {{ currentSentence }}
        </h2>

        <!-- Algorithm (shown first for edges/corners after reveal) -->
        <transition
          enter-active-class="transition-opacity duration-300"
          leave-active-class="transition-opacity duration-300"
          enter-from-class="opacity-0"
          leave-to-class="opacity-0"
        >
          <div
            v-if="shouldShowAlgorithm"
            class="text-xl sm:text-2xl font-mono px-8 py-4 rounded-lg bg-black/10 dark:bg-white/10 break-words max-w-full"
          >
            {{ currentAlgorithm }}
          </div>
        </transition>

        <!-- Word (shown immediately for words mode, after reveal for edges/corners) -->
        <transition
          enter-active-class="transition-opacity duration-300"
          leave-active-class="transition-opacity duration-300"
          enter-from-class="opacity-0"
          leave-to-class="opacity-0"
        >
          <h2 v-if="shouldShowWord" class="text-4xl sm:text-5xl font-semibold m-0 break-words max-w-full">
            {{ currentWord }}
          </h2>
        </transition>

        <!-- Images Grid (shown after word when enabled) -->
        <transition
          enter-active-class="transition-opacity duration-300"
          leave-active-class="transition-opacity duration-300"
          enter-from-class="opacity-0"
          leave-to-class="opacity-0"
        >
          <div v-if="shouldShowImage" class="grid grid-cols-2 gap-4 w-[400px] max-w-full">
            <div
              v-for="(imageUrl, index) in displayImageUrls"
              :key="`${imageUrl}-${index}`"
              class="relative w-full h-[150px]"
            >
              <!-- Loading skeleton -->
              <div
                v-if="!imagesLoaded[index]"
                class="absolute inset-0 rounded-xl bg-neutral-300 dark:bg-neutral-700 animate-pulse"
              ></div>

              <!-- Actual image -->
              <img
                v-show="imagesLoaded[index]"
                :src="imageUrl"
                :alt="`${currentWord} ${index + 1}`"
                class="absolute inset-0 w-full h-full rounded-xl shadow-lg object-cover"
              />
            </div>
          </div>
        </transition>
      </template>
    </div>

    <div class="trainer-controls pointer-events-none absolute flex justify-between">
      <a
        @click="handleLinkClick"
        :href="currentConfig.sheetUrl"
        class="pointer-events-auto p-2.5 transition-opacity duration-200 hover:opacity-70"
        target="_blank"
        rel="noopener noreferrer"
        :title="`Open ${currentConfig.label} sheet`"
      >
        <FileExcelDarkIcon v-if="currentTheme === 'dark'" class="w-8 h-8 block" />
        <FileExcelLightIcon v-else class="w-8 h-8 block" />
      </a>

      <div class="flex flex-row-reverse gap-2">
        <button
          @click="handleThemeToggle"
          class="pointer-events-auto bg-transparent border-none cursor-pointer p-2.5 transition-opacity duration-200 hover:opacity-70"
          :aria-label="`Switch to ${currentTheme === 'dark' ? 'light' : 'dark'} theme`"
        >
          <MoonDarkIcon v-if="currentTheme === 'dark'" class="w-8 h-8 block" />
          <MoonLightIcon v-else class="w-8 h-8 block" />
        </button>

        <button
          @click="handleSettingsClick"
          class="pointer-events-auto bg-transparent border-none cursor-pointer p-2.5 transition-opacity duration-200 hover:opacity-70"
          aria-label="Open settings"
        >
          <SettingsIcon class="w-8 h-8 block" />
        </button>
      </div>
    </div>

    <!-- Settings Modal -->
    <SettingsModal :is-open="isSettingsOpen" @close="isSettingsOpen = false" @closed="restoreTrainerFocus" />
  </div>
</template>
