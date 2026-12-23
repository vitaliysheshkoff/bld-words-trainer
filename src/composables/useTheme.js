import { ref, watchEffect } from 'vue'

const THEME_KEY = 'bld-trainer-theme'

export const useTheme = () => {
  // Load theme from localStorage or default to 'dark'
  const getInitialTheme = () => {
    try {
      const stored = localStorage.getItem(THEME_KEY)
      return stored === 'light' ? 'light' : 'dark'
    } catch (error) {
      console.error('Error loading theme:', error)
      return 'dark'
    }
  }

  const currentTheme = ref(getInitialTheme())

  const toggleTheme = () => {
    currentTheme.value = currentTheme.value === 'dark' ? 'light' : 'dark'

    // Save to localStorage
    try {
      localStorage.setItem(THEME_KEY, currentTheme.value)
    } catch (error) {
      console.error('Error saving theme:', error)
    }
  }

  watchEffect(() => {
    const isDark = currentTheme.value === 'dark'
    document.documentElement.classList.toggle('dark', isDark)
    document.querySelector('meta[name="theme-color"]')?.setAttribute('content', isDark ? '#171717' : '#f5f5f5')
  })

  return {
    currentTheme,
    toggleTheme
  }
}
