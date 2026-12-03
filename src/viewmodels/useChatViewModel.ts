import AsyncStorage from "@react-native-async-storage/async-storage";
import { useCallback, useEffect, useRef, useState } from "react";

import { useUser } from "@/src/contexts/UserContext";
import type { ChatUiMessage } from "@/src/models/Chat";
import { sendChatMessage } from "@/src/repositories/chatRepository";

export const CHAT_SUGGESTIONS = [
  "Como organizar meu orçamento?",
  "Como começar a guardar dinheiro?",
  "O que é uma reserva de emergência?",
];

const isChatUiMessage = (value: unknown): value is ChatUiMessage => {
  if (!value || typeof value !== "object") return false;

  const message = value as ChatUiMessage;
  return (
    Number.isFinite(message.id) &&
    (message.role === "assistant" || message.role === "user") &&
    typeof message.text === "string"
  );
};

/**
 * ViewModel do assistente financeiro.
 * Gerencia o histórico da conversa, o envio de mensagens e o cancelamento
 * lógico de respostas quando uma nova conversa é iniciada.
 */
export function useChatViewModel() {
  const { user } = useUser();
  const isGuest = Boolean(user?.isGuest);
  const storageIdentity = isGuest
    ? "guest"
    : user?.id ?? user?.email ?? "anonymous";
  const storageKey = `@minhacifra/chat/${storageIdentity}`;
  const nextMessageId = useRef(1);
  const conversationId = useRef(0);
  const messagesRef = useRef<ChatUiMessage[]>([]);
  const hydratedStorageKeyRef = useRef<string | null>(null);
  const hydrationRef = useRef<Promise<void>>(Promise.resolve());

  const [messages, setMessages] = useState<ChatUiMessage[]>([]);
  const [draft, setDraft] = useState("");
  const [isResponding, setIsResponding] = useState(false);
  const [hydratedStorageKey, setHydratedStorageKey] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    hydratedStorageKeyRef.current = null;
    messagesRef.current = [];

    hydrationRef.current = (async () => {
      try {
        const storedMessages = await AsyncStorage.getItem(storageKey);
        if (!active) return;

        const parsedMessages: unknown = storedMessages
          ? JSON.parse(storedMessages)
          : [];
        const restoredMessages = Array.isArray(parsedMessages)
          ? parsedMessages.filter(isChatUiMessage)
          : [];

        messagesRef.current = restoredMessages;
        nextMessageId.current =
          restoredMessages.reduce(
            (highestId, message) => Math.max(highestId, message.id),
            0,
          ) + 1;
        setMessages(restoredMessages);
      } catch {
        if (active) {
          messagesRef.current = [];
          setMessages([]);
        }
      } finally {
        if (active) {
          hydratedStorageKeyRef.current = storageKey;
          setHydratedStorageKey(storageKey);
        }
      }
    })();

    return () => {
      active = false;
    };
  }, [storageKey]);

  useEffect(() => {
    if (
      hydratedStorageKey !== storageKey ||
      hydratedStorageKeyRef.current !== storageKey
    ) {
      return;
    }

    void AsyncStorage.setItem(storageKey, JSON.stringify(messages)).catch(
      () => undefined,
    );
  }, [hydratedStorageKey, messages, storageKey]);

  const startNewConversation = useCallback(() => {
    conversationId.current += 1;
    messagesRef.current = [];
    setMessages([]);
    setDraft("");
    setIsResponding(false);
  }, []);

  const sendMessage = useCallback(
    async (text = draft) => {
      const trimmedText = text.trim();

      if (!trimmedText || isResponding) return;

      const activeConversationId = conversationId.current;
      setIsResponding(true);
      await hydrationRef.current;
      if (activeConversationId !== conversationId.current) return;

      const userMessage: ChatUiMessage = {
        id: nextMessageId.current++,
        text: trimmedText,
        role: "user",
      };

      const updatedMessages = [...messagesRef.current, userMessage];
      messagesRef.current = updatedMessages;
      setMessages(updatedMessages);
      setDraft("");

      try {
        const reply = await sendChatMessage(updatedMessages, {
          guest: isGuest,
        });
        if (activeConversationId !== conversationId.current) return;

        const messagesWithReply = [
          ...messagesRef.current,
          { id: nextMessageId.current++, text: reply, role: "assistant" },
        ] as ChatUiMessage[];
        messagesRef.current = messagesWithReply;
        setMessages(messagesWithReply);
      } catch (error) {
        if (activeConversationId !== conversationId.current) return;

        const messagesWithError = [
          ...messagesRef.current,
          {
            id: nextMessageId.current++,
            text:
              error instanceof Error
                ? error.message
                : "Não foi possível obter uma resposta agora.",
            role: "assistant",
          },
        ] as ChatUiMessage[];
        messagesRef.current = messagesWithError;
        setMessages(messagesWithError);
      } finally {
        if (activeConversationId === conversationId.current) {
          setIsResponding(false);
        }
      }
    },
    [draft, isGuest, isResponding],
  );

  return {
    messages: hydratedStorageKey === storageKey ? messages : [],
    draft,
    setDraft,
    isResponding,
    suggestions: CHAT_SUGGESTIONS,
    startNewConversation,
    sendMessage,
  };
}
