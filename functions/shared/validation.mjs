const numberWords = {
  zero: '0', one: '1', two: '2', three: '3', four: '4', five: '5', six: '6', seven: '7', eight: '8', nine: '9', ten: '10',
  शून्य: '0', एक: '1', दो: '2', तीन: '3', चार: '4', पाँच: '5', पांच: '5', छह: '6', सात: '7', आठ: '8', नौ: '9', दस: '10',
  ek: '1', do: '2', teen: '3', chaar: '4', char: '4', paanch: '5', panch: '5', chhe: '6', saat: '7', aath: '8', nau: '9', das: '10'
};
export const numberPattern = /[₹$€£]?\s*[0-9०-९]+(?:[.,:/-][0-9०-९]+)*(?:\s*(?:am|pm|mg|ml|kg|%))?/gi;
export function numericTokens(text) {
  return Array.from(text.matchAll(new RegExp(numberPattern)), match => match[0].trim());
}
function wordQuantities(text) {
  const hinglish = /\b(yeh|mein|baar|din|khana|lena|tak|aap|hai|dawai)\b/i.test(text);
  const roman = new Set(['ek', 'do', 'teen', 'chaar', 'char', 'paanch', 'panch', 'chhe', 'saat', 'aath', 'nau', 'das']);
  return (text.toLowerCase().match(/[\p{L}\p{M}]+/gu) || [])
    .filter(word => Object.hasOwn(numberWords, word) && (hinglish || !roman.has(word)))
    .map(word => numberWords[word]);
}
export function validateSentences(source, sentences, limit = 8) {
  if (!Array.isArray(sentences) || !sentences.length || sentences.some(sentence => typeof sentence !== 'string' || !sentence.trim())) {
    throw new Error('Could not rewrite the message. Please edit and try again.');
  }
  if (sentences.some(sentence => sentence.trim().split(/\s+/u).length > limit)) {
    throw new Error('Please edit the message into shorter sentences.');
  }
  // Preserve literal numerals byte-for-byte. Number words may be translated
  // to their unambiguous numeric value, as in do baar -> 2 times.
  const before = numericTokens(source);
  const remaining = numericTokens(sentences.join(' '));
  for (const token of before) {
    const index = remaining.indexOf(token);
    if (index === -1) throw new Error('Numbers could not be preserved. Please edit and try again.');
    remaining.splice(index, 1);
  }
  const sourceWords = wordQuantities(source).sort();
  const outputWords = [...wordQuantities(sentences.join(' ')), ...remaining].sort();
  if (JSON.stringify(sourceWords) !== JSON.stringify(outputWords)) {
    throw new Error('Numbers could not be preserved. Please edit and try again.');
  }
  return sentences;
}
export function critical(text) {
  return numericTokens(text).length > 0 || /₹|\brupees?\b|\brs\.?\b|\bINR\b|\btablet\b|\bcapsule\b|\bdose\b|\b(today|tomorrow|monday|tuesday|wednesday|thursday|friday|saturday|sunday|january|february|march|april|may|june|july|august|september|october|november|december)\b|दवा|गोली|रुप|तारीख|दिनांक|पैसे|आज|कल|dawai|tarikh/i.test(text);
}
export function validateMessageId(value) {
  if (typeof value !== 'string' || !/^[a-zA-Z0-9-]{1,80}$/.test(value)) throw new Error('Invalid message ID.');
  return value;
}
export const replies = {
  yes: ['Yes', 'हाँ'], no: ['No', 'नहीं'], repeat: ['Please repeat', 'फिर से कहें'], slow: ['Speak slowly', 'धीरे बोलें'], amount: ['How much?', 'कितना?'], unclear: ['I do not understand', 'मुझे समझ नहीं आया']
};
