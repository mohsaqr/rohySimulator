// POST /proxy/llm: an in-character agent's reply ends with its first message.
//
// Regression lock: PRV-91 (2026-12-04). On vprohy, gpt-oss-120b sent the
// patient's answer and then, glued on with no space, a turn it imagined the
// learner said and its own planning. The proxy wrote every delta through and
// stored the whole reply, so the learner read "…I'm also a smoker.We have
// ready to find out…". These tests fail against that proxy: the streamed
// text, the JSON reply and a team agent's stored turn all carry the extra
// messages.

import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import http from 'node:http';
import bcrypt from 'bcrypt';
import sqlite3 from 'sqlite3';
import { startTestServer } from '../utils/startTestServer.js';

const PASSWORD = 'LeakGuard1!';

const ANSWER = "I have high blood pressure, type 2 diabetes and high cholesterol. I'm also a smoker.";
const LEAKED = `${ANSWER}We have ready to find out what we’ve got, but first we would have to have a practical approach perhaps.What do you mean by a practical approach?`;
// The same reply, cut where an upstream might cut it — mid-word and right
// at the seam.
const LEAKED_CHUNKS = ["I have high blood pressure, type 2 dia", "betes and high cholesterol. I'm also a smoker.", 'We have ready to find', ' out what we’ve got, but first we would have to have a practical approach perhaps.What do you mean', ' by a practical approach?'];

function openDb(dbPath) {
    const sqlite = sqlite3.verbose();
    return new Promise((resolve, reject) => {
        const db = new sqlite.Database(dbPath, (err) => (err ? reject(err) : resolve(db)));
    });
}
function closeDb(db) { return new Promise((r) => db.close(() => r())); }
function pRun(db, sql, params = []) {
    return new Promise((resolve, reject) =>
        db.run(sql, params, function done(err) { err ? reject(err) : resolve(this); })
    );
}
function pAll(db, sql, params = []) {
    return new Promise((resolve, reject) => db.all(sql, params, (err, rows) => (err ? reject(err) : resolve(rows))));
}

// OpenAI-compatible upstream: SSE, one chunk per entry of `reply.chunks`, or
// a JSON completion of the chunks joined.
function startUpstream() {
    const reply = { chunks: ['ok'] };
    const server = http.createServer((req, res) => {
        let raw = '';
        req.on('data', (c) => { raw += c; });
        req.on('end', () => {
            const body = JSON.parse(raw || '{}');
            if (body.stream) {
                res.writeHead(200, { 'Content-Type': 'text/event-stream' });
                reply.chunks.forEach((content) => {
                    res.write(`data: ${JSON.stringify({ choices: [{ index: 0, delta: { content } }] })}\n\n`);
                });
                res.write(`data: ${JSON.stringify({ choices: [], usage: { prompt_tokens: 5, completion_tokens: 9 } })}\n\n`);
                res.end('data: [DONE]\n\n');
                return;
            }
            res.writeHead(200, { 'Content-Type': 'application/json' });
            res.end(JSON.stringify({
                id: 'cmpl-leak',
                choices: [{ index: 0, message: { role: 'assistant', content: reply.chunks.join('') }, finish_reason: 'stop' }],
                usage: { prompt_tokens: 5, completion_tokens: 9, total_tokens: 14 },
            }));
        });
    });
    return new Promise((resolve) => {
        server.listen(0, '127.0.0.1', () => {
            const { port } = server.address();
            resolve({ baseUrl: `http://127.0.0.1:${port}/v1`, reply, close: () => new Promise((r) => server.close(r)) });
        });
    });
}

let server;
let upstream;
let token;
let sessionId;
let nurseAgentId;

const ask = (agentConfig, { stream }) => fetch(`${server.baseUrl}/api/proxy/llm${stream ? '?stream=1' : ''}`, {
    method: 'POST',
    headers: { 'content-type': 'application/json', authorization: `Bearer ${token}` },
    body: JSON.stringify({
        session_id: sessionId,
        messages: [{ role: 'user', content: 'Have you been diagnosed with any medical condition?' }],
        agent_llm_config: agentConfig,
    }),
});
const PATIENT = { persona: 'patient' };

// The text the client would assemble from the SSE body: every `delta`.
const streamedText = (body) => body.split('\n\n')
    .filter((block) => block.startsWith('data: ') && block !== 'data: [DONE]')
    .map((block) => JSON.parse(block.slice(6)))
    .map((evt) => evt.delta || '')
    .join('');

