
const apiKey = process.env.NVIDIA_API_KEY || '';
async function test() {
  const res = await fetch('https://integrate.api.nvidia.com/v1/chat/completions', {
    method: 'POST',
    headers: {
      'Authorization': 'Bearer ' + apiKey,
      'Content-Type': 'application/json'
    },
    body: JSON.stringify({
      model: 'meta/llama-3.3-70b-instruct',
      messages: [
        { role: 'user', content: 'Generate a JSON object containing an array of 5 tech skills for a Data Scientist. ONLY OUTPUT VALID JSON.' }
      ],
      max_tokens: 200,
      temperature: 0.2
    })
  });
  const data = await res.json();
  console.log(JSON.stringify(data, null, 2));
}
test();

