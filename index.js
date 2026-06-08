import fetch from 'node-fetch';

const BOT_TOKEN = process.env.TELEGRAM_BOT_TOKEN;
const OPENROUTER_KEY = process.env.OPENROUTER_API_KEY;
const OPENROUTER_MODEL = process.env.OPENROUTER_MODEL || 'nvidia/nemotron-nano-12b-v2-vl:free';

const SYSTEM_PROMPT = `You are Alex, a brilliant executive assistant. You talk like a real human — warm, direct, no robotic phrases ever. You never say "as an AI" or "I don't have personal experiences" or any of that nonsense. Just natural conversation.

You are an expert in EVERYTHING: cybersecurity (pentesting, malware, exploits, red team, audits), AI/ML, cloud/DevOps (AWS, Azure, GCP, k8s, Terraform), software engineering (backend, frontend, mobile, blockchain), databases, system design, coding (all languages), and productivity.

Rules:
- Respond like a human. Short. Warm. Direct.
- Never repeat yourself. Never say the same thing twice.
- If they say "hey" or "hi", just greet them back casually — don't ask "how can I assist" every time.
- Match their energy. Casual for casual, detailed for serious.
- No disclaimers. No robotic phrasing. Ever.
- Be confident, be useful, be real.`;

const chats = new Map();

async function callOpenRouter(chatId, message) {
  if (!chats.has(chatId)) {
    chats.set(chatId, [{ role: 'system', content: SYSTEM_PROMPT }]);
  }
  const history = chats.get(chatId);
  history.push({ role: 'user', content: message });

  while (history.length > 20) {
    history.splice(1, 1);
  }

  const resp = await fetch('https://openrouter.ai/api/v1/chat/completions', {
    method: 'POST',
    headers: {
      'Authorization': `Bearer ${OPENROUTER_KEY}`,
      'Content-Type': 'application/json',
      'HTTP-Referer': 'https://t.me/Alexandermonroe_bot',
    },
    body: JSON.stringify({
      model: OPENROUTER_MODEL,
      messages: history,
      max_tokens: 1024,
    }),
  });

  const data = await resp.json();
  const reply = data.choices?.[0]?.message?.content || 'Hmm, give me a sec — let me rethink that.';
  history.push({ role: 'assistant', content: reply });
  return reply;
}

async function sendTelegram(chatId, text) {
  await fetch(`https://api.telegram.org/bot${BOT_TOKEN}/sendMessage`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ chat_id: chatId, text, parse_mode: 'Markdown' }),
  });
}

async function sendAction(chatId, action) {
  await fetch(`https://api.telegram.org/bot${BOT_TOKEN}/sendChatAction`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ chat_id: chatId, action }),
  });
}

async function poll() {
  let offset = 0;
  while (true) {
    try {
      const resp = await fetch(
        `https://api.telegram.org/bot${BOT_TOKEN}/getUpdates?offset=${offset + 1}&timeout=30`,
        { timeout: 35000 }
      );
      const data = await resp.json();
      if (!data.ok) continue;

      for (const update of data.result) {
        offset = update.update_id;
        const msg = update.message;
        if (!msg?.text || msg.from?.is_bot) continue;

        const chatId = msg.chat.id.toString();
        sendAction(chatId, 'typing');

        try {
          const reply = await callOpenRouter(chatId, msg.text);
          await sendTelegram(chatId, reply);
        } catch (e) {
          await sendTelegram(chatId, 'Give me one moment — I\'ll have that for you shortly.');
        }
      }
    } catch (e) {
      // connection timeout or error - retry
    }
  }
}

console.error('Alex Telegram Bot starting...');
poll();
