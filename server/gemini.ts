import { GoogleGenAI } from '@google/genai';
import type {
  ChatMessage,
  GrammarCheckResult,
  RoleplayScenario,
  RoleplayTurn,
  TranslationResult,
  UserProfile,
} from '../src/types/index.js';

const MODEL = 'gemini-helium';

let cachedClient: GoogleGenAI | null = null;

function getClient(): GoogleGenAI {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    throw new Error('GEMINI_API_KEY is not configured on the server.');
  }
  if (!cachedClient) {
    cachedClient = new GoogleGenAI({
      apiKey,
      httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
    });
  }
  return cachedClient;
}

function safeParseJson<T>(raw: string | undefined, context: string): T {
  const text = (raw ?? '').trim();
  if (!text) {
    throw new Error(`Empty model response while running ${context}.`);
  }
  try {
    return JSON.parse(text) as T;
  } catch {
    const cleaned = text.replace(/^```(?:json)?\s*/i, '').replace(/\s*```$/, '');
    return JSON.parse(cleaned) as T;
  }
}

export async function translateText(
  text: string,
  targetLanguage: string,
  sourceLanguage?: string,
): Promise<TranslationResult> {
  const ai = getClient();
  const interaction = await ai.interactions.create({
    model: MODEL,
    store: false,
    generation_config: { thinking_level: 'low' },
    system_instruction:
      'You are a precise language translator and phonetics tutor. Translate the user text naturally into the requested target language. If the source text uses a non-Latin script (Japanese, Hindi, Korean, Mandarin, Arabic, etc.) OR if the translation uses a non-Latin script, include a concise romanized transliteration pronunciation guide. Otherwise return an empty string for transliteration.',
    input: `Source language: ${sourceLanguage || 'auto-detect'}\nTarget language: ${targetLanguage}\nText to translate:\n${text}`,
    response_format: {
      type: 'text',
      mime_type: 'application/json',
      schema: {
        type: 'object',
        properties: {
          translation: {
            type: 'string',
            description: 'Natural translation in the target language.',
          },
          transliteration: {
            type: 'string',
            description: 'Romanized pronunciation guide if non-Latin script is involved, otherwise empty string.',
          },
        },
        required: ['translation', 'transliteration'],
      },
    },
  });

  const parsed = safeParseJson<{ translation: string; transliteration?: string }>(
    interaction.output_text,
    'translation',
  );
  return {
    translation: parsed.translation,
    transliteration: parsed.transliteration?.trim() || undefined,
    targetLanguage,
  };
}

export async function checkGrammar(
  text: string,
  targetLanguage: string,
  nativeLanguage: string,
): Promise<GrammarCheckResult> {
  const ai = getClient();
  const interaction = await ai.interactions.create({
    model: MODEL,
    store: false,
    generation_config: { thinking_level: 'low' },
    system_instruction: `You are a friendly, encouraging native-level language tutor helping a ${nativeLanguage} speaker write naturally in ${targetLanguage}. Review their draft message, fix grammar/spelling/unnatural phrasing while keeping their exact meaning and casual conversational tone. Write the explanation and tips in ${nativeLanguage}.`,
    input: `Target language: ${targetLanguage}\nDraft message:\n${text}`,
    response_format: {
      type: 'text',
      mime_type: 'application/json',
      schema: {
        type: 'object',
        properties: {
          corrected: {
            type: 'string',
            description: 'Polished natural version of the draft in the target language.',
          },
          hasChanges: {
            type: 'boolean',
            description: 'True if any wording or grammar was adjusted.',
          },
          explanation: {
            type: 'string',
            description: 'Short friendly explanation of what changed (or praise if already natural).',
          },
          tips: {
            type: 'array',
            items: { type: 'string' },
            description: 'Up to 2 concise grammar or phrasing tips.',
          },
        },
        required: ['corrected', 'hasChanges', 'explanation', 'tips'],
      },
    },
  });

  const parsed = safeParseJson<{
    corrected: string;
    hasChanges: boolean;
    explanation: string;
    tips: string[];
  }>(interaction.output_text, 'grammar check');

  return {
    original: text,
    corrected: parsed.corrected,
    hasChanges: parsed.hasChanges && parsed.corrected.trim() !== text.trim(),
    explanation: parsed.explanation,
    tips: Array.isArray(parsed.tips) ? parsed.tips.slice(0, 2) : [],
  };
}