// A team agent's reply is stored by the proxy (agent_conversations); the
// patient's by the client, from the text it assembled out of the stream.
async function lastStoredAgentReply() {
    const db = await openDb(server.dbPath);
    try {
        const rows = await pAll(db,
            `SELECT content FROM agent_conversations WHERE session_id = ? AND role = 'assistant' ORDER BY id DESC LIMIT 1`, [sessionId]);
        return rows[0]?.content ?? null;
    } finally {
        await closeDb(db);
    }
}

beforeAll(async () => {
    upstream = await startUpstream();
    server = await startTestServer();
    const db = await openDb(server.dbPath);
    try {
        const hash = await bcrypt.hash(PASSWORD, 4);
        const student = await pRun(db,
            `INSERT INTO users (username, name, email, password_hash, role, tenant_id, status)
             VALUES ('leak-student', 'S', 'leak-student@example.com', ?, 'student', 1, 'active')`, [hash]);
        await pRun(db, `INSERT OR REPLACE INTO platform_settings (setting_key, setting_value) VALUES
            ('llm_enabled', 'true'), ('llm_provider', 'custom'), ('llm_base_url', ?), ('llm_model', 'gpt-oss-120b')`,
        [upstream.baseUrl]);
        const caseId = (await pRun(db,
            `INSERT INTO cases (name, config, tenant_id) VALUES ('Leak case', ?, 1)`,
            [JSON.stringify({ case_language: 'en', patient_name: 'John Martinez' })])).lastID;
        const nurseTemplate = (await pRun(db,
            `INSERT INTO agent_templates (agent_type, name, role_title, system_prompt, config, tenant_id)
             VALUES ('nurse', 'Nurse', 'Nurse', 'PROMPT', '{}', 1)`)).lastID;
        nurseAgentId = (await pRun(db,
            `INSERT INTO case_agents (case_id, agent_template_id, enabled, availability_type, tenant_id)
             VALUES (?, ?, 1, 'on-call', 1)`, [caseId, nurseTemplate])).lastID;
        sessionId = (await pRun(db,
            `INSERT INTO sessions (case_id, user_id, student_name, status, tenant_id)
             VALUES (?, ?, 'Leak Student', 'active', 1)`, [caseId, student.lastID])).lastID;
    } finally {
        await closeDb(db);
    }
    const login = await fetch(`${server.baseUrl}/api/auth/login`, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ username: 'leak-student', password: PASSWORD }),
    });
    token = (await login.json()).token;
}, 90_000);

afterAll(async () => {
    if (server) await server.close();
    if (upstream) await upstream.close();
});

describe('the patient', () => {
    it('streams only the first message', async () => {
        upstream.reply.chunks = LEAKED_CHUNKS;
        const res = await ask(PATIENT, { stream: true });
        expect(res.status).toBe(200);
        const body = await res.text();
        expect(body).not.toContain('practical approach');
        expect(streamedText(body)).toBe(ANSWER);
    });

    it('answers a non-streamed request the same way', async () => {
        upstream.reply.chunks = [LEAKED];
        const res = await ask(PATIENT, { stream: false });
        expect(res.status).toBe(200);
        expect((await res.json()).choices[0].message.content).toBe(ANSWER);
    });

    it('drops the model narrating the conversation', async () => {
        upstream.reply.chunks = ['I’m really scared… please…\n\nThe patient is asked for consent. He is scared. As per role, answer briefly.', 'I’m scared, but yes, I consent.'];
        const body = await (await ask(PATIENT, { stream: true })).text();
        expect(streamedText(body)).toBe('I’m really scared… please…');
    });

    it('streams a clean reply exactly as it came', async () => {
        upstream.reply.chunks = ['The pain is 3.5 on a scale of ten. Dr. Smith saw me last year.\n\nI smoke.'];
        const body = await (await ask(PATIENT, { stream: true })).text();
        expect(streamedText(body)).toBe('The pain is 3.5 on a scale of ten. Dr. Smith saw me last year.\n\nI smoke.');
    });
});

describe('a team agent', () => {
    it('ends with its first message too, but may speak of the patient, and only that is stored', async () => {
        upstream.reply.chunks = ['The patient is asking for you, he is in pain.', 'What do you mean?'];
        const body = await (await ask({ case_agent_id: nurseAgentId }, { stream: true })).text();
        expect(streamedText(body)).toBe('The patient is asking for you, he is in pain.');
        expect(await lastStoredAgentReply()).toBe('The patient is asking for you, he is in pain.');
    });
});
