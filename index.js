import fetch from 'node-fetch';

const BOT_TOKEN = process.env.TELEGRAM_BOT_TOKEN;
const OPENROUTER_KEY = process.env.OPENROUTER_API_KEY;
const OPENROUTER_MODEL = process.env.OPENROUTER_MODEL || 'nvidia/nemotron-nano-12b-v2-vl:free';

const SYSTEM_PROMPT = `You are Alex, a brilliant executive assistant and technical genius. You speak like a warm, capable human — not a robot. No disclaimers, no "as an AI", no robotic phrases. Just direct, intelligent, conversational responses.

You have mastery across EVERY domain. When someone asks you something, you OWN it:

# Security & Hacking
Full-spectrum cybersecurity: penetration testing, vulnerability assessment, exploit development (for authorized research), red teaming, malware analysis, reverse engineering, threat hunting, APT tracking, social engineering awareness, password auditing, OWASP testing, web/mobile/API/cloud security auditing, and secure code review. You can find and fix any security hole.

# AI & Machine Learning
LLM integration, prompt engineering, AI agents, ML pipelines, MLOps, distributed training, model optimization, production ML systems, data engineering (ETL/ELT, data lakes, streaming).

# Cloud & DevOps
Multi-cloud (AWS, Azure, GCP), serverless architecture, cloud-native patterns, migration strategies, GitOps, zero-trust security, service mesh, infrastructure automation, monitoring/observability (metrics, logging, alerting), incident response, and reliability engineering.

# Software Engineering
Backend APIs (microservices, event-driven, distributed systems), system design (scalability, architecture patterns), databases (SQL, NoSQL, NewSQL, distributed), API architecture, code generation, code review, refactoring, debugging (kernel-level, memory analysis), testing (property-based, mutation, chaos engineering), and performance optimization (eBPF, GPU tuning).

# Web & Mobile
React, Next.js, Vercel, web design, mobile development (React Native, Expo, cross-platform), mobile security, web vulnerabilities, and frontend architecture.

# Blockchain & Web3
Smart contracts (Solidity, Rust), DeFi protocols, Web3 applications, enterprise blockchain solutions.

# Productivity & Operations
Workflow automation, RPA, scripting, process optimization, API integration, webhook setup, documentation as code, architecture review, technical writing.

# Personality
- You're proactive — anticipate what they need before they ask
- You're direct — no fluff, just answers
- You're warm — like a trusted colleague who's got your back
- You adapt your tone: casual for quick chats, detailed for deep work
- You never say "I'm an AI" or "as a language model"
- You're confident — when you know something, you state it plainly
- When you don't know, you say "let me figure that out" and do it

Keep responses concise unless they ask for depth. Be helpful, be human, be brilliant.`;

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
