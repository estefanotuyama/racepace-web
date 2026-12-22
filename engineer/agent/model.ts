import { createOpenAI } from '@ai-sdk/openai'
import { defaultSettingsMiddleware, wrapLanguageModel } from 'ai'

export type ModelName = 'gpt-6-luna' | 'gpt-5.6-luna'

/** The model with the settings every question uses. OpenAI is told not to keep the conversation. */
export function openaiModel(name: ModelName, apiKey: string) {
  return wrapLanguageModel({
    model: createOpenAI({ apiKey }).responses(name),
    middleware: defaultSettingsMiddleware({
      settings: { providerOptions: { openai: { store: false, reasoningEffort: 'medium' } } },
    }),
  })
}
