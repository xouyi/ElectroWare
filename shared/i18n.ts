// Two languages, written side by side where the text is used: L('Geri al', 'Undo'). The second argument is required,
// so a string cannot exist in one language only. Pure: callers pass the language down, nothing here holds it.
export type Lang = 'tr' | 'en'
export type Tr = (tr: string, en: string) => string

export const translator = (lang: Lang): Tr => (lang === 'en' ? (_, en) => en : tr => tr)
