import React, { useRef, useEffect } from 'react';
import type { CommsMessage, SessionData } from '../session-types';
import { formatTime } from '../session-types';

interface Props {
  session: SessionData;
  messages: CommsMessage[];
  inputValue: string;
  isSending: boolean;
  onInputChange: (value: string) => void;
  onSend: () => void;
  readOnly?: boolean;
}

export function CommsPanel({ session, messages, inputValue, isSending, onInputChange, onSend, readOnly }: Props) {
  const messagesEndRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages]);

  useEffect(() => {
    if (!isSending) inputRef.current?.focus();
  }, [isSending]);

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      onSend();
    }
  };

  return (
    <div className="flex-1 bg-gray-900 border-b border-gray-700 flex flex-col min-h-0">
      <div className="bg-gray-800 px-3 py-2 border-b border-gray-700 flex items-center justify-between">
        <span className="text-gray-400 text-sm font-semibold">RADIO — TAD NET</span>
        <span className="text-gray-600 text-xs">
          {session.jtacCallsign} ↔ {session.aircraft.callsign}
        </span>
      </div>

      <MessageList messages={messages} isSending={isSending} aircraftCallsign={session.aircraft.callsign} ref={messagesEndRef} />

      {!readOnly && (
        <div className="p-3 border-t border-gray-700">
          <div className="flex gap-2">
            <input
              ref={inputRef}
              type="text"
              value={inputValue}
              onChange={e => onInputChange(e.target.value)}
              onKeyDown={handleKeyDown}
              disabled={isSending}
              placeholder={`Transmit as ${session.jtacCallsign}... (Enter to send)`}
              className="flex-1 bg-gray-800 border border-gray-600 rounded px-3 py-2 text-gray-200 placeholder-gray-600 focus:outline-none focus:border-blue-500 font-mono text-sm disabled:opacity-50"
            />
            <button
              onClick={onSend}
              disabled={isSending || !inputValue.trim()}
              className="px-4 py-2 bg-green-700 hover:bg-green-600 disabled:bg-gray-700 disabled:cursor-not-allowed text-white rounded font-semibold text-sm transition-colors"
            >
              TX
            </button>
          </div>
        </div>
      )}
    </div>
  );
}

// ── Message List ──

const MessageList = React.forwardRef<HTMLDivElement, {
  messages: CommsMessage[];
  isSending: boolean;
  aircraftCallsign: string;
}>(({ messages, isSending, aircraftCallsign }, ref) => (
  <div className="flex-1 overflow-y-auto p-3 space-y-2">
    {messages.map(msg => (
      <div key={msg.id} className="text-sm font-mono">
        <span className="text-gray-600 mr-2">{msg.timestamp}</span>
        {msg.sender === 'jtac' && (
          <>
            <span className="text-blue-400 font-bold">{msg.callsign}: </span>
            <span className="text-blue-300">{msg.content}</span>
          </>
        )}
        {msg.sender === 'pilot' && (
          <>
            <span className="text-green-400 font-bold">{msg.callsign}: </span>
            <span className="text-green-300">{msg.content}</span>
          </>
        )}
        {msg.sender === 'system' && (
          <span className="text-gray-500 italic">{msg.content}</span>
        )}
      </div>
    ))}
    {isSending && (
      <div className="text-sm font-mono">
        <span className="text-gray-600 mr-2">{formatTime(new Date())}</span>
        <span className="text-green-400 animate-pulse">
          {aircraftCallsign} is transmitting...
        </span>
      </div>
    )}
    <div ref={ref} />
  </div>
));
