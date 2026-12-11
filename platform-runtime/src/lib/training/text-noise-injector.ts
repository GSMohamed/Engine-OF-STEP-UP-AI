/**
 * Smart Text Noise Injector
 * Simulates real-world OCR artifacts, typos, keyboard slips, synonyms, and permutations
 * for data augmentation and robust testing.
 */

export function injectTextNoise(text: string, noiseLevel: number = 0.1): string {
  let noisy = text;
  
  // 1. Typos (Keyboard slips, char drops, swaps)
  if (Math.random() < noiseLevel * 2) {
    noisy = addTypos(noisy, 0.05);
  }
  
  // 2. Synonyms swap
  if (Math.random() < noiseLevel * 2) {
    noisy = swapSynonyms(noisy, 0.1);
  }
  
  // 3. Visual/character noise (leetspeak, OCR slips)
  if (Math.random() < noiseLevel) {
    noisy = addCharNoise(noisy, 0.02);
  }
  
  // 4. Shuffle word order in small clauses
  if (Math.random() < noiseLevel) {
    noisy = shuffleWordOrder(noisy, 0.05);
  }
  
  return noisy;
}

export function addTypos(text: string, rate: number): string {
  const words = text.split(' ');
  
  for (let i = 0; i < words.length; i++) {
    if (Math.random() < rate && words[i].length > 3) {
      const typoType = Math.floor(Math.random() * 4);
      
      switch (typoType) {
        case 0: { // Delete char
          const pos = Math.floor(Math.random() * words[i].length);
          words[i] = words[i].slice(0, pos) + words[i].slice(pos + 1);
          break;
        }
        case 1: { // Swap adjacent chars
          if (words[i].length > 2) {
            const pos1 = Math.floor(Math.random() * (words[i].length - 1));
            const chars = words[i].split('');
            [chars[pos1], chars[pos1 + 1]] = [chars[pos1 + 1], chars[pos1]];
            words[i] = chars.join('');
          }
          break;
        }
        case 2: { // Repeat char
          const pos2 = Math.floor(Math.random() * words[i].length);
          words[i] = words[i].slice(0, pos2) + words[i][pos2] + words[i].slice(pos2);
          break;
        }
        case 3: { // Keyboard neighbor slip
          const keyboardNeighbors: Record<string, string> = {
            'a': 'qws', 's': 'awed', 'd': 'serf', 'f': 'drtg',
            'e': 'wsdr', 'r': 'edft', 't': 'rfgy', 'i': 'ujko'
          };
          const char = words[i].toLowerCase()[Math.floor(Math.random() * words[i].length)];
          if (keyboardNeighbors[char]) {
            const replacement = keyboardNeighbors[char][
              Math.floor(Math.random() * keyboardNeighbors[char].length)
            ];
            words[i] = words[i].replace(new RegExp(char, 'i'), replacement);
          }
          break;
        }
      }
    }
  }
  
  return words.join(' ');
}

export function swapSynonyms(text: string, rate: number): string {
  const synonymMap: Record<string, string[]> = {
    'developer': ['engineer', 'programmer', 'coder'],
    'engineer': ['developer', 'programmer', 'specialist'],
    'experience': ['background', 'history', 'expertise'],
    'project': ['application', 'system', 'product'],
    'built': ['developed', 'created', 'constructed'],
    'developed': ['built', 'created', 'designed'],
    'python': ['pythn', 'py'],
    'javascript': ['js', 'java script'],
    'react': ['reactjs', 'react.js'],
    'node': ['nodejs', 'node.js'],
    'sql': ['sequel', 's.q.l'],
    'docker': ['containers', 'containerization'],
    'kubernetes': ['k8s'],
    'api': ['endpoint', 'service']
  };
  
  let result = text;
  
  for (const [word, synonyms] of Object.entries(synonymMap)) {
    const regex = new RegExp(`\\b${word}\\b`, 'gi');
    if (regex.test(result) && Math.random() < rate) {
      const synonym = synonyms[Math.floor(Math.random() * synonyms.length)];
      result = result.replace(regex, synonym);
    }
  }
  
  return result;
}

export function addCharNoise(text: string, rate: number): string {
  let result = '';
  
  for (const char of text) {
    if (Math.random() < rate && /[a-z]/i.test(char)) {
      const similar: Record<string, string> = {
        'o': '0', 'O': '0',
        'l': '1', 'I': '1',
        'e': '3', 'E': '3',
        'a': '@', 's': '5'
      };
      result += similar[char] || char;
    } else {
      result += char;
    }
  }
  
  return result;
}

export function shuffleWordOrder(text: string, rate: number): string {
  const sentences = text.split('. ');
  
  for (let i = 0; i < sentences.length; i++) {
    const words = sentences[i].split(' ');
    if (words.length > 4 && Math.random() < rate) {
      const pos1 = Math.floor(Math.random() * (words.length - 1));
      const pos2 = pos1 + 1;
      [words[pos1], words[pos2]] = [words[pos2], words[pos1]];
      sentences[i] = words.join(' ');
    }
  }
  
  return sentences.join('. ');
}
