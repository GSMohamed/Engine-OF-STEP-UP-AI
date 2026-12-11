export async function callNvidiaChatCompletion(_messages: Array<{ role: string; content: string }>, _opts?: Record<string, unknown>): Promise<string> {
    if (!process.env.NVIDIA_API_KEY) {
        throw new Error('NVIDIA_API_KEY is not configured; local evaluation mode only.');
    }
    throw new Error('Remote NVIDIA client is disabled in standalone local engine repository.');
}
export async function getNvidiaResponse(prompt: string, system?: string): Promise<string> {
    return callNvidiaChatCompletion([
        ...(system ? [{ role: 'system', content: system }] : []),
        { role: 'user', content: prompt },
    ]);
}
