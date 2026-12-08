// @vitest-environment node
import { afterEach, describe, expect, it, vi } from 'vitest';
import worker from '../worker/index.js';

const requestBody = JSON.stringify({
  model: 'openai-fast',
  messages: [
    { role: 'system', content: 'Tu es ARIA.' },
    { role: 'user', content: 'Statut de la colonie ?' },
  ],
  temperature: 0.7,
  max_tokens: 200,
});

function chatRequest(origin = 'http://etherfall.test') {
  return new Request('http://etherfall.test/api/chat', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Origin: origin },
    body: requestBody,
  });
}

function jsonResponse(data: unknown, status = 200) {
  return new Response(JSON.stringify(data), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });
}

function completion(content: string) {
  return {
    choices: [{ index: 0, message: { role: 'assistant', content }, finish_reason: 'stop' }],
  };
}

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

describe('worker /api/chat provider chain', () => {
  it('falls through a Pollinations quota refusal to Workers AI', async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(jsonResponse({ error: 'FREE_LIMIT' }, 402));
    vi.stubGlobal('fetch', fetchMock);
    const aiRun = vi.fn().mockResolvedValue({ response: 'La colonie est stable.' });

    const res = await worker.fetch(chatRequest(), { AI: { run: aiRun } });

    expect(res.status).toBe(200);
    expect(res.headers.get('X-Chat-Provider')).toBe('workers-ai');
    const data = await res.json();
    expect(data.choices[0].message.content).toBe('La colonie est stable.');
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(aiRun).toHaveBeenCalledWith(
      '@cf/meta/llama-3.3-70b-instruct-fp8-fast',
      expect.objectContaining({ max_tokens: 200, temperature: 0.7 }),
    );
  });

  it('falls through an empty Workers AI reply to BlockRun', async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(jsonResponse({ error: 'FREE_LIMIT' }, 402))
      .mockResolvedValueOnce(jsonResponse(completion("Priorise l'eau.")));
    vi.stubGlobal('fetch', fetchMock);

    const res = await worker.fetch(chatRequest(), {
      AI: { run: vi.fn().mockResolvedValue({ response: '   ' }) },
    });

    expect(res.status).toBe(200);
    expect(res.headers.get('X-Chat-Provider')).toBe('blockrun');
    const data = await res.json();
    expect(data.choices[0].message.content).toBe("Priorise l'eau.");
    const blockrunCall = fetchMock.mock.calls[1];
    expect(blockrunCall[0]).toBe('https://blockrun.ai/api/v1/chat/completions');
    const sent = JSON.parse(blockrunCall[1].body);
    expect(sent.model).toBe('nvidia/mistral-nemotron');
    expect(sent.reasoning).toEqual({ enabled: false });
    expect(sent.max_tokens).toBe(240);
  });

  it('returns the fallback marker only when every provider fails', async () => {
    // A fresh Response per call: reusing one would fail on a consumed body and
    // hide whether the HTTP 429 branch was exercised.
    const fetchMock = vi.fn().mockImplementation(() => jsonResponse({ error: 'quota' }, 429));
    vi.stubGlobal('fetch', fetchMock);

    const res = await worker.fetch(chatRequest(), {
      AI: { run: vi.fn().mockRejectedValue(new Error('AI down')) },
    });

    expect(res.status).toBe(200);
    expect(res.headers.get('X-Chat-Fallback')).toBe('unavailable');
    expect(await res.json()).toEqual({ fallback: true });
    // Pollinations + the two BlockRun free models.
    expect(fetchMock).toHaveBeenCalledTimes(3);
  });

  it('reserves a slice for BlockRun when the first two providers stall', async () => {
    vi.useFakeTimers();
    const fetchMock = vi.fn().mockImplementation(
      (_url: string, options: { signal: AbortSignal }) =>
        new Promise((_resolve, reject) => {
          options.signal.addEventListener('abort', () => reject(new Error('aborted')));
        }),
    );
    vi.stubGlobal('fetch', fetchMock);

    const pending = worker.fetch(chatRequest(), {
      AI: { run: vi.fn().mockImplementation(() => new Promise(() => {})) },
    });
    await vi.advanceTimersByTimeAsync(6000); // Pollinations slice
    await vi.advanceTimersByTimeAsync(8000); // Workers AI slice
    await vi.advanceTimersByTimeAsync(5000); // BlockRun slice
    const res = await pending;

    expect(res.headers.get('X-Chat-Fallback')).toBe('unavailable');
    const urls = fetchMock.mock.calls.map((call) => call[0]);
    expect(urls[0]).toBe('https://text.pollinations.ai/openai');
    expect(urls.slice(1)).toEqual([
      'https://blockrun.ai/api/v1/chat/completions',
      'https://blockrun.ai/api/v1/chat/completions',
    ]);
    // The 5 s BlockRun lane is split: a stalled first model still leaves a
    // slice for the second free model.
    const models = fetchMock.mock.calls
      .slice(1)
      .map((call) => JSON.parse(call[1].body).model);
    expect(models).toEqual(['nvidia/mistral-nemotron', 'poolside/laguna-xs-2.1']);
  });

  it('serves BlockRun when the deny-list disables the other providers', async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(jsonResponse(completion('Relais BlockRun opérationnel.')));
    vi.stubGlobal('fetch', fetchMock);
    const aiRun = vi.fn();

    const res = await worker.fetch(chatRequest(), {
      AI: { run: aiRun },
      CHAT_DISABLED_PROVIDERS: 'pollinations,workers-ai',
    });

    expect(res.status).toBe(200);
    expect(res.headers.get('X-Chat-Provider')).toBe('blockrun');
    const data = await res.json();
    expect(data.choices[0].message.content).toBe('Relais BlockRun opérationnel.');
    expect(aiRun).not.toHaveBeenCalled();
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(fetchMock.mock.calls[0][0]).toBe('https://blockrun.ai/api/v1/chat/completions');
  });

  it('keeps the full provider list in /api/ai-config while the deny-list is set', async () => {
    const res = await worker.fetch(new Request('http://etherfall.test/api/ai-config'), {
      CHAT_DISABLED_PROVIDERS: 'pollinations,workers-ai',
    });

    expect(res.status).toBe(200);
    const data = await res.json();
    expect(data.providers).toEqual(['pollinations', 'workers-ai', 'blockrun']);
  });

  it('ignores unknown deny-list ids and restores the default chain if all are disabled', async () => {
    const fetchMock = vi.fn((input: RequestInfo | URL) => {
      const url = String(input);
      if (url.includes('pollinations')) {
        return Promise.resolve(jsonResponse({ error: 'FREE_LIMIT' }, 402));
      }
      if (url.includes('blockrun.ai')) {
        return Promise.resolve(jsonResponse(completion('Relais BlockRun opérationnel.')));
      }
      return Promise.resolve(jsonResponse({ error: 'unexpected provider' }, 500));
    });
    vi.stubGlobal('fetch', fetchMock);
    const aiRun = vi.fn().mockResolvedValue({ response: 'La colonie est stable.' });

    const unknownOnly = await worker.fetch(chatRequest(), {
      AI: { run: aiRun },
      CHAT_DISABLED_PROVIDERS: 'unknown',
    });
    expect(unknownOnly.status).toBe(200);
    expect(unknownOnly.headers.get('X-Chat-Provider')).toBe('workers-ai');

    // A broken "unknown disables everything" implementation would fall back to
    // the default chain and answer workers-ai here; the mixed case must reach
    // BlockRun instead.
    const mixed = await worker.fetch(chatRequest(), {
      AI: { run: aiRun },
      CHAT_DISABLED_PROVIDERS: 'unknown,workers-ai',
    });
    expect(mixed.status).toBe(200);
    expect(mixed.headers.get('X-Chat-Provider')).toBe('blockrun');
    expect(aiRun).toHaveBeenCalledTimes(1);

    const allDisabled = await worker.fetch(chatRequest(), {
      AI: { run: aiRun },
      CHAT_DISABLED_PROVIDERS: 'unknown,workers-ai,blockrun,pollinations',
    });
    expect(allDisabled.status).toBe(200);
    expect(allDisabled.headers.get('X-Chat-Provider')).toBe('workers-ai');
    expect(aiRun).toHaveBeenCalledTimes(2);
  });

  it('keeps the same-origin guard in front of the chain', async () => {
    const fetchMock = vi.fn();
    vi.stubGlobal('fetch', fetchMock);

    const res = await worker.fetch(chatRequest('https://evil.example'), {});

    expect(res.status).toBe(403);
    expect(fetchMock).not.toHaveBeenCalled();
  });
});
