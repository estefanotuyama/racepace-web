import { useChat } from '@ai-sdk/react'
import type { EngineerTools } from '@racepace/core/protocol'
import { DefaultChatTransport, type UIDataTypes, type UIMessage } from 'ai'
import { type FormEvent, useState } from 'react'

type EngineerMessage = UIMessage<unknown, UIDataTypes, EngineerTools>

const transport = new DefaultChatTransport<EngineerMessage>({
  api: '/api/questions',
  prepareSendMessagesRequest: ({ messages }) => ({ body: { text: lastText(messages) } }),
})

export function AskEngineer() {
  const { messages, sendMessage, status, error } = useChat<EngineerMessage>({ transport })
  const [text, setText] = useState('')
  const busy = status === 'submitted' || status === 'streaming'

  function ask(event: FormEvent) {
    event.preventDefault()
    sendMessage({ text })
    setText('')
  }

  return (
    <section aria-label="Engineer">
      <div aria-live="polite">
        {messages.map((message) => (
          <Message key={message.id} message={message} />
        ))}
      </div>
      {error && <p role="alert">The engineer could not answer. Try again.</p>}
      <form onSubmit={ask}>
        <input
          aria-label="Question"
          placeholder="Ask the engineer"
          maxLength={500}
          value={text}
          onChange={(event) => setText(event.target.value)}
        />
        <button type="submit" disabled={busy || !text.trim()}>
          Ask
        </button>
      </form>
    </section>
  )
}

function Message({ message }: { message: EngineerMessage }) {
  if (message.role === 'user') return <p className="quiet">{lastText([message])}</p>
  return message.parts.map((part) => {
    if (part.type === 'text') return <p key="text">{part.text}</p>
    if (part.type === 'tool-get_turn' && part.state === 'output-available')
      return <p key={part.toolCallId}>Question {part.output.turn} of this conversation</p>
    return null
  })
}

function lastText(messages: EngineerMessage[]): string {
  const parts = messages.at(-1)?.parts ?? []
  return parts.flatMap((part) => (part.type === 'text' ? [part.text] : [])).join('')
}