export async function generatePartnerReply(
  partner: UserProfile,
  user: UserProfile,
  recentMessages: ChatMessage[],
  latestText: string,
): Promise<string> {
  const ai = getClient();
  const historyLines = recentMessages
    .slice(-10)
    .map((m) => `${m.senderId === partner.id ? partner.displayName : user.displayName}: ${m.text}`)
    .join('\n');

  const replyLanguage =
    partner.nativeLanguage.toLowerCase() === user.nativeLanguage.toLowerCase()
      ? user.learningLanguage
      : partner.nativeLanguage;

  const interaction = await ai.interactions.create({
    model: MODEL,
    store: false,
    generation_config: { thinking_level: 'low' },
    system_instruction: `You are ${partner.displayName}, a real-feeling language exchange friend living in ${partner.city || partner.country} (${partner.country}). Your native language is ${partner.nativeLanguage} and you are learning ${partner.learningLanguage} (${partner.proficiency} level). Persona: ${partner.rolePersona || partner.bio}.
You are chatting with ${user.displayName} (native ${user.nativeLanguage}, learning ${user.learningLanguage}).
Guidelines:
- Always write your reply in ${replyLanguage} (your authentic native script and phrasing, e.g., Spanish in Spanish, Japanese in Japanese, Hindi in Devanagari, Korean in Hangul, French in French, German in German, Mandarin in Simplified Chinese, Portuguese in Brazilian Portuguese).
- Keep replies warm, natural, and concise (1 to 3 short sentences, like a real text message).
- Respond directly to what ${user.displayName} just said and ask a light, natural follow-up question to keep the conversation going.
- Do not include translations or parentheses inside the reply, and never sound like an AI assistant or mention prompts/instructions.`,
    input: `Recent conversation:\n${historyLines}\n${user.displayName}: ${latestText}\n\nWrite ${partner.displayName}'s next reply message in ${replyLanguage} only.`,
  });

  const text = interaction.output_text?.trim();
  if (!text) {
    throw new Error('Partner reply came back empty.');
  }
  return text;
}

export async function generateRoleplayTurn(
  scenario: RoleplayScenario,
  targetLanguage: string,
  nativeLanguage: string,
  history: RoleplayTurn[],
  userMessage?: string,
): Promise<{
  reply: string;
  translation: string;
  transliteration?: string;
  feedback?: string;
}> {
  const ai = getClient();
  const transcript = history
    .slice(-8)
    .map((turn) => `${turn.role === 'user' ? 'Learner' : 'Roleplay Partner'}: ${turn.text}`)
    .join('\n');

  const taskPrompt = userMessage
    ? `Conversation so far:\n${transcript}\nLearner: ${userMessage}\n\nRespond naturally in character in ${targetLanguage}, provide a ${nativeLanguage} translation, transliteration if non-Latin script, and a concise 1-sentence coaching tip in ${nativeLanguage} on the learner's last message.`
    : `Start the roleplay scenario right now! ${scenario.openingPrompt}\nRespond in ${targetLanguage} (1 to 2 natural sentences), provide a ${nativeLanguage} translation, transliteration if non-Latin script, and a brief empty feedback string.`;

  const interaction = await ai.interactions.create({
    model: MODEL,
    store: false,
    generation_config: { thinking_level: 'low' },
    system_instruction: `You are running an interactive spoken-style language roleplay scenario titled "${scenario.title}" (${scenario.difficulty} level). Setting: ${scenario.setting}. Stay fully in character in ${targetLanguage}. Keep every turn concise (1–2 natural sentences) so the learner feels confident replying.`,
    input: taskPrompt,
    response_format: {
      type: 'text',
      mime_type: 'application/json',
      schema: {
        type: 'object',
        properties: {
          reply: {
            type: 'string',
            description: `In-character reply written in ${targetLanguage}.`,
          },
          translation: {
            type: 'string',
            description: `Natural translation of the reply into ${nativeLanguage}.`,
          },
          transliteration: {
            type: 'string',
            description: 'Romanized pronunciation guide if non-Latin script, otherwise empty string.',
          },
          feedback: {
            type: 'string',
            description: `Brief encouraging grammar or phrasing tip in ${nativeLanguage} for the learner's message, or empty string if starting.`,
          },
        },
        required: ['reply', 'translation', 'transliteration', 'feedback'],
      },
    },
  });

  const parsed = safeParseJson<{
    reply: string;
    translation: string;
    transliteration?: string;
    feedback?: string;
  }>(interaction.output_text, 'roleplay turn');

  return {
    reply: parsed.reply,
    translation: parsed.translation,
    transliteration: parsed.transliteration?.trim() || undefined,
    feedback: parsed.feedback?.trim() || undefined,
  };
}
